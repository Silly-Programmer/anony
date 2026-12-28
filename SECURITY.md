# Security, privacy and safety

This is engineering guidance, not legal advice.

## 1. Privacy: what "anonymous" means here

It means no name, email or phone. It does **not** mean untraceable.

- Hosting providers see IP addresses and may log them.
- One cookie links all posts from one browser inside our database.
- Authorities can lawfully demand data.
- Writing style and image content can identify someone.
- A hashed IPv4 address can be brute-forced if the secret leaks, so we use a keyed HMAC with a rotating secret and short retention. It is still personal data.

Clearing cookies gives a new identity, so per-visitor limits can be evaded. Mitigation: tighter limits for new visitors, per-address rate limits, content hash blocking. No fingerprinting. An IP signal alone never bans anyone, because colleges and mobile networks share addresses.

## 2. Identity tokens

- 256-bit random token from the operating system, plus an HMAC so forged values are rejected without a database query. Only a hash is stored.
- Cookie: `__Host-` prefix, `Secure`, `HttpOnly`, `SameSite=Lax`, 90 days, renewed on use.
- Issued on the first write, not on browsing.
- The NSFW opt-in is a separate preference. It is a self-declaration, **not** age verification.
- Losing the cookie means losing the ability to delete your posts. The UI says so.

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
| Hostile image attacking the decoder | The decoder runs in the API process, which holds the database and storage secrets: keep `sharp` updated. A thread is not a security boundary |
| Admin takeover | Argon2id, TOTP, short sessions, audit log, no default password |
| Report abuse | A single report cannot hide content; urgent categories hide only after several distinct reporters |
| Secrets in Git | `.env` ignored, `.env.example` without values |
| Tampered model or dependency | Pinned versions, model checksums, `npm audit` |

Logs never contain tokens, signed URLs, post bodies or raw IPs from our code.

## 4. Moderation and images

- Uploads are checked by content, stored privately, and public only after a check. The original (with EXIF) is deleted once processed.
- A failed check never publishes. A successful one sorts the image automatically, with no human check, including in the 18+ section (`moderation.nsfw_images_need_review` turns review back on). The model cannot judge age or consent, and it makes mistakes. Reports and `/admin` are the only backstop.
- The 18+ gate is a self-declaration, not age verification.
- **Still missing:** known-abuse hash matching, and calibrated thresholds. Production can enable uploads and the 18+ feed, but the safety of doing so is an operational decision.
- Deleting a post hides it, and its image files are erased after the preservation period. Image links already issued work until they expire (1 hour by default).

## 5. Admin

- Admins: Argon2id password, TOTP code (each usable once), a short session stored hashed, `SameSite=Strict` cookie, login rate limit.
- The TOTP secret is stored unencrypted in the database, so protect database access.
- Admin changes are written to `audit_log` before they run. The entry therefore records an attempt, and the HTTP outcome is filled in on response.
- Admin-removed content is kept 180 days, then erased. Confirm the period your law requires.
- There are no strikes, appeals or manual pauses; those were removed in migrations 0012 and 0013. An admin can remove or dismiss a report, or permanently erase content.
- `DELETE /v1/admin/content/:type/:id` erases permanently and bypasses preservation holds. Use it deliberately.
