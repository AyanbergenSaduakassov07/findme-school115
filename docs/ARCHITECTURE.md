# Architecture

One repo, one Cloudflare Worker, one deploy. The Worker serves the API (`/api/*`), controlled
media (`/media/*`) and the React SPA (static assets). No microservices.

```
Browser (React SPA, PWA)
   │  fetch /api/*  (same origin, cookie session for admin)
   ▼
Cloudflare Worker (Hono)
   ├─ middleware: security headers, CSRF origin check, rate limit, admin session
   ├─ routes/public.ts      catalog, reports, claims, tracking, tags, assistant, visual search
   ├─ routes/admin.ts       inventory, moderation, claims, pickup, matches, settings, analytics, export
   ├─ services/             db repos, auth, storage, ai, matching, backup
   ├─ D1  DB        relational data + FTS5 index
   ├─ D1  MEDIA_DB  image blobs (default; free, no billing)   ┐ StorageProvider
   └─ R2  MEDIA     image objects (opt-in when R2 enabled)     ┘
        └─ Groq (OpenAI-compatible) → optional OpenRouter free-model fallback
```

## Verified platform facts (checked 2026-12-02)

| Fact | Source | Consequence |
|---|---|---|
| Groq `qwen/qwen3.8-27b`: text+image, tool use, JSON mode, ≤3 images, image = 2048 tokens | console.groq.com/docs/vision | One model for assistant + vision |
| Groq free tier for that model: 30 RPM, 1K RPD, 8K TPM, 200K TPD | console.groq.com/docs/rate-limits | ~3 image analyses/min; app enforces lower limits |
| Workers static assets: `not_found_handling: single-page-application`, `run_worker_first` patterns | Cloudflare docs | SPA routing + Worker for `/api/*`, `/media/*` |
| WebCrypto PBKDF2 in Workers capped at 100,000 iterations | Workers runtime | Password hash = PBKDF2-SHA256 100k (OWASP asks 600k; see SECURITY_MODEL) |
| D1 supports FTS5; max row/blob 2 MB; 500 MB/db free | D1 docs | Catalog search via FTS5; images ≤ 400 KB in MEDIA_DB |

## Directory map

```
src/            React app (routes via TanStack Router file routes, features/*, components/*)
worker/         Hono app: index.ts, routes/, middleware/, services/
shared/         Zod schemas, constants (states, categories, colors), pure logic (matching, normalize, tokens)
migrations/     D1 SQL migrations (forward only)
migrations-media/  MEDIA_DB migrations
scripts/        create-admin, seed-demo, backup
tests/          unit (vitest node), integration (vitest-pool-workers, real local D1), e2e (Playwright)
```

Business rules live once in `shared/` (matching, normalization, state machines) and `worker/services/`.
The SPA only renders and validates forms with the same Zod schemas.

## Environments

| Env | Worker | D1 | Data |
|---|---|---|---|
| local | `vite dev` (Cloudflare Vite plugin, local bindings) | `.wrangler/state` | seed script |
| demo | `findme-demo` | `findme-demo`, `findme-demo-media` | synthetic demo seed, `DEMO_MODE=1` banner |
| production | `findme` | `findme-prod`, `findme-prod-media` | real school data only; seed script refuses |

Migrations are applied with `wrangler d1 migrations apply` (forward-only, tracked in `d1_migrations`);
deploys never drop tables. Destructive scripts require `--local` or an explicit `--env demo`.

## Data model

Source of truth: `migrations/0001_init.sql`. Summary:

