# Implementation Plan (living checklist)

Status: `[ ]` todo · `[~]` in progress · `[x]` done and tested.

## Risks / blockers

| Risk | Impact | Mitigation |
|---|---|---|
| No brand reference images in repo | identity guessed | original mark + tokens from spec; swap `public/brand/*` when references are added |
| No real item photos | demo needs photos | CC0 photos from Openverse with `public/demo/CREDITS.md`, labelled demo; replace with photos taken at school |
| Groq free tier 8K TPM (≈3 images/min) | exhibition bursts fail | per-IP + global caps, deterministic fallback, queue message |
| PBKDF2 capped at 100k in Workers | below OWASP 600k | rate limiting, documented |
| R2 needs billing activation | media storage | default D1 media DB, R2 opt-in |
| Kazakh copy not native-reviewed | wrong phrasing | marked for review in `src/locales/kk` |
| Groq key / Cloudflare account belong to developer | handover | HANDOVER.md transfer steps |

## Roadmap (48–72 h)

| Block | Hours | Scope |
|---|---|---|
| P0 | 0–3 | docs, contracts, scaffold |
| P1 | 3–16 | tokens, i18n, migrations, auth, storage, catalog, admin inventory, local run |
| P2 | 16–32 | lost/found reports, claims, tracking, transitions, QR labels, pickup, stats |
| P3 | 32–44 | AI provider, assistant + tools, vision, auto-fill, visual search, Smart Match, quotas |
| P4 | 44–56 | personal tags, analytics, PWA, demo seed, deploy demo |
| P5 | 56–72 | design audit with screenshots, a11y, security review, tests, release report |

## Checklist

- [x] P0 docs + scaffold
- [x] P1 schema + migrations
- [x] P1 admin auth (bootstrap, login, sessions)
- [~] P1 storage provider (D1 media, R2) — D1 media in use and checked by hand; no automated upload test
- [x] P1 public catalog + item page
- [x] P1 admin inventory
- [x] P2 lost / found reports + tracking
- [x] P2 claims + pickup + handover
- [x] P2 QR (site, item labels, pickup)
- [~] P2 public stats — checked by hand only
- [x] P3 AI provider + usage guard
- [x] P3 assistant (tools + fallback)
- [~] P3 vision auto-fill + visual search — visual search tested with a mocked provider; auto-fill checked by hand only
- [x] P3 Smart Match
- [~] P4 personal tags, analytics, PWA, demo seed — present and checked by hand; no automated tests
- [x] P5 audit, tests, deploy, docs
