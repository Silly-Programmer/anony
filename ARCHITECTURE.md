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
                   enforcement admin_auth audit alerts erasure uploads
                   moderation health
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

- Reports for child safety, intimate images or illegal content hide the target until an admin decides.
- An admin removes or dismisses. Strikes are only ever given by an admin: two warnings, then 24 hours, 7 days and 30 days of no posting. They expire after 90 days and can be appealed once.
- Admin-removed content is kept 180 days, then erased. Posts deleted by their author are erased at once, unless an urgent report is open.

## Images (development only)

The upload goes to the API, then to quarantine storage. A job checks it with NSFWJS: explicit above 0.6 is blocked, otherwise adult above 0.5 moves the post to 18+. The clean copy loses its metadata. Failed checks are retried, then held for an admin. Nothing is shown before it passes.

Production refuses uploads and the 18+ feed. Before changing that: matching against known abuse images, calibrated thresholds, and a legal check.

## Security and limits

- Protections: origin and custom-header checks, proxy secret, rate limits, parameterised SQL, escaped text, Content Security Policy (allows inline scripts), Argon2id and one-time codes for admins, admin audit log.
- Clearing cookies gives a new identity, so strikes can be evaded.
- Anyone can hide a post for review by filing an urgent report. Watch for abuse.
- Rate limits live in memory, so run one API instance.
- The authenticator secret is stored unencrypted. Protect database access.
- No complaint contact is published.