| Table | Purpose / key columns |
|---|---|
| admin_users | username, password_hash (pbkdf2$iter$salt$hash), created_at |
| admin_sessions | token_hash PK, admin_id, expires_at, revoked_at |
| categories | slug PK, name_ru, name_kk, aliases (JSON), sort |
| locations | slug PK, name_ru, name_kk, zone |
| storage_slots | code PK (e.g. A-03), zone, note |
| items | id, code (FM-0001), title_ru, title_kk, description_public, category, primary_color, secondary_colors, attributes JSON, vision JSON, location, found_on, storage_slot, status, is_published, private_notes, timestamps |
| items_fts | FTS5 over code, titles, description, attributes text |
| item_images | id, item_id, media_key, width, height, sort |
| lost_reports | id, token_hash, category, title, description, color, lost_on, location, private_details, media_key, status |
| found_reports | id, token_hash, category, description, color, found_on, location, media_key, status, item_id, tag_id |
| claims | id, item_id, token_hash, evidence (private), lost_report_id, status, decision_reason |
| pickup_credentials | code_hash PK, claim_id, expires_at, used_at, revoked_at |
| matches | id, lost_report_id, item_id, score, features JSON, algo_version, status; UNIQUE(lost_report_id,item_id) |
| qr_tags | id (public), owner_token_hash, label, created_at |
| school_settings | key PK, value |
| audit_logs | ts, admin_id, action, entity, entity_id, meta JSON (no secrets/evidence) |
| ai_usage | day, kind, count, failures |
| rate_limit_counters | bucket, key_hash, window_start, count |

Concurrency: claim approval and handover use single conditional `UPDATE … WHERE status = ?` statements
inside `db.batch()` (D1 batches are transactions). `changes === 0` → 409 conflict.

## API contract

All bodies validated with Zod schemas in `shared/schemas`. Errors: `{ error: { code, message } }`.
Tokens travel in POST bodies, never in URLs (keeps them out of logs and Referer).

Public (`/api/public`)

| Method | Path | Notes |
|---|---|---|
| GET | /config | school settings, categories, locations, turnstile site key, demo flag, AI status |
| GET | /items | `q, category, color, location, status, from, to, sort, page` — published only |
| GET | /items/:code | public fields only; `/similar` for similar items |
| GET | /stats | deterministic counts |
| POST | /lost-reports | multipart, Turnstile → `{ token, matches }` |
| POST | /found-reports | multipart, Turnstile → `{ token }` |
| POST | /claims | Turnstile → `{ token }` |
| POST | /track | `{ token }` → own report/claim/tag status, matches, pickup code if approved |
| POST | /track/cancel | cancel own pending claim |
| POST | /visual-search | multipart image (not stored) → `{ attributes, matches }` |
| POST | /assistant | `{ messages, lang }` → `{ reply, items, mode: ai|fallback }` |
| POST | /tags, GET /tags/:id, POST /tags/:id/report | personal QR tags |

Admin (`/api/admin`, session cookie + Origin check): `login, logout, me, dashboard, items(+images,
transition, autofill), lost-reports, found-reports(approve/reject), claims(approve/reject),
pickup(verify/complete), matches(confirm/dismiss/recompute), settings, categories, locations,
storage-slots, analytics, audit, export(json, items.csv, media)`.

## Intelligence layer (`worker/services/ai`)

- `AIProvider` — `chat({messages, tools, json, image})`; impls: `GroqProvider`, `OpenRouterProvider`
  (free-model allowlist only). Timeout 15 s, 1 retry on 5xx, 429 → `AIUnavailable`.
- `AIUsageGuard` — per-IP and global daily caps in D1 (`ai_usage`), below Groq's free limits.
- `VisionService` — image → `VisionAttributes` (Zod); unknown = `"unknown"`.
- `SearchService` — FTS5 + normalized filters (deterministic).
- `MatchingService` — `shared/matching.ts` weighted score (35/25/15/15/10), stored with version.
- `StatisticsService` — SQL counts only; the LLM never computes numbers.
- `AssistantService` — tool loop (≤3 iterations) over a read-only registry; intent router answers
  counts/FAQ deterministically and is the fallback when AI is down.
- `ImageEmbedder` interface reserved for future CLIP; not implemented.
