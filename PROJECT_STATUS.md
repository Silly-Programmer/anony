# Project status (26 December 2026)

## Completed
- Phase 0: architecture, approved.
- Phase 1: foundation, ported from Rust to TypeScript at the owner’s request. **Awaiting approval.**

## Current architecture
Fastify API (`core` plus `features`: health; feeds and uploads hold only their launch gates), PostgreSQL, static Next.js site.

## Changes in this port
Removed the Rust workspace. New `backend/` in TypeScript. Updated config, Dockerfile and documents. `log.json` removed: logs are always JSON.

## Testing
- Passed: backend type check, 8 tests including migrations on PostgreSQL 16, live smoke test, `npm audit` (0 reported). Frontend unchanged.
- Not run: Docker build and `docker compose`; no browser check.

## Known issues
- No linter yet.
- No per-handler timeout; database query timeouts arrive with the first real queries.

## Next step
Phase 2: anonymous identity, cookies, rate limits, proxy function.
