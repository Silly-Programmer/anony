# Deployment

Not deployed yet; that is Phase 9. The plan is in ARCHITECTURE.md, sections 2 and 4.

| Variable | Needed | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | Application connection (pooled on Neon) |
| `MIGRATION_DATABASE_URL` | no | Direct connection for migrations |
| `APP_ENV` | yes in production | `production` (set in the Docker image) |
| `CONFIG_DIR` | no | Defaults to `config` |
| `IDENTITY_SECRET` | yes in production | Signs visitor cookies, 32+ characters |
| `IP_HASH_SECRET` | yes in production | Keys the address hashes, 32+ characters |
| `PROXY_SECRET` | yes in production | Proves a request came through our proxy, 32+ characters |
| `APP__SECURITY__PUBLIC_ORIGIN` | yes in production | The site's `https://` address |
| `IDENTITY_SECRET_PREVIOUS` | no | Only during rotation |
| `S3_BUCKET_URL`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | with uploads | Private bucket |
| `WORKER_TOKEN` | with uploads | Shared with the worker, 32+ characters |
| `ADMIN_TOKEN` | no | Enables the admin endpoints, 32+ characters |
| `PORT` | no | Used if `APP__SERVER__PORT` is unset |

Production does not migrate on start: run `npm run migrate` (in the container: `node src/main.ts migrate`) first. Point health checks at `/api/healthz`.

## Proxy (Cloudflare Pages)

Root directory `frontend`, build command `npm run build`, output `out`. The `functions/` folder is picked up from the root directory. Set two variables on the Pages project: `API_ORIGIN` (the API's `https://` address) and `PROXY_SECRET` (same as on the API, stored as a secret).

## Worker

Runs anywhere with Node, including your own computer: `npm install`, `npm run check`, `npm start` in `moderation-engine/`. It needs `WORKER_TOKEN`, `API_URL` and `WEBSITE_ORIGIN`. Behind the production proxy, set both to the website's address. Optional: `HEALTH_PORT`, `MODEL_THREADS`, `POLL_SECONDS`, `JOB_TIMEOUT_SECONDS`.
