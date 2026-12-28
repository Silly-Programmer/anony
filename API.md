# API

Base path `/api`. Every response has an `x-request-id` header.

- **Writes** (`POST`, `PUT`, `DELETE`) need an `Origin` equal to the site's address and the header `x-anon-request: 1`.
- In production every request except `/healthz` must come through the Cloudflare proxy.
- 18+ content needs the header `x-nsfw-ok: 1`.
- Errors look like `{"error":{"code":"not_found","message":"..."}}`. A 429 has `retry-after` in seconds.
- Admin routes other than sign-in need the session cookie and answer **401 `signed_out`** without it.

## Visitors

| Method and path | Body | Notes |
|---|---|---|
| `GET /healthz` | | Process is up. No database query. |
| `GET /readyz` | | 503 if the database is unreachable. |
| `GET /v1/identity` | | Never creates an identity. |
| `DELETE /v1/identity` | | Forget me. |
| `GET /v1/feeds/config` | | Limits the website needs: `nsfw_enabled`, `max_text_length`, `popular_window_hours`, `images`. |
| `GET /v1/announcement` | | The current site-wide notice, or an empty message. |
| `GET /v1/posts?sort=latest\|popular&rating=general\|nsfw&cursor=` | | Popular is one page, bounded by `popular_window_hours`. |
| `GET /v1/posts/:id` | | Post and replies. Authors can open their own post in any state. |
| `POST /v1/posts` | `{body, rating?, media_ids?, spoiler_ids?}` | 409 for the same text twice in 10 minutes. |
| `DELETE /v1/posts/:id` | | Author only. |
| `POST /v1/posts/:id/comments` | `{body, parent_id?}` | 409 if the thread is full. Replies nest up to `comments.max_depth` (default 50). |
| `DELETE /v1/comments/:id` | | Author only. |
| `PUT`, `DELETE /v1/posts/:id/like`, `/v1/comments/:id/like` | | Safe to repeat. Returns the new total. |
| `GET /v1/reactions/stream` | | Server-Sent Events: `{target, id, count}` when a like total changes. |
| `POST /v1/reports` | `{target_type, target_id, category}` | `child_safety`, `intimate_image`, `illegal`, `adult`, `harassment`, `spam`, `other`. The first three count as urgent. |
| `GET /v1/standing` | | Your strikes and pause. |
| `POST /v1/appeals` | `{violation_id, text}` | One per strike. |
| `POST /v1/uploads` | raw JPEG, PNG or WebP | Only when uploads are on. |

**Urgent reports** hide the post or reply once `reports.hide_after` (default **3**) distinct visitors have reported it. A single report never hides content. Duplicate reports from the same visitor are ignored. A target an admin has already dismissed is not hidden again by further reports.

Publishing while paused (by a strike or a manual pause) returns 403 with code `paused`.

## Admin

All routes below need the session cookie and answer **401 `signed_out`** without it.

| Method and path | Body | Notes |
|---|---|---|
| `POST /v1/admin/session` | `{username, password, code}` | Password + TOTP. 401 `bad_login` on failure. |
| `DELETE /v1/admin/session` | | Sign out. |
| `GET /v1/admin/overview` | | Open reports, open appeals, held images, posts in 24 h, active pauses. |
| `GET /v1/admin/reports?limit=` | | Open reports with `content` context and a `total`. |
| `POST /v1/admin/decisions` | `{target_type, target_id, action}` | `remove`, `strike` or `dismiss`. |
| `GET /v1/admin/media` | | Held images waiting for review. |
| `GET /v1/admin/posts/:id/images` | | Every stored image of a post. |
| `POST /v1/admin/media/:id` | `{action}` | `approve`, `reject` or `strike`. |
| `GET /v1/admin/violations` | | Strikes and appeals. |
| `POST /v1/admin/violations/:id` | `{accept}` | `true` lifts the strike. |
| `GET /v1/admin/audit?limit=` | | History with outcomes (`status`). |
| `GET /v1/admin/content?q=` | | Newest posts and replies, or search by id / link. |
| `GET /v1/admin/kept?view=preserved\|dismissed&limit=` | | Held content, or content reported and kept. |
| `GET`, `POST /v1/admin/pauses` | `{target_type, target_id, hours}` | Pause an author without a strike. |
| `POST /v1/admin/pauses/:id/lift` | | Lift a manual pause. |
| `PUT /v1/admin/announcement` | `{message}` | Publish a site notice; empty removes it. |
| `DELETE /v1/admin/content/:type/:id` | | Erase content permanently. |

Admin changes are written to `audit_log` before they run, and the outcome is filled in on response.
