# Project status (26 December 2026)

## Completed
- Phases 0 to 4, in TypeScript (Rust was dropped in Phase 1).
- Phase 5, waiting for approval: NSFWJS engine (now inside the backend) with retries, timeouts and automatic sorting; images attached to posts; formatting; random per-thread names; 18+ section (development only); review page.

## Testing
- Passed: 45 backend tests (PostgreSQL 16, including the real model in its thread), 10 frontend tests, backend type check, and one end-to-end upload with a local stand-in for storage.
- **Not run:** Neon, Tigris, Docker build, browser check.

## Known issues
- Thresholds are uncalibrated placeholders.
- The API uses about 430 MB with the model loaded, close to a 512 MB free host.
- Deleted or removed posts are erased (files and rows), except under an urgent report. Single deleted comments are only hidden. There is no 180-day preservation period yet.
- Rate limits are in memory (one API instance). No Content Security Policy, no linter.

## Next step
Run it with real services, calibrate, then Phase 6: strikes, restrictions, appeals, audit log, proper admin login.
