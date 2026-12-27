# Security, privacy and safety (Phase 0)

This is engineering guidance, not legal advice.

## 1. Privacy: what "anonymous" means here

It means no name, email or phone. It does **not** mean untraceable.

- Hosting providers see IP addresses and may log them.
- One cookie links all posts from one browser inside our database.
- Authorities can lawfully demand data.
- Writing style and image content can identify someone.
- A hashed IPv4 address can be brute-forced if the secret leaks, so we use a keyed HMAC with a rotating secret and short retention. It is still personal data.

Clearing cookies gives a new identity, so strikes can be evaded. Mitigation: tighter limits for new visitors, IP-based rate limits, content hash blocking. No fingerprinting. An IP signal alone never bans anyone, because colleges and mobile networks share addresses.

## 2. Identity tokens

- 256-bit random token from the operating system, plus an HMAC so forged values are rejected without a database query. Only a hash is stored.
- Cookie: `__Host-` prefix, `Secure`, `HttpOnly`, `SameSite=Lax`, 90 days, renewed on use.
- Issued on the first write, not on browsing.
- The NSFW opt-in is a separate preference. It is a self-declaration, **not** age verification.
- Losing the cookie means losing the ability to delete your posts. The UI will say so.

### As built in Phase 2

- Token: `v1.<random>.<HMAC-SHA256>`; the database holds SHA-256 of the random part.
- Outside production the cookie is named `visitor` without `Secure`, so plain `localhost` works.
- Rotating `IDENTITY_SECRET`: set the new value, put the old one in `IDENTITY_SECRET_PREVIOUS`, and remove it after 90 days. Cookies move over as visitors return. After a leak, do not keep the old one.
- The address-hash key is derived from `IDENTITY_SECRET`, so rotating that secret also changes address hashes.
- IP signals are recorded at creation and renewal, not on every request. They are purged after 30 days, on the first creation or renewal of the day, so a site with no traffic purges late.
- IPv6 addresses are counted by /64. Defaults: 120 requests per minute and 30 new identities per hour per address. A college behind one address shares these.
- The browser's `x-client-ip` is believed only with the correct `PROXY_SECRET`.


## 3. Threats and controls

| Threat | Control |
|---|---|
| SQL injection | Parameterised `pg` queries only; never build SQL from input |
| XSS | Text rendered as text, no raw HTML, Content Security Policy |
| CSRF | SameSite cookie, Origin check, custom header |
| Malicious images | Check real file type, limit bytes and pixels before decoding, re-encode, reject SVG and animation, resource limits |
| Oversized uploads | Size checked at upload and again by the engine |
| Leaked signed URL | Few minutes' life, one object; quarantine is private |
| Spam and floods | Per-visitor and per-IP limits, body size limits, timeouts |
| Fake client IP | Trust forwarded headers only when the proxy presents its secret |
| Hostile image attacking the decoder | The decoder now runs in the API process, which holds the database and storage secrets: keep `sharp` updated. A thread is not a security boundary |
| Admin takeover | Argon2id, TOTP, short sessions, audit log, no default password |
| Report abuse | Reports queue for review; numbers alone never punish |
| Secrets in Git | `.env` ignored, `.env.example` without values, secret scanning |
| Tampered model or dependency | Pinned versions, model checksums, `npm audit` |

Logs never contain tokens, signed URLs, post bodies or raw IPs from our code.

### As built in Phase 5

- Uploads are checked by content, stored privately, and public only after a check. The original (with EXIF) is deleted once processed.
- A failed check never publishes. A successful one sorts the image automatically, **with no human check**, including in the 18+ section (the owner's choice; `moderation.nsfw_images_need_review` turns review back on). The model cannot judge age or consent, and it makes mistakes. Reports and `/admin` are the only backstop.
- The 18+ gate is a self-declaration, not age verification.
- **Still missing:** known-abuse hash matching, so production refuses uploads and the sensitive feed. Do not remove that check to get around it.
- Deleting a post hides it, but its processed images stay in the bucket until a retention rule is added. Image links already issued work until they expire (1 hour).
- The thresholds and the model have not been calibrated or evaluated by us.

## Phase 6 as built

- Admins: Argon2id password, TOTP code (each usable once), 2-hour session stored hashed, `SameSite=Strict` cookie, login rate limit.
- The TOTP secret is stored unencrypted in the database, so protect database access.
- Admin changes are written to `audit_log` before they run. The entry therefore records an attempt.
- Strikes are issued only by an admin decision. Clearing cookies still evades them.
- Admin-removed content is kept for 180 days, then erased. Confirm the period your law requires.
- Accepting an appeal restores content removed through a report. It does not restore a refused image.
