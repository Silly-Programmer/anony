# API

Base path `/api`. Every response has an `x-request-id` header.

| Method and path | Success | Failure | Notes |
|---|---|---|---|
| `GET /healthz` | 200 `{"status":"ok"}` | — | Process is up. No database query. Use for hosting health checks. |
| `GET /readyz` | 200 `{"status":"ready"}` | 503 `unavailable` | Queries the database. |

| `GET /v1/identity` | 200 `{"identified":false,"expires_at":null}` | 429 | Never creates an identity. Renews one in use. |
| `POST /v1/identity` | 200 `{"identified":true,"expires_at":"..."}` | 403, 429 | Creates one if the caller has none. |
| `DELETE /v1/identity` | 200, not identified | 403, 429 | Revokes the token and removes the cookie. |

| `GET /v1/posts?sort=latest\|popular&cursor=` | 200 posts, `next_cursor` | 400 | Popular is one page. |
| `GET /v1/posts/:id` | 200 post and replies | 404 | |
| `POST /v1/posts` `{body}` | 201 | 400, 409, 429 | 409: same text twice in 10 minutes. |
| `DELETE /v1/posts/:id` | 200 | 404 | Author only. |
| `POST /v1/posts/:id/comments` `{body, parent_id?}` | 201 | 400, 404, 409, 429 | 409: thread full. |
| `DELETE /v1/comments/:id` | 200 | 404 | Author only. |
| `PUT`, `DELETE /v1/posts/:id/like` and `/v1/comments/:id/like` | 200 | 404, 429 | Safe to repeat. |
| `POST /v1/reports` `{target_type, target_id, category}` | 201 | 400, 404, 429 | |
| `GET /v1/admin/reports` | 200 | 404 | Bearer `ADMIN_TOKEN`; urgent first. |
| `POST /v1/admin/decisions` `{target_type, target_id, action}` | 200 | 404 | `remove` or `dismiss`. |

Paths are relative to the base path. The visitor id is never returned.

**Writes** (`POST`, `PUT`, `DELETE`) need an `Origin` equal to `security.public_origin` and the header `x-anon-request: 1`. In production every request except `/api/healthz` must come through the proxy. A 429 carries `retry-after` in seconds.

Errors: `{"error":{"code":"not_found","message":"..."}}`. Codes: `not_found` (also for a wrong method), `bad_request`, `forbidden`, `rate_limited`, `too_large`, `unavailable`, `internal`. A client that sends its request too slowly is cut off without this shape.
