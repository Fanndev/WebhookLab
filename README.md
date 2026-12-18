# WebhookLab

A fullstack webhook delivery lab: send an event, simulate a failure, inspect retries, and prove that replay does not duplicate the receiver's business effect.

Built by fanndev as an original portfolio and interview project. This MVP uses sample data and a managed simulator; it contains no employer source code or private business workflows.

## Run with Docker

For the public interview demo setup, see [Vercel + Railway Free deployment](docs/DEPLOYMENT.md). It combines API/worker/beat in one single-replica container to fit three Railway services. Availability is limited by free hosting credits.

Prerequisites: Docker Desktop running with Linux containers. From this directory:

```sh
docker compose up --build -d
```

Open **http://localhost:3000** and click **Open your sandbox**. The first event is generated for your own browser session. Click **Run failure demo** to watch a fresh `503 → 503 → 200` trace, then **Replay event** and inspect **Receiver**.

The first build downloads images and dependencies. Subsequent starts reuse the build cache. Each browser sandbox expires after 24 hours and is limited to five projects / 100 events.

Ports: dashboard `3000`, Django API `8010`, PostgreSQL `55432`, Redis `56379`, bound to loopback. The nonstandard database/API ports avoid common development services.

```sh
docker compose ps
docker compose logs -f worker beat
docker compose stop
```

`stop` preserves the database. `docker compose start` resumes existing containers. Do not delete the named volume unless you intend to discard all sandbox data.

## Frontend development

Use Node.js 24.x. Run the backend containers, then start Next.js locally:

```sh
docker compose up -d api worker beat
cd frontend
npm ci
npm run dev
```

Open **http://127.0.0.1:3000**. The BFF defaults to `http://127.0.0.1:8010`. If the Docker web container is already using port 3000, stop only that container (`docker compose stop web`) before starting Next.js. `frontend/.env.example` shows local overrides. Docker's `.env.example` uses `http://localhost:3000`; keep your browser URL consistent with `APP_ORIGIN`.

## What works in this MVP

- Personal sandbox with a server-issued token stored in an HttpOnly cookie through a Next.js BFF.
- Project-scoped event creation, filtering, payload inspection, and manual replay.
- Real HTTP delivery with HMAC-SHA256 signature and five-minute timestamp tolerance.
- PostgreSQL outbox, Redis broker, Celery worker, and periodic dispatcher.
- Receiver modes: succeed, fail twice then recover, fail always, timeout, reject with 400.
- Per-attempt status, duration, response, error, signature verification, and preserved history.
- API idempotency key and receiver receipt uniqueness.
- Worker lease recovery and row locking to prevent simultaneous claims.
- Responsive dashboard, keyboard-accessible dialogs/tabs, reduced-motion styles.

## Architecture

```mermaid
flowchart LR
    Browser --> Next[Next.js dashboard + BFF]
    Next --> API[Django REST API]
    API --> DB[(PostgreSQL outbox)]
    Beat[Celery beat] --> Dispatcher[Dispatch due events]
    DB --> Dispatcher
    Dispatcher --> Redis[(Redis)]
    Redis --> Worker[Celery worker]
    Worker --> Receiver[Signed managed receiver]
    Worker --> DB
    Receiver --> Receipt[(Unique event receipt)]
```

The API responds `202` after persisting an event. This means **accepted**, not delivered. A periodic dispatcher places due event IDs in Redis. The worker atomically claims an event, releases its transaction before the network call, then records the outcome. Duplicated queue jobs are allowed; an active lease prevents a second worker from sending at the same time. Expired leases can be recovered.

Automatic retries use 2, 4, 8, and 16 second delays, with a maximum of five attempts per cycle. These short intervals are intentional for interview demos. Terminal events can be replayed; their ID and previous attempts remain unchanged. Deliveries may occur more than once. The receiver uses a unique receipt to demonstrate idempotent processing; this is not a global exactly-once guarantee.

## Learn from the code

1. [Learning guide / clean code](docs/LEARNING_GUIDE.md) — Indonesian, with exercises.
2. [Architecture and decisions](docs/ARCHITECTURE.md) — boundaries, patterns, trade-offs.
3. [Interview walkthrough](docs/INTERVIEW.md) — a five-minute demo and follow-up questions.
4. [API contract](docs/API.md) — requests, responses, errors, authentication.

```text
backend/lab/
  views.py          # HTTP boundary
  serializers.py    # Input validation and response shape
  selectors.py      # Owner-scoped reads
  services.py       # Transactions and delivery use cases
  domain.py         # Pure retry decisions
  transport.py      # HTTP adapter
  signatures.py     # Signing and verification
  tasks.py          # Queue entry points
  models.py         # Persistent invariants
  tests/            # Policy, API, lifecycle, PostgreSQL concurrency
frontend/src/
  app/api/          # Server-side proxy; browser never reads the API token
  components/       # Feature views and focused presentation components
  hooks/            # Workspace lifecycle and polling
  lib/              # Types and shared HTTP client
```

## Verification

```sh
docker compose exec api python manage.py test lab.tests
docker compose exec api python manage.py makemigrations --check --dry-run
python scripts/smoke_test.py http://localhost:3000
cd frontend
npm run check
npm run build
```

The smoke test uses the real BFF, API, PostgreSQL, Celery, Redis, and HTTP receiver. It verifies recovery, signatures, replay deduplication, and a permanent 400 failure. Row-lock concurrency tests run only with PostgreSQL; SQLite runs skip that one test.

Python formatting: install `backend/requirements-dev.txt`, then `ruff check backend scripts` and `ruff format --check backend scripts`. Frontend formatting: `npm run format:check` from `frontend/`.

## MVP boundaries

Authentication is a temporary personal demo session, not a user registration/password system. Each project has one managed receiver; arbitrary external callback URLs and third-party payment integrations are outside this version. The receiver's business effect is a stored receipt, not a financial transaction. Dashboard updates use polling rather than WebSockets.

Public hosting needs a backend/worker host in addition to the frontend. Production now requires PostgreSQL, Redis, a random master key, and a separate BFF proxy key. It uses shared Redis rate limiting, HTTPS and secure cookies, hourly sandbox cleanup, and derived endpoint signing keys instead of plaintext signing-secret fields. Follow [DEPLOYMENT.md](docs/DEPLOYMENT.md) for exact settings, resource limits, and verification. The supplied Compose configuration remains for local development and interview demonstrations.
