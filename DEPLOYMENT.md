# Deployment

Not deployed yet; that is Phase 9. The plan is in ARCHITECTURE.md, sections 2 and 4.

| Variable | Needed | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | Application connection (pooled on Neon) |
| `APP_ENV` | yes in production | `production` (set in the Docker image) |
| `CONFIG_DIR` | no | Defaults to `config` |
| `IDENTITY_SECRET` | yes in production | Signs visitor cookies, 32+ characters |
| `PROXY_SECRET` | yes in production | Proves a request came through our proxy, 32+ characters |
| `APP__SECURITY__PUBLIC_ORIGIN` | yes in production | The site's `https://` address |
| `IDENTITY_SECRET_PREVIOUS` | no | Only during rotation |
| `S3_BUCKET_URL`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | with uploads | Private bucket |
| `ADMIN_TOKEN` | no | Enables the admin endpoints, 32+ characters |
| `S3_REGION` | no | Defaults to `auto` (Tigris); set it for providers that need a region |
| `PORT` | no | Used if `APP__SERVER__PORT` is unset |

Production does not migrate on start: run `npm run migrate` (in the container: `node src/main.ts migrate`) first. Point health checks at `/api/healthz`.

## Proxy (Cloudflare Pages)

Root directory `frontend`, build command `npm run build`, output `out`. The `functions/` folder is picked up from the root directory. Set two variables on the Pages project: `API_ORIGIN` (the API's `https://` address) and `PROXY_SECRET` (same as on the API, stored as a secret).

## Image checks

They run inside the API, with the model in its own thread. No second service. Uploads are refused in production, so the model is not loaded there.
