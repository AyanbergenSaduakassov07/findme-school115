<div align="center">

<img src="public/favicon.svg" width="72" alt="FindMe logo" />

# FindMe

**The lost & found office of School-Gymnasium No. 115, Astana, rebuilt as a web app.**

Lose something, find it, prove it's yours and pick it up with a one-time QR code. No accounts, no passwords, no personal data.

[**Live site →**](https://findme.findme115.workers.dev) &nbsp;·&nbsp; [Документация на русском](#на-русском)

![React 19](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers%20%2B%20D1-f38020?logo=cloudflare&logoColor=white)
![Tests](https://img.shields.io/badge/tests-55%20unit%20%2B%2011%20E2E-2ea44f)
![Cost](https://img.shields.io/badge/hosting-%240%2Fmonth-1f5c3d)

<img src="docs/screenshots/home-desktop.png" width="820" alt="FindMe home page" />

</div>

---

## Why

Every school has a box of lost hoodies, water bottles and AirPods. Students don't know it exists, staff don't know who owns what, and valuable items get handed to whoever asks first.

FindMe replaces the box with a searchable catalog and a verified pickup flow:

| | Before | With FindMe |
|---|---|---|
| Finding your item | Dig through a box during break | Search by word, color, place or photo from your phone |
| Proving ownership | "Yeah, that's mine" | Describe hidden details that only an admin sees |
| Handover | Anyone can take anything | Approved claim + single-use QR code |
| Languages | — | Russian and Kazakh, switchable anywhere |

## How it works

```mermaid
flowchart LR
    A[Student scans the school QR poster] --> B{What happened?}
    B -->|I lost something| C[Lost report → Smart Match suggests items]
    B -->|I found something| D[Found report → admin reviews it]
    B -->|Browse| E[Catalog: search, filters, photo search]
    C & E --> F["'This is mine' claim with secret details"]
    F --> G[Admin approves]
    G --> H[One-time pickup QR on the status page]
    H --> I[Admin scans it at the desk → item returned]
```

**No student accounts, by design.** Every report or claim returns a tracking code that works like a receipt: it opens the status page and, after approval, the pickup QR. Children never create logins, and the school stores no passwords or emails for them. Only staff sign in, through the small «Для сотрудников» link.

<div align="center">
<img src="docs/screenshots/home-mobile.png" width="240" alt="Home on mobile" />
<img src="docs/screenshots/lost-mobile.png" width="240" alt="Lost report form" />
<img src="docs/screenshots/track-mobile.png" width="240" alt="Status page" />
</div>

## Features

**For students**
- 🔎 Catalog with full-text search, filters (category, color, place, date) and `FM-xxxx` item codes
- 🧠 **Smart Match**: a lost report is scored against inventory (category, color neighbours, place, date, words) and the best candidates are shown immediately
- 📸 Photo search and an AI helper that only *reads* the public catalog; without AI, regular search keeps working
- 🏷️ Printable QR tags for personal items: whoever finds the item can scan the tag and report it without seeing the owner's identity
- 📱 Mobile-first, installable, keyboard- and screen-reader-friendly

**For staff** (`/admin`)
- Inventory with photos, AI auto-fill from a photo, storage slots and publish/unpublish
- Review queues for found reports, lost reports and suggested matches
- Claim approval with private evidence, then QR-verified handover
- Analytics, school settings (address, pickup room, hours), audit log, JSON/CSV export

## Architecture

```mermaid
flowchart TB
    subgraph Browser
      UI[React 19 SPA<br/>TanStack Router + Query<br/>Tailwind 4]
    end
    subgraph Cloudflare["Cloudflare (free tier)"]
      W[Hono API on Workers]
      DB[(D1: inventory, reports,<br/>claims, audit)]
      MDB[(D1: media)]
      T[Turnstile]
    end
    AI[OpenRouter / Groq<br/>free models, read-only]
    UI -->|same-origin /api| W
    W --> DB & MDB
    UI -.->|widget| T
    W -->|verify| T
    W -->|public catalog only| AI
```

- **One Worker serves everything**: static assets plus the `/api` routes. No servers to patch, no microservices.
- **Two D1 databases**: relational data, with media kept separate so backups stay small.
- **Shared domain code** (`shared/`) is used by both browser and Worker, so matching rules, state machines and validation never drift apart.
- **AI is an optional add-on.** Free models only, never billed, with no write access and no access to private evidence. When quotas run out, the app quietly falls back to regular search.

## Security & privacy

| Threat | Mitigation |
|---|---|
| Stolen admin password | PBKDF2-SHA256 hashes; login rate limit; `HttpOnly` + `Secure` + `SameSite=Strict` session cookies |
| CSRF / cross-site writes | Origin check on every mutating request |
| Bots and spam reports | Cloudflare Turnstile + per-client rate limits (salted IP hashes, never raw IPs) |
| XSS | Strict CSP, no `dangerouslySetInnerHTML` on user content |
| Someone claiming another kid's item | Private ownership evidence that only admins see, plus single-use, expiring pickup QR codes |
| AI misuse / prompt injection | Server-side keys, read-only tools, public data only, quota guard; forged chat history is ignored |
| Leaked credentials | No default or hardcoded admins; first admin is created with a one-time bootstrap secret that is then deleted |

Full model: [`docs/SECURITY_MODEL.md`](docs/SECURITY_MODEL.md).

## Run it locally

Requires Node.js 22+ and pnpm.

```bash
pnpm install
cp .dev.vars.example .dev.vars        # fill in local values
pnpm db:migrate:local
pnpm db:seed:local                    # demo data, local only
pnpm build && pnpm dev:api            # http://localhost:8787
pnpm admin:create                     # create a local admin
```

## Quality gates

```bash
pnpm typecheck     # strict TypeScript (app + worker)
pnpm test          # 55 Vitest unit + integration tests
pnpm test:e2e      # 11 Playwright journeys (needs the local server)
```

The admin E2E test runs only when `E2E_ADMIN_USER` and `E2E_ADMIN_PASS` are set to a **local** admin. CI runs typecheck and tests on every push.

## Deploy

```bash
pnpm deploy:production   # build → apply D1 migrations → deploy Worker
```

Migrations only ever move forward; deploys never reset data. Details: [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

## Project layout

```
src/        React app: pages, admin panel, components, ru/kk locales
worker/     Hono API: routes, services (matching, claims, AI, media), security
shared/     Domain logic shared by both: colors, matching weights, state machines
migrations/ D1 schema (forward-only)
tests/      unit · integration · e2e
docs/       spec, architecture, security, deployment, admin guide
```

---

## На русском

**FindMe** — веб-приложение бюро находок школы-гимназии № 115 (Астана). Ученик ищет вещь в каталоге, сообщает о потере или находке и подаёт запрос «Это моя вещь». Сотрудник проверяет заявку и выдаёт вещь по одноразовому QR-коду.

- **Сайт:** https://findme.findme115.workers.dev
- **Регистрация и пароль ученикам не нужны.** Заявку отслеживают по коду; личные данные не собираются.
- **Языки:** русский и казахский.
- **Для сотрудников:** ссылка «Для сотрудников» → `/admin`.

| Документ | Содержание |
|---|---|
| [`docs/ADMIN_GUIDE_RU.md`](docs/ADMIN_GUIDE_RU.md) | Руководство для сотрудников бюро находок |
| [`docs/PRODUCT_SPEC.md`](docs/PRODUCT_SPEC.md) | Назначение, пользователи, жизненный цикл вещи и заявки |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Устройство системы, модель данных, API |
| [`docs/SECURITY_MODEL.md`](docs/SECURITY_MODEL.md) | Угрозы и меры защиты |
| [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) | Развёртывание в Cloudflare |
| [`docs/ACCEPTANCE_CRITERIA.md`](docs/ACCEPTANCE_CRITERIA.md) | Критерии приёмки и способ их проверки |

<div align="center"><sub>Built for School No. 115, Astana · runs entirely on Cloudflare's free tier</sub></div>
