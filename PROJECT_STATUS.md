# Project status (26 December 2026)

## Completed
- Phase 0: architecture, approved.
- Phase 1: foundation in TypeScript, approved.
- Phase 2: anonymous identity, rate limits, proxy. **Awaiting approval.**

## Current architecture
Fastify API (`core` plus `features`: health, anonymous_identity; feeds and uploads hold only their launch gates), PostgreSQL, static Next.js site with a Cloudflare Pages Function proxy.

## Files created in Phase 2
- `backend/src/core/`: client_ip.ts, rate_limit.ts, security.ts
- `backend/src/features/anonymous_identity/`: index, config, token, cookie, repository, service, routes
- `backend/migrations/0002_anonymous_visitors.sql`, `backend/tests/identity.test.ts`
- `frontend/functions/api/[[path]].ts`, `frontend/src/shared/proxy/`, `frontend/src/features/identity/IdentityCard.tsx`

## Files modified
app.ts, main.ts, core/config.ts, core/database.ts, api.test.ts, config/*.toml, compose.yaml, .env.example, .gitignore, frontend (page.tsx, api-client, next.config.ts, tsconfig.json), documents.

## Testing
- Passed: type checks, 22 backend tests (PostgreSQL 16), 5 frontend tests, static build, `npm audit` (0 reported), live runs through the Next dev server and Cloudflare's local emulator.
- Not run: Docker build and `docker compose`, a real browser, a real Cloudflare or Render deployment.

## Known issues
- Rate limits live in memory: they reset on restart and work for one API instance only.
- Clearing cookies gives a new identity; only the per-address limit slows this.
- Two simultaneous first writes from one browser can create two identities.
- With the database down, a request carrying a valid cookie returns 500 rather than 503.
- The query timeout is client-side; it does not cancel the query on the server.
- No linter yet.

## Next step
Phase 3: posts, replies, likes, deletion, general feed, basic reports and admin removal.
