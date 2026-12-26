# Project status (26 December 2026)

## Completed
- Phase 0: architecture, approved.
- Phase 1: foundation in TypeScript, approved.
- Phase 2: anonymous identity, rate limits, proxy. Approved.

- Phase 3: posts, replies, likes, deletion, general feed, reports, admin removal, new interface. Approved (user asked to start Phase 4).

## Current architecture
Fastify API (`core` plus `features`: health, anonymous_identity, posts, comments, reactions, feeds, reports, admin_auth; uploads holds only its launch gate), PostgreSQL, static Next.js site with a Pages Function proxy.

## Testing
- Passed: type checks, 30 backend tests (PostgreSQL 16), 5 frontend tests, static build, and a headless Chromium run (post, like, reply, report, theme, delete).
- Not run: Docker, other browsers, real deployment, load testing. `npm audit` not rerun (no dependency changes).

## Known issues
- Rate limits are in memory: one API instance only, reset on restart.
- Clearing cookies gives a new identity.
- Popular shows one page. A thread loads all its replies (capped at 500).
- No Content Security Policy yet. No linter.
- With the database down, some requests return 500 rather than 503.

## Next step
Phase 4 code written: signed uploads, quarantine, worker, metadata stripping, thumbnails, picker. Not tested against real storage or PostgreSQL. Not done: attaching images to posts, deleting old quarantine objects. Uploads stay disabled.
