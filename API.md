# API

Base path `/api`. Every response has an `x-request-id` header.

| Method and path | Success | Failure | Notes |
|---|---|---|---|
| `GET /healthz` | 200 `{"status":"ok"}` | — | Process is up. No database query. Use for hosting health checks. |
| `GET /readyz` | 200 `{"status":"ready"}` | 503 `unavailable` | Queries the database. |

Errors: `{"error":{"code":"not_found","message":"..."}}`. Codes: `not_found` (also for a wrong method), `bad_request`, `too_large`, `unavailable`, `internal`. A client that sends its request too slowly is cut off without this shape.
