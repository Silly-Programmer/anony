# Project status (26 December 2026)

## Completed
- Phases 0 to 4, in TypeScript (Rust was dropped in Phase 1).
- Phase 5, waiting for approval: NSFWJS worker with retries, timeouts and automatic sorting; images attached to posts; formatting; random per-thread names; 18+ section (development only); review page.

## Testing
- Passed against PostgreSQL 16: 39 backend tests, 10 frontend tests, 5 worker tests, and a browser run of the whole flow with the real worker process.
- Those runs used stand-ins for `fastify`, `pg`, `zod` types, the model libraries and storage, because packages could not be installed. The browser run used a test bundle, not Next.js.
- **Not run:** `npm install`, the real model (TensorFlow.js, NSFWJS), Neon, Tigris, `next build`, `next dev`.

## Known issues
- Thresholds are uncalibrated placeholders.
- `moderation-engine` has no lock file until the first `npm install`; commit it then.
- Images of deleted posts stay in the bucket.
- Rate limits are in memory (one API instance). No Content Security Policy, no linter.

## Next step
Run it with real services, calibrate, then Phase 6: strikes, restrictions, appeals, audit log, proper admin login.
