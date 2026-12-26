# Database design (Phase 0 proposal)

Plain PostgreSQL, numbered SQL migrations, no provider-specific features.

## ER diagram

```mermaid
erDiagram
  anonymous_visitors ||--o{ posts : writes
  anonymous_visitors ||--o{ comments : writes
  posts ||--o{ comments : has
  comments ||--o{ comments : replies
  posts ||--o{ post_likes : receives
  comments ||--o{ comment_likes : receives
  anonymous_visitors ||--o{ post_likes : gives
  anonymous_visitors ||--o{ comment_likes : gives
  anonymous_visitors ||--o{ media : uploads
  posts ||--o{ media : attaches
  media ||--o{ moderation_jobs : needs
  moderation_jobs ||--o{ moderation_results : produces
  anonymous_visitors ||--o{ violations : accumulates
  violations ||--o| appeals : contested_by
  anonymous_visitors ||--o{ restrictions : receives
  anonymous_visitors ||--o{ reports : files
  admins ||--o{ audit_log : performs
```

## Tables

| Table (owner feature) | Main columns |
|---|---|
| `anonymous_visitors` (identity) | id uuid, token_hash unique, created_at, expires_at, last_seen_at |
| `ip_signals` (identity) | visitor_id, ip_hmac, seen_on; kept 30 days |
| `posts` (posts) | id uuidv7, author_id, body, rating, status, like_count, reply_count, created_at, deleted_at |
| `comments` (comments) | id, post_id, parent_id, depth, author_id, body, status, like_count, created_at, deleted_at |
| `post_likes`, `comment_likes` (reactions) | primary key (target_id, visitor_id) |
| `media` (uploads) | id, post_id, owner_id, position, state, object_key, thumb_key, mime, bytes, width, height, sha256 |
| `moderation_jobs` (moderation) | id, media_id, state, attempts, run_after, lease_token, lease_until, last_error |
| `moderation_results` (moderation) | id, job_id, model_name, model_version, score, verdict |
| `violations`, `restrictions`, `appeals` (enforcement) | visitor_id, kind, post_id, expires_at, reversed_at |
| `reports` (reports) | id, target_type, target_id, reporter_id, category, priority, state, due_at |
| `admins`, `admin_sessions`, `audit_log` (admin_auth) | Argon2id password hash, TOTP secret, actor, action, target |

There is no `system_settings` table at first. Configuration lives in files and environment variables, so it is validated at startup.

Built so far: `anonymous_visitors` and `ip_signals` (migration 0002). Migration 0003 adds `posts`, `comments`, `post_likes`, `comment_likes` and `reports`. When an old visitor is purged, their content stays with an empty author.

## Constraints and indexes

- `rating IN ('general','nsfw')`, `status IN ('pending','published','held','removed')`.
- `depth BETWEEN 0 AND 4`, a configurable limit below that hard ceiling.
- A parent comment must belong to the same post: unique `(id, post_id)` and a foreign key on `(parent_id, post_id)`.
- One partial index per feed:

```sql
CREATE INDEX posts_general_feed ON posts (created_at DESC, id DESC)
  WHERE rating = 'general' AND status = 'published' AND deleted_at IS NULL;
CREATE INDEX posts_nsfw_feed ON posts (created_at DESC, id DESC)
  WHERE rating = 'nsfw' AND status = 'published' AND deleted_at IS NULL;
```

## Keeping NSFW out of the general feed

1. The `posts` repository is the only code that selects posts, and every listing function requires a rating argument.
2. `feeds` calls those functions; it writes no post SQL.
3. Post detail, comments, search and thumbnails apply the same rule, not only the feed.
4. Comments inherit the post's rating by joining to it, so reclassifying a post moves its thread.
5. Tests insert NSFW, pending and removed rows and assert that no general endpoint returns them.

## Pagination, transactions, retention

Cursor pagination on `(created_at, id)`. A like and its counter change in one transaction. `ON CONFLICT DO NOTHING` makes likes safe to repeat.

Proposed retention, to be confirmed by a lawyer:

| Data | Kept |
|---|---|
| Expired visitor with no content | 30 days |
| IP signals | 30 days, unless law requires longer |
| Abandoned uploads | 24 hours |
| Posts deleted by their author | Hidden at once; purged after the legally required period |
| Content under a legal or safety hold | As the law requires, access restricted and logged |

Migration 0005 adds `author_name` to posts and comments, image order and size on `media`, retry and lease columns on `moderation_jobs`, and `moderation_results`.
Migration 0006 adds the `adult` and `blocked` verdicts and `adult_score`.
