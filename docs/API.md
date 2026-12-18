# API contract

The dashboard calls Next.js at `/api/*` without trailing slashes. The BFF calls Django at `/api/*/` with trailing slashes and adds `Authorization: Token <token>`. Browser JavaScript never receives that token.

The direct Django endpoints use token authentication except health, session creation, and the HMAC-authenticated receiver.

In production, application routes (including session creation) additionally require `X-WebhookLab-Proxy-Key`, supplied only by the Next.js BFF. Healthchecks and HMAC-authenticated receiver routes are exempt. Browser requests use the BFF; the proxy key is never exposed through a `NEXT_PUBLIC_` variable.

| Method | Dashboard endpoint | Purpose |
|---|---|---|
| POST | `/api/session` | Create a 24-hour personal sandbox; sets an HttpOnly cookie |
| GET | `/api/workspace` | Owner-scoped projects, events, attempts, receipts, and counts |
| POST | `/api/projects` | Create project with its managed receiver |
| PATCH | `/api/endpoints/{id}` | Change receiver mode |
| POST | `/api/events` | Persist event; 202 new, 200 idempotent repeat, 409 conflicting key |
| GET | `/api/events/{id}` | Inspect event and attempt history |
| POST | `/api/events/{id}/replay` | Replay terminal event; 202 accepted or 409 active delivery |

Direct backend-only endpoints: `GET /api/health/` and `POST /api/receiver/{id}/`.

## Create an event

```json
{
  "project_id": "<project UUID from workspace>",
  "event_type": "order.paid",
  "payload": { "order_id": "ORD-1043", "amount": 150000, "currency": "IDR" },
  "idempotency_key": "request-1043"
}
```

Payload must be a JSON object, at most 16 KB. Type is 2–80 lowercase letters/numbers with `.`, `_`, or `-`, starting with a letter. Project names are 2–60 characters. API request size is limited at the BFF and backend.

Repeating the same key, endpoint, type, and payload returns the original event without a new delivery. Reusing that key with different content returns 409. Use a new key for a new event; use replay to resend an existing event intentionally.

Receiver modes: `success`, `flaky`, `failure`, `timeout`, `reject`. The flaky mode fails the first two attempts of each cycle, except that an already processed event returns a duplicate acknowledgement immediately.

## Outbound envelope

```json
{
  "id": "<stable event UUID>",
  "type": "order.paid",
  "data": { "order_id": "ORD-1043", "amount": 150000, "currency": "IDR" }
}
```

Headers: `X-WebhookLab-ID`, `X-WebhookLab-Timestamp`, `X-WebhookLab-Signature`, `X-WebhookLab-Attempt`.

Signature: `HMAC-SHA256(secret, event_id + '.' + timestamp + '.' + raw_body)`, hex encoded. The receiver checks it with constant-time comparison and rejects timestamp differences over 300 seconds. No secret is returned by workspace APIs.

## Errors and retry policy

Errors use `{ "error": ... }`; field errors may be nested objects/arrays. Authentication failures are 401; foreign-owned IDs return 404; validation failures are 400; idempotency or active replay conflicts are 409; throttle exhaustion is 429. The BFF returns 503 when Django is unavailable.

Outbound `2xx` marks delivered. Network failures/timeouts, `408`, `425`, `429`, and `5xx` can retry; other statuses terminate. Delays are 2/4/8/16 seconds, at most five attempts per cycle. The current MVP does not parse `Retry-After`. HTTP redirects are not followed.
