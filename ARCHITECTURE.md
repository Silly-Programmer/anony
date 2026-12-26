# Anonymous: Architecture (Phase 0)

Status: approved; the operator is in India. The NSFW feed stays off unless legal advice says it can be run lawfully. Provider facts checked 26 December 2026.

## 1. What we are building

A Twitter-like social network with no accounts. Anyone can read. Anyone can post, reply and like using an anonymous cookie. General and NSFW content are separated on the server. Images stay private until a separate worker has checked them. Repeat mistakes lead to escalating restrictions.

### Launch gates (read first)

| Capability | Built? | Public at launch? | What must be true first |
|---|---|---|---|
| Text posts, replies, likes | Yes | Yes | Reporting, removal and rate limits work |
| Image uploads | Yes | No | Known-abuse-material hash matching is in place, and someone can act on reports quickly |
| NSFW feed | Yes, behind a flag | No | A lawyer confirms it is lawful where you and your users are, and every provider's terms allow it |

The reasons are in SECURITY.md. In short: a nudity classifier cannot detect child abuse material, and in India publishing sexually explicit material online is an offence (IT Act s.67A).

## 2. Architecture

A **modular monolith** API (one deployable Node program, strictly divided by feature) plus one **separate moderation worker**.

```mermaid
flowchart LR
  B[Browser] --> P[Cloudflare Pages<br/>static Next.js]
  B -->|/api/* same origin| F[Pages Function proxy]
  F --> A[Fastify API]
  A --> D[(PostgreSQL / Neon)]
  B -->|signed upload and download| S[(S3 storage / Tigris)]
  W[Moderation worker] -->|outbound HTTPS only| A
  W -->|signed URLs| S
```

Three decisions that differ from, or add to, your brief:

1. **The worker never connects to the database.** It asks the API for a job and receives short-lived signed URLs. It holds one secret, no database or storage passwords. It can run on your laptop behind home Wi-Fi. The jobs still live in PostgreSQL.
2. **The browser talks to one origin.** If the site were on `pages.dev` and the API on `onrender.com`, the visitor cookie would be a third-party cookie, which browsers may block. A small proxy function avoids this.
3. **Next.js is exported as static files.** No server rendering, so no server CPU limit. Trade-offs: post pages use `/post?id=...`, and search engines and link previews see less.

## 3. Technology decisions

| Choice | Why | Trade-off |
|---|---|---|
| Node 22, TypeScript, Fastify | One language for the whole project, quick to write and debug | Uses more memory than Rust; heavy work can block the event loop |
| `pg` with plain SQL | You see exactly what runs, no ORM to learn | Queries are not type-checked; tests must cover them |
| PostgreSQL (Neon) | Relational, portable, also works as a job queue | Free compute is capped |
| Next.js, TypeScript, Tailwind | Your stack, large ecosystem | Static export drops server features |
| Tigris | S3-compatible, free tier without a card | Only 5 GB |
| `onnxruntime-node` (later) | Runs standard models on CPU | To be verified in Phase 5 |
| Falconsai or Marqo classifier | Apache-2.0 licence | Gives only normal/NSFW; must be calibrated |

NudeNet is AGPL-3.0, which can require you to publish your source when users use it over a network. It is left out unless you choose to accept that.

Changed during Phase 1 at the owner’s request: the backend moved from Rust to TypeScript. Locked: Node 22, Fastify 5, pg 8, Zod 4, Next.js 16.5.3, React 19.3, TypeScript 5.9 (exact versions in the lock files).

## 4. Free hosting and storage

Free terms change often and some sources disagree. Confirm on each sign-up page.

