# Security, privacy and safety (Phase 0)

This is engineering guidance, not legal advice.

## 1. Legal risks to resolve before launch

These apply if you or your users are in India. Elsewhere, check the local equivalents.

- **IT Act s.67 and s.67A** make publishing obscene or sexually explicit electronic material an offence. An age gate or a separate NSFW section does not remove this.
- **s.67B** covers material depicting children and is far more serious.
- **IT Rules 2021, as amended from 20 February 2026**, apply to platforms hosting user content. Published legal summaries describe: 3 hours to act on court or government takedown orders, 2 hours for complaints about intimate or nude imagery, 36 hours for other removal requests and 7 days for general grievances. A grievance contact is also required, and removed content must be preserved for a set period.
- **CERT-In directions and data protection law (DPDP)** may require log retention and rules for children's data. Confirm these with a lawyer; they were not re-checked in this phase.

One student cannot watch a public site around the clock. Until someone can, keep it small or invite-only.

Sources: [s.67A text](https://www.indiacode.nic.in/bitstream/123456789/13116/1/it_act_2000_updated.pdf), [2026 amendment summary](https://www.legal500.com/intelligence/india/media-telecoms-it-entertainment/meity-notifies-the-it-amendment-rules-2026).

## 2. Child abuse material and intimate imagery

- A nudity classifier **does not** detect age or consent. Never rely on it for this.
- Before public image uploads, integrate known-material hash matching. Candidates: Microsoft PhotoDNA Cloud (for qualified organisations, application needed), IWF Image Intercept (check eligibility), Cloudflare's CSAM Scanning Tool (free, but it only scans images served through Cloudflare's cache, so signed storage URLs bypass it).
- Hash matching is **not built**. It must be added to the moderation engine, failing closed, before public uploads.
- On a match or credible report: block immediately, restrict access, preserve as the law requires, do not copy or view more than necessary, report to the proper authority (in India, cybercrime.gov.in; confirm your exact duties), record the action.
- These reports go to a top-priority queue and are never treated as ordinary NSFW.
- **Never collect such material for testing.** Test with harmless images and a fake classifier that returns chosen scores. Use explicit test data only from a lawful, licensed source, after legal advice.
- Check each provider's acceptable use terms before enabling NSFW. This was not verified.

## 3. Privacy: what "anonymous" means here

It means no name, email or phone. It does **not** mean untraceable.

- Hosting providers see IP addresses and may log them.
- One cookie links all posts from one browser inside our database.
- Authorities can lawfully demand data.
- Writing style and image content can identify someone.
- A hashed IPv4 address can be brute-forced if the secret leaks, so we use a keyed HMAC with a rotating secret and short retention. It is still personal data.

Clearing cookies gives a new identity, so strikes can be evaded. Mitigation: tighter limits for new visitors, IP-based rate limits, content hash blocking. No fingerprinting. An IP signal alone never bans anyone, because colleges and mobile networks share addresses.

## 4. Identity tokens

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


## 5. Threats and controls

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
