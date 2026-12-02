# Security Model

Users include minors. Default: collect nothing that identifies a person.

## Assets and threats

| Asset | Threat | Control |
|---|---|---|
| Admin account | brute force, credential stuffing | PBKDF2-SHA256 100k + 16-byte salt; login rate limit 5/15 min per IP + 20/15 min per username; generic error |
| Admin session | theft, CSRF | 32-byte random token, SHA-256 stored; cookie `__Host-fm_session` HttpOnly, Secure, SameSite=Strict, 12 h; Origin check on every non-GET; logout revokes row |
| Tracking tokens | guessing, leakage | 100-bit random (Crockford base32, `XXXXX-XXXXX-XXXXX-XXXXX`), SHA-256 stored, POST body only, `Referrer-Policy: no-referrer`, never logged; `/track` rate-limited 20/10 min |
| Pickup credential | replay, forgery | 50-bit random code, hash stored, 72 h expiry, single use (conditional UPDATE), verify/complete admin-only |
| Claim evidence | disclosure | stored only in `claims.evidence`; never returned by public API, never sent to AI, never in audit meta |
| Item ownership | double approval / double return | conditional `UPDATE … WHERE status=…` in D1 batch; 409 on conflict |
| Media | exposure of unapproved photos | no public bucket; `/media/:key` serves only images of published items; report photos via admin route only |
| Uploads | malware, huge files, EXIF GPS | client re-encodes via canvas (drops EXIF); server checks magic bytes (JPEG/PNG/WebP), ≤ 400 KB stored / ≤ 5 MB analysed, rejects JPEG with APP1 Exif |
| AI | prompt injection, data exfiltration, cost | read-only tool registry with Zod-validated args; no SQL from model; item text wrapped as data; ≤3 tool rounds; daily caps; no private fields reach the model |
| Spam | report flooding | Turnstile on public writes + D1 rate limits |

## Password hashing note

OWASP 2023 recommends PBKDF2-HMAC-SHA256 ≥ 600,000 iterations. Workers WebCrypto caps PBKDF2 at
100,000. Argon2id/scrypt in pure JS would exceed the free plan's CPU budget. We use 100,000 with a
per-user salt plus strict login rate limiting; the hash format stores the iteration count, so it can be
raised without a migration if the runtime limit changes.

## Headers (public/_headers + Worker)

`Content-Security-Policy: default-src 'self'; img-src 'self' data: blob:; script-src 'self' https://challenges.cloudflare.com;
frame-src https://challenges.cloudflare.com; connect-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none';
base-uri 'none'; frame-ancestors 'none'`, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`,
`Permissions-Policy: camera=(self), geolocation=()`, HSTS via Cloudflare.

## Secrets

`ADMIN_BOOTSTRAP_TOKEN` (one-time setup), `GROQ_API_KEY`, `OPENROUTER_API_KEY` (optional), `TURNSTILE_SECRET`,
`IP_HASH_SALT` — all Worker secrets (`wrangler secret put`). Never in repo; `.dev.vars` is gitignored.

## Privacy

No names, phones, emails, class identifiers. Free-text fields warn against personal data; admin moderation
can redact. Student visual-search images are processed in memory and discarded. Data residency: demo runs on
Cloudflare (outside Kazakhstan); Kazakhstan personal-data localisation must be assessed before production
processing of student personal data. Storage and AI are behind interfaces so they can be moved.
