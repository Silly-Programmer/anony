# Deployment

Not deployed yet; that is Phase 9. The plan is in ARCHITECTURE.md, sections 2 and 4.

| Variable | Needed | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | Application connection (pooled on Neon) |
| `MIGRATION_DATABASE_URL` | no | Direct connection for migrations |
| `APP_ENV` | yes in production | `production` (set in the Docker image) |
| `CONFIG_DIR` | no | Defaults to `config` |
| `PORT` | no | Used if `APP__SERVER__PORT` is unset |

Production does not migrate on start: run `npm run migrate` (in the container: `node src/main.ts migrate`) first. Point health checks at `/api/healthz`.
