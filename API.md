# API

Base path `/api`. Every response has an `x-request-id` header.

- **Writes** (`POST`, `PUT`, `DELETE`) need an `Origin` equal to the site's address and the header `x-anon-request: 1`.
- In production every request except `/healthz` must come through the Cloudflare proxy.
- 18+ content needs the header `x-nsfw-ok: 1` (development only).
- Errors look like `{"error":{"code":"not_found","message":"..."}}`. A 429 has `retry-after` in seconds.

## Visitors

| Method and path | Body | Notes |
|---|---|---|
| `GET /healthz` | | Process is up. No database query. |
| `GET /readyz` | | 503 if the database is unreachable. |
| `GET /v1/identity` | | Never creates an identity. |
| `DELETE /v1/identity` | | Forget me. |
| `GET /v1/feeds/config` | | Limits the website needs. |
| `GET /v1/posts?sort=latest\|popular&rating=general\|nsfw&cursor=` | | Popular is one page. |
| `GET /v1/posts/:id` | | Post and replies. |
| `POST /v1/posts` | `{body, rating?, media_ids?, spoiler_ids?}` | 409 for the same text twice in 10 minutes. |
| `DELETE /v1/posts/:id` | | Author only. |
| `POST /v1/posts/:id/comments` | `{body, parent_id?}` | 409 if the thread is full. |
| `DELETE /v1/comments/:id` | | Author only. |
| `PUT`, `DELETE /v1/posts/:id/like`, `/v1/comments/:id/like` | | Safe to repeat. |
| `POST /v1/reports` | `{target_type, target_id, category}` | `child_safety`, `intimate_image`, `illegal`, `adult`, `harassment`, `spam`, `other`. The first three hide the content at once. |
| `GET /v1/standing` | | Your strikes and pause. |
| `POST /v1/appeals` | `{violation_id, text}` | One per strike. |
| `POST /v1/uploads` | raw JPEG, PNG or WebP | Only when uploads are on. |

Publishing while paused returns 403 with code `paused`.

## Admin

All except sign-in need the session cookie, and answer 401 `signed_out` without it.

| Method and path | Body |
|---|---|
| `POST /v1/admin/session` | `{username, password, code}` |
| `DELETE /v1/admin/session` | |
| `GET /v1/admin/reports?limit=` | returns `total` too |
| `POST /v1/admin/decisions` | `{target_type, target_id, action}`: `remove`, `strike` or `dismiss` |
| `GET /v1/admin/media` | held images |
| `GET /v1/admin/posts/:id/images` | a post's images, only when uploads are on |
| `POST /v1/admin/media/:id` | `{action}`: `approve`, `reject` or `strike` |
| `GET /v1/admin/violations` | strikes and appeals |
| `POST /v1/admin/violations/:id` | `{accept}`: `true` lifts the strike |
| `GET /v1/admin/audit?limit=` | history with outcomes |
| `GET /v1/admin/overview` | totals |
| `GET /v1/admin/content?q=` | newest content, or search by id or link |
| `GET`, `POST /v1/admin/pauses` | `{target_type, target_id, hours}` |
| `POST /v1/admin/pauses/:id/lift` | |
| `GET /v1/admin/kept?view=preserved\|dismissed&limit=` | held or dismissed content |
| `PUT /v1/admin/announcement` | `{message}`; empty removes it. Public read: `GET /v1/announcement` |
