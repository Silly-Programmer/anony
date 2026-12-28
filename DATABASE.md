# Database

Plain PostgreSQL. The SQL files in `backend/migrations/` are the source of truth. Add a new numbered file for a change; never edit one that has run.

```mermaid
erDiagram
  anonymous_visitors ||--o{ posts : writes
  anonymous_visitors ||--o{ comments : writes
  anonymous_visitors ||--o{ violations : has
  anonymous_visitors ||--o{ pauses : paused_by
  anonymous_visitors ||--o{ ip_signals : seen_from
  posts ||--o{ comments : has
  posts ||--o{ post_likes : receives
  comments ||--o{ comment_likes : receives
  posts ||--o{ media : attaches
  media ||--o| moderation_jobs : needs
  media ||--o{ moderation_results : scored
  admins ||--o{ admin_sessions : opens
```

| Table | Owner feature | Holds |
|---|---|---|
| `anonymous_visitors`, `ip_signals` | anonymous_identity | token hash, expiry, address hashes |
| `posts` | posts | text, name, rating, status, counters |
| `comments` | comments | threaded replies, depth up to 100 |
| `post_likes`, `comment_likes` | reactions | one row per like |
| `reports` | reports | category, urgency, outcome |
| `violations` | enforcement | strikes, pauses, appeals |
| `pauses` | enforcement | manual pauses without a strike |
| `admins`, `admin_sessions` | admin_auth | password hash, authenticator secret, sessions |
| `audit_log` | audit | admin actions and their HTTP outcome |
| `announcement` | announcements | one site-wide notice |
| `media` | uploads | image records, spoiler flag |
| `moderation_jobs`, `moderation_results` | moderation | queue and scores |

Status is `pending`, `published`, `held` or `removed`; rating is `general` or `nsfw`. Feeds use partial indexes and a `(created_at, id)` cursor. Authors also see their own pending, held and recently removed posts. `reports` points at its target by id without a foreign key. Comment depth is capped at 100 in the database; the everyday limit is `comments.max_depth` in config.