| Need | Recommended | Limits | Card | Alternatives |
|---|---|---|---|---|
| Frontend | Cloudflare Pages | Proxy calls count toward 100,000 requests/day | Not expected, unverified | Render static site |
| API | Render free web service | 512 MB, 0.1 CPU, sleeps after 15 idle minutes, 750 h/month, 5 GB bandwidth | Reports conflict | SnapDeploy (100 h/month, little known) |
| Database | Neon Free | 100 CU-hours/month, 1 GB | No | Any PostgreSQL |
| Storage | Tigris | 5 GB, 10k writes, 100k reads per month | No | Backblaze B2 (10 GB); DBByte (young service, its pages disagree on limits) |
| Worker | Your own computer | Works only while it is on | No | A paid VM later |

Not suitable for a no-card start: Cloud Run (card required), Koyeb (card and $29 hold), Hugging Face Docker Spaces (now paid), Cloudflare R2 (card required, per third-party reports).

**What this means in practice**

- The first visit after a quiet period can take about a minute.
- Render says free instances are not for production. Treat this as a demo deployment.
- When your computer is off, images stay "pending". They are never published unchecked.
- About 3 storage writes per image gives roughly 3,000 images a month.
- Neon at 0.25 CU running all month needs about 182 CU-hours, above the free 100. So polling must not wake the database. The API keeps an in-memory "jobs waiting" flag, set on upload and at startup, and does a full database sweep only hourly. The health check must not query the database.

