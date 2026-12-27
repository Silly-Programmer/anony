# API

Base path `/api`. Every response has an `x-request-id` header.

| Method and path | Success | Failure | Notes |
|---|---|---|---|
| `GET /healthz` | 200 `{"status":"ok"}` | — | Process is up. No database query. Use for hosting health checks. |
| `GET /readyz` | 200 `{"status":"ready"}` | 503 `unavailable` | Queries the database. |

| `GET /v1/identity` | 200 `{"identified":false,"expires_at":null}` | 429 | Never creates an identity. Renews one in use. |
| `POST /v1/identity` | 200 `{"identified":true,"expires_at":"..."}` | 403, 429 | Creates one if the caller has none. |
| `DELETE /v1/identity` | 200, not identified | 403, 429 | Revokes the token and removes the cookie. |

| `GET /v1/feeds/config` | 200 `{nsfw_enabled, max_text_length, images}` | — | `images` is null while uploads are off. |
| `GET /v1/posts?sort=latest\|popular&rating=general\|nsfw&cursor=` | 200 posts, `next_cursor` | 400, 403, 404 | Popular is one page. |
| `GET /v1/posts/:id` | 200 post and replies | 404 | |
| `POST /v1/posts` `{body, rating?, media_ids?}` | 201 | 400, 409, 429 | 409: same text twice in 10 minutes. |
| `DELETE /v1/posts/:id` | 200 | 404 | Author only. |
| `POST /v1/posts/:id/comments` `{body, parent_id?}` | 201 | 400, 404, 409, 429 | 409: thread full. |
| `DELETE /v1/comments/:id` | 200 | 404 | Author only. |
| `PUT`, `DELETE /v1/posts/:id/like` and `/v1/comments/:id/like` | 200 | 404, 429 | Safe to repeat. |
| `POST /v1/reports` `{target_type, target_id, category}` | 201 | 400, 404, 429 | |
| `POST /v1/uploads` raw image bytes | 201 `{id}` | 400, 413, 429 | `Content-Type` image/jpeg, png or webp. |
| `GET /v1/admin/media` | 200 held images | 404 | Admin session. |
| `POST /v1/admin/media/:id` `{action}` | 200 | 404, 409 | `approve` or `reject`. |
| `GET /v1/admin/reports` | 200 | 404 | Admin session; urgent first. |
| `POST /v1/admin/decisions` `{target_type, target_id, action}` | 200 | 404 | `remove` or `dismiss`. |

Paths are relative to the base path. The visitor id is never returned.

**Writes** (`POST`, `PUT`, `DELETE`) need an `Origin` equal to `security.public_origin` and the header `x-anon-request: 1`. In production every request except `/api/healthz` must come through the proxy. A 429 carries `retry-after` in seconds.

Errors: `{"error":{"code":"not_found","message":"..."}}`. Codes: `not_found` (also for a wrong method), `bad_request`, `forbidden`, `rate_limited`, `too_large`, `unavailable`, `internal`. A client that sends its request too slowly is cut off without this shape.

Sensitive posts are reachable only with the header `x-nsfw-ok: 1` (the visitor's own 18+ statement). Without it the sensitive feed answers 403 `age_gate` and single posts answer 404.

## Phase 6

`ADMIN_TOKEN` is gone. Admin routes use a session cookie and answer 404 without one.

| Route | Purpose |
|---|---|
| `POST /api/v1/admin/session` `{username, password, code}` | Sign in (401 if wrong, 429 after 5 tries in 15 minutes) |
| `DELETE /api/v1/admin/session` | Sign out |
| `POST /api/v1/admin/decisions` | `action` is `remove`, `strike` or `dismiss` |
| `POST /api/v1/admin/media/:id` | `action` is `approve`, `reject` or `strike` |
| `GET /api/v1/admin/violations`, `POST /api/v1/admin/violations/:id` `{accept}` | Strikes and appeals |
| `GET /api/v1/admin/audit` | Last 50 admin actions |
| `GET /api/v1/standing` | Your strikes and pause |
| `POST /api/v1/appeals` `{violation_id, text}` | One appeal per strike |

Publishing while paused returns 403 with code `paused`.
