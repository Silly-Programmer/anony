# Architecture

## Shape

One TypeScript API (Fastify) divided by feature, and a static Next.js website. The image model runs inside the API, in its own thread.

```mermaid
flowchart LR
  B[Browser] --> P[Cloudflare Pages: static site]
  B -->|/api, same origin| F[Pages Function proxy]
  F --> A[Fastify API]
  A --> D[(PostgreSQL)]
  A --> S[(S3 storage, when uploads are on)]
  B -->|short-lived image links| S
  A -.-> W[Discord or Slack webhook]
```

The proxy keeps the visitor cookie first-party. The static export means post pages use `/post?id=...`, and link previews see little.

## Folders

```text
config/            default, development, production (TOML)
backend/src/
  app.ts           wires features together
  core/            config, database, security, rate limits, input, storage
  features/        anonymous_identity posts comments reactions feeds reports
                   enforcement admin_auth admin_desk audit alerts erasure
                   announcements uploads moderation health review_context
backend/migrations/
frontend/src/
  app/             pages
  features/        one folder per feature
  shared/          api client, proxy, rich text, small UI parts
frontend/functions/  the proxy entry point
```

Rules: a feature owns its tables and shares functions through its `index.ts`. Secrets come only from environment variables. Each feature validates its own config section at startup.

## Visitors

No accounts. The first write creates a signed, HttpOnly cookie lasting 90 days from the last visit. The database stores only a hash of it, plus a keyed hash of the network address for about 30 days. Each post gets a random display name.

## Moderation

- Urgent reports (`child_safety`, `intimate_image`, `illegal`) hide the target once enough distinct visitors have reported it (`reports.hide_after`, default 3). Ordinary reports queue for review.
- An admin can remove or dismiss. There are no strikes, appeals or manual pauses; those tables were dropped in migrations 0012 and 0013.
- Admin-removed content is kept 180 days, then erased. Posts deleted by their author are erased at once, unless an open report must be preserved.
- `DELETE /v1/admin/content/:type/:id` erases permanently, bypassing preservation.

## Images

The upload goes to the API, then to quarantine storage. A job checks it with NSFWJS: explicit above 0.6 is blocked, otherwise adult above 0.5 moves the post to 18+. The clean copy loses its metadata. Failed checks are retried, then held for an admin. Nothing is shown before it passes.

Uploads and the 18+ feed can be enabled in production. `config/production.toml` turns both on; `uploads.allow_in_production` gates the upload path, and both require `moderation.enabled = true`. Before widening this in a real launch: matching against known abuse images, calibrated thresholds, and a legal check.

## Security and limits

- Protections: origin and custom-header checks, proxy secret, rate limits, parameterised SQL, escaped text, Content Security Policy, Argon2id and one-time codes for admins, admin audit log.
- Clearing cookies gives a new identity, so moderation limits can be evaded. Per-address rate limits mitigate this.
- Urgent reports need several distinct reporters to hide content, which limits abuse.
- Rate limits live in memory, so run one API instance.
- The authenticator secret is stored unencrypted. Protect database access.