Sources: [Neon pricing](https://neon.com/pricing), [Neon free tier FAQ](https://neon.com/faqs/managed-postgres-databases-free-tier), [hosting survey](https://snapdeploy.dev/state-of-free-hosting) (written by a competing host), [Render summary](https://agentdeals.dev/vendor/render), [Tigris summary](https://agentdeals.dev/vendor/tigris), [DBByte docs](https://dbbyte.com/docs).

## 5. Folder structure

```text
anonymous/
  config/                    # default, development, testing, production (TOML)
  backend/
    migrations/  tests/
    src/
      main.ts  app.ts        # app.ts only wires features together
      core/                  # config, database, errors, http
      features/
        anonymous_identity/
        posts/
          index.ts           # the only public interface
          config.ts  routes.ts  service.ts  repository.ts  schemas.ts
        comments/ reactions/ feeds/ uploads/ moderation/ enforcement/
        publishing/ reports/ admin_auth/ health/
  moderation-engine/         # from Phase 4: separate TypeScript worker
  contracts/                 # from Phase 4: types shared by API and worker
  frontend/
    src/  app/  features/  shared/
  docs/
```

A feature only creates the files it needs.

Changes from your sketch: the storage trait moves to `core/storage` because it is infrastructure; `enforcement` is split from `moderation` (judging content and punishing visitors are different jobs); `publishing` prevents `uploads` and `moderation` from depending on each other in a circle.

### Dependency rules

```text
publishing, feeds, reports, admin screens
        ↓
posts, comments, reactions, uploads, moderation, enforcement, anonymous_identity
        ↓
core
```

- Dependencies point downward, or sideways without cycles (`reactions` → `posts`, `comments` → `posts`).
- Only a feature's repository queries its tables. Others call functions exported in its `index.ts`.
- When two features must change data together, the caller passes one database transaction to both.

### Configuration

Order of precedence: defaults, then environment file, then environment variables. Each feature's `config.ts` owns its section and validates it at startup. Secrets come only from environment variables. Flags such as `feeds.nsfw_feed_enabled` and `uploads.enabled` default to off in production and are enforced by the API, not just hidden in the UI.

## 6. Request flows

### Text post

```mermaid
sequenceDiagram
  Browser->>API: POST /api/v1/posts
  API->>API: check origin, size, rate limit
  API->>Identity: verify cookie or issue one
  API->>Enforcement: is visitor restricted?
  API->>Posts: validate and insert
  API-->>Browser: 201 Created
```

### Image post and moderation

```mermaid
sequenceDiagram
  Browser->>API: ask for upload
  API-->>Browser: signed URL to quarantine
  Browser->>Storage: upload image
  Browser->>API: create post (status pending)
  Worker->>API: claim job
  API-->>Worker: job and signed URLs
  Worker->>Storage: download original
  Worker->>Worker: check, decode, hash match, re-encode, classify
  Worker->>Storage: write clean image and thumbnail
  Worker->>API: scores, model version
  API->>API: decide: publish, hold for review, or remove
```

| Outcome | General post | Effect |
|---|---|---|
| Safe (score below low threshold) | Publish | None |
| Suspicious (between thresholds) | Hold for a human | No strike |
| Explicit (above high threshold) | Remove from general | Warning or strike, appealable |
| Rejected (hash match or moderator) | Never publish | Separate illegal-content procedure |

Starting thresholds of 0.20 and 0.90 are placeholders to be calibrated in Phase 5. A post with several images takes the strictest result. Any error or timeout means "not published".

**Job queue:** workers claim rows using `FOR UPDATE SKIP LOCKED` with a lease. A crashed worker's lease expires and the job is retried with growing delays. After 3 failures it goes to manual review. Results are accepted only for the current lease, so duplicates do no harm.

**Three strikes (configurable):** 1 warning; 2 strong warning; 3 posting paused 24 h; 4 paused 7 days; 5 or more, 30 days and moderator review. Strikes expire after 90 days. A successful appeal reverses the strike.

## Changes in Phase 5

- **Uploads go through the API**, not straight to storage with a signed URL. The API checks the bytes before anything is stored, and the bucket needs no CORS rules. Cost: image traffic passes through the API once. Images are still viewed directly from storage with short-lived links.
- **The sensitive section runs in development.** Production still refuses it, and uploads, at startup.
- `moderation` depends on `posts` and `uploads`; `posts` receives its image queue from `app.ts`, so there is no cycle and no separate `publishing` feature.
- The model is NSFWJS `MobileNetV2Mid` (MIT) on TensorFlow.js, replacing ONNX Runtime: a safe/unsafe model cannot separate suggestive from explicit. Its five classes can. Images are sorted automatically instead of being held.
- Accounts of strikes and appeals remain Phase 6.

## 7. Scalability

| Bottleneck | Now | Later |
|---|---|---|
| Feed queries | Partial indexes, cursor pagination | Cache, read replicas |
| Like counters on popular posts | Counter column, same transaction | Batched counters |
| Inference speed | One image at a time | More workers, batching |
| In-memory rate limits and job flag | Fine for one API instance | Shared store (PostgreSQL first, Redis if measured need) |
| Database connections | Small pool, pooled endpoint | Tune or move provider |
| Image delivery | Signed URLs straight from storage | CDN, with removal and purge rules |

The API keeps no sessions in memory, so it can be copied. The two in-memory items above must move before running more than one instance. A feature can later become its own service because others already reach it only through its public interface.

## 8. Roadmap

| Phase | Delivers | Done when |
|---|---|---|
| 0 | These documents | You approve |
| 1 | Workspace, config, database, Docker, errors, logs, health | Starts locally with one command; tests pass |
| 2 | Visitor tokens, cookies, rate limits, proxy | Forged and expired tokens are rejected |
| 3 | Posts, replies, likes, deletion, general feed, **basic reports and admin removal** | NSFW rows can never appear in the general feed (tested) |
| 4 | Storage, quarantine, **worker skeleton** that decodes, strips metadata, makes thumbnails | Nothing unapproved is downloadable |
| 5 | ONNX inference, thresholds, retries | Calibrated on a lawful test set |
| 6 | Strikes, appeals, full moderation, age gate, audit log | Policy tests pass |
| 7 | Frontend polish, accessibility, themes | Works on phone and desktop |
| 8 | Security and load testing | Known issues fixed or recorded |
| 9 | Deployment and runbooks | Launch gates reviewed |

Two changes to your plan: basic reporting and removal move to Phase 3, because public posting is unsafe without them; a minimal worker starts in Phase 4, because thumbnails and metadata stripping need it.
