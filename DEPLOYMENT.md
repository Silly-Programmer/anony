# Deployment

Text only: Neon (database), Render (API), Cloudflare Pages (site). Free plans change, so check them when you sign up.

1. Push to GitHub. `.env` must not be committed.
2. Create a Neon project for production. Put its connection string in `.env`, run the two commands below, then restore your development value.
   ```bash
   npm run migrate --prefix backend
   npm run admin:create --prefix backend -- yourname
   ```
3. Make two secrets, each with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
4. Render: new web service, Docker, Dockerfile path `backend/Dockerfile`, root directory empty, health check `/api/healthz`.
5. Cloudflare Pages: root directory `frontend`, build command `npm run build`, output `out`.
6. Test the live site: post, reply, like, report, remove, appeal, admin sign-in.

| Variable | Where | Purpose |
|---|---|---|
| `DATABASE_URL` | Render | Pooled Neon connection |
| `IDENTITY_SECRET` | Render | Signs visitor cookies |
| `PROXY_SECRET` | Render and Pages | Same value on both |
| `APP__SECURITY__PUBLIC_ORIGIN` | Render | The site's `https://` address |
| `ALERT_WEBHOOK_URL` | Render, optional | Report and appeal alerts |
| `API_ORIGIN` | Pages | The API's `https://` address |
| `IDENTITY_SECRET_PREVIOUS` | Render, rarely | Only while changing the secret |

## Good to know

- Production does not migrate on start. Run `migrate` yourself after adding a migration.
- The Docker image has no scripts, so create admins from your computer.
- A free Render service sleeps when idle; the site shows "Waking the server".
- Neon's free restore window is short. Export a backup now and then.
- Posting refused on the live site usually means `APP__SECURITY__PUBLIC_ORIGIN` does not match the address.
- Security headers come from `frontend/public/_headers`.

## Memory on a 512 MB server

The Docker build unpacks the image model (`backend/scripts/export-model.ts`), so the server never loads `nsfwjs`. The log lines "image model ready" and "image checked" include `memory_mb`. A build that fails at the export step means the unpacked model did not match the original.
