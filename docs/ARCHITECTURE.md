# Architecture decisions

## Boundaries

Browser → Next.js BFF → Django API → PostgreSQL outbox → periodic dispatcher → Redis → Celery worker → managed receiver.

Next.js stores the Django token in an HttpOnly, SameSite cookie and enforces the configured origin on mutations. Django authenticates the token and scopes every project/event API query to its owner. The receiver is authenticated independently by an HMAC over event ID, timestamp, and raw bytes.

## Patterns used for a reason

| Pattern | Actual location | Why it exists |
|---|---|---|
| Service layer | `lab/services.py` | Transactions and business actions stay independent of HTTP serialization |
| Query selectors | `lab/selectors.py` | Reuse explicit owner-scoped read queries |
| Functional core | `lab/domain.py` | Test retry decisions without infrastructure |
| Adapter + dependency injection | `lab/transport.py` | Swap the real HTTP transport for deterministic test doubles |
| Database outbox | `Event` + dispatcher | An accepted event survives broker unavailability |
| Lease + row lock | `claim_delivery` | Concurrent queue jobs do not make simultaneous sends; interrupted work can recover |
| Idempotent consumer | `Receipt` unique event relation | Demonstrate one committed receiver effect despite duplicate deliveries |
| Backend for frontend | Next.js API route | Keep the bearer token out of browser JavaScript and avoid cross-origin browser API calls |

Django's ORM already provides a persistence abstraction. A generic repository layer and a separate class for every use case would add indirection without a demonstrated need in this MVP.

## Delivery semantics

The dispatcher can enqueue the same ID multiple times before a worker claims it. The claim transaction locks the event and checks whether another worker owns an unexpired lease. Network I/O happens outside that transaction. The completion transaction refuses stale results from an older attempt.

If the receiver accepts an event but its response is lost, the worker may send it again. A unique receipt on the receiver demonstrates idempotency. This does not promise globally exactly-once delivery or arbitrary external business effects.

The outbox is the event table itself: event acceptance and pending state are committed atomically. A periodic scan republishes pending/due events. It is a deliberately small outbox implementation, with no exactly-once queue publishing guarantee. Redis persistence is not required to retain accepted events because the database remains the source of truth.

`pending → processing → delivered`, `processing → retrying → processing`, or `processing → failed`. A manual replay moves a terminal event back to pending with the same ID, a fresh retry budget, and preserved attempt history. `next_attempt_at` is actionable only for pending/retrying states.

## Explicit MVP trade-offs

- One managed receiver per project, not arbitrary external destinations. An external-URL feature needs SSRF-aware destination verification, connect-time address checks, and redirect policy.
- Backoff is deterministic and short for demonstrations. Larger deployments need jitter, per-destination budgets, scheduling fairness, and provider-aware `Retry-After` handling.
- A periodic scan is simple but may enqueue duplicate IDs. At higher volume, add a claimable dispatch queue/outbox state to reduce duplicate queue work and measure queue lag.
- Dashboard polls every 1.5 seconds while visible. SSE can reduce repetitive polling later.
- Receipt insertion represents the sample business effect. For a real consumer, perform its business update and deduplication in the same transaction.
- Signing secrets are not returned by the API, but this local MVP stores them as database fields. Encrypt them with managed keys before a public deployment.
- Temporary demo sessions expire in 24 hours. The purge command removes expired generated users and cascades their data; schedule it on a host when publicly deployed.
- DRF throttling uses the local process cache in this MVP. Use a shared cache and ingress limits before public hosting.

## Future work driven by evidence

Start with queue lag and attempt latency measurements, then choose an improvement. Candidate changes: dispatch batching, retry jitter, SSE, OpenAPI generation, encrypted secrets, full account authentication, and a bounded public URL mode. Treat those as future work; they are not implemented features.
