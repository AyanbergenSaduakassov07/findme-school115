# Acceptance Criteria

Each line is checked by a test (U = unit, I = integration, E = e2e, M = manual) before it is ticked in
`IMPLEMENTATION_PLAN.md`.

## Student
- [ ] Catalog lists only published `in_storage|reserved` items; filters by category/color/location/date/status; search by text and `FM-xxxx` (I, E)
  _Verified: published/stored-only + text/FM search (I), catalog search (E). Not yet covered: each filter individually._
- [x] Item page never exposes `private_notes`, claims, or evidence (I)
- [x] Lost report needs no personal data, returns a token, shows matches (I, E)
- [x] Found report lands in moderation; never auto-published (I)
- [x] Claim needs evidence ≥ 20 chars; returns token; tracking shows status (I, E)
  _Verified (I): <20 chars → 422, token, status on /track. E2E covers tracking via the lost-report flow._
- [ ] Approved claim shows pickup code + QR on `/track` (I, E)
  _Verified (I): pickup code + `FINDME-PICKUP:` QR payload on /track. No browser test of this screen yet._
- [x] Visual search returns real inventory items with reasons, labelled "possible matches" (I with mocked provider, M live)
  _Verified (I) with mocked provider. Live check (M) not done._
- [ ] Assistant counts come from SQL; says "not found" when nothing matches; works with AI off (U, I)
- [ ] RU ↔ KK switch translates every visible string (E)
  _Partial (E): `lang` attribute and navigation switch. Not every string is asserted._
- [x] Usable at 360px width, no horizontal scroll (E screenshots)
  _Verified (E): no horizontal overflow on /, /catalog, /report/lost, /report/found, /track, /point._

## Admin
- [x] Login/logout; all `/api/admin/*` return 401 without session (I)
  _Verified (I): 33 admin routes return 401 without a session; logout revokes. E: login → dashboard → logout._
- [ ] Create item → upload photo → Auto-fill → publish (I, E)
- [x] Approve found report → draft item (I)
- [ ] Approve claim → item `reserved`, other pending claims stay pending, second approval → 409 (I)
  _Verified (I): second approval → 409. Not yet asserted: item `reserved` and rival stays pending before pickup._
- [x] Pickup verify + complete → item `returned`, credential single-use, expired code rejected (U, I)
- [ ] Smart Match creates one match per (report,item), recompute is idempotent (U, I)
- [x] Audit log records sensitive actions without secrets or evidence (I)
- [ ] JSON + CSV export; restore into a fresh local DB reproduces counts (I/M)
  _Verified (I): export excludes credentials/sessions, CSV formula cells escaped. Restore into a fresh DB not done._

## Platform
- [ ] Redeploy keeps data (M on demo)
- [ ] QR codes decode with an independent decoder (jsQR test) and a phone camera (M)
  _Verified: jsQR round-trip (U). Phone camera (M) not done._
- [ ] Lighthouse mobile perf ≥ 90, a11y ≥ 95 where practical (M, recorded numbers only)
