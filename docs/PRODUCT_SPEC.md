# FindMe — Product Spec

FindMe is the lost-and-found system for Gymnasium No. 115, Astana, built by class 6 «З».
Slogans: «Найти. Вернуть. Помочь.» / «Табу. Қайтару. Көмектесу.»

## Users

| User | Access | Goal |
|---|---|---|
| Student | Public, no account | Find a lost item, report lost/found, claim, track |
| Administrator | Username + password | Register items, moderate reports, approve claims, hand over |

## Core loop

1. Found item reaches FindMe Point → admin registers it (photo → AI Auto-fill → review → publish).
2. Student searches catalog (text, filters, reference code, or photo) or files a lost report.
3. Smart Match links lost reports to published items; student sees possible matches via tracking token.
4. Student claims («Это моя вещь») with private evidence → admin approves → pickup code + QR.
5. Admin scans pickup QR at the Point, confirms handover → item `returned`, stats update.

## Fixed decisions

Web + installable PWA only. RU + KK. No student accounts, no PII fields. No auto-approval of
claims. No floor plans. No paid inference by default. Zero recurring infrastructure cost target.

## Lifecycles

- Item: `draft → in_storage → reserved → returned → archived`; `reserved → in_storage` on claim
  rejection/cancel/pickup expiry. `draft|in_storage → archived` allowed.
- Publication is a separate flag (`is_published`); only `in_storage|reserved` + published items are public.
- Lost report: `open → matched → resolved | closed`.
- Found report: `pending → approved (converted to item) | rejected`.
- Claim: `pending → approved → completed`; `pending → rejected | cancelled`; `approved → cancelled` (expiry/revoke).
- Match: `suggested → confirmed | dismissed`.

## Out of scope (this release)

Telegram, native apps, floor plans/heatmaps, custom model training, CLIP embeddings
(extension interface only), notifications by email/SMS.

See `ACCEPTANCE_CRITERIA.md` for testable criteria.
