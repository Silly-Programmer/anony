# Anonymous

A social network without accounts. Phase 1: foundation only; there is no posting yet.

## Run it

Needs Docker, and Node 22.18 or newer. Run from the repository root.

```bash
docker compose up --build          # database and API on :8080
cd frontend && npm ci && npm run dev   # in a second terminal, site on :3000
```

Without Docker for the API (your own PostgreSQL):

```bash
export DATABASE_URL=postgres://anon:devonly@127.0.0.1:5432/anon_dev
cd backend && npm ci && npm run dev
```

## Test it

```bash
cd backend && npm ci && npm run typecheck && npm test   # database test is skipped
TEST_DATABASE_URL=postgres://anon:devonly@127.0.0.1:5432/anon_dev npm test
cd ../frontend && npm ci && npm test && npm run typecheck && npm run build
```

## Where things are

| To change | Look in |
|---|---|
| Ordinary settings | `config/*.toml`, or `APP__SECTION__KEY` variables |
| A feature | `backend/src/features/<name>/` |
| Shared infrastructure | `backend/src/core/` |
| Database schema | `backend/migrations/` (never edit an applied migration) |
| The website | `frontend/src/features/<name>/` |

Design: ARCHITECTURE.md, DATABASE.md, SECURITY.md, API.md, DEPLOYMENT.md.
