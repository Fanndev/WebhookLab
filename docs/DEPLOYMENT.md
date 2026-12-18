# Free interview demo: Vercel + Railway

This deployment targets **zero paid subscriptions**. Do not enable Hobby, Pro, a payment card, or paid add-ons to follow this guide. Platform limits are subject to change; confirm the Free/Trial label and credit balance in the dashboard before creating services.

As checked on 2026-12-18, Railway Free includes $5 of monthly usage, one project, up to three services (512 MB per service), and one 0.5 GB persistent volume. A new account's trial has a one-time $5 grant. Credit exhaustion can stop the demo. A worker polling Redis/PostgreSQL keeps the services awake; this setup does not promise a full month of uninterrupted availability. See [Railway Free](https://docs.railway.com/pricing/free-plan).

## Layout and trade-off

| Hosting | Component |
|---|---|
| Vercel Hobby | Next.js dashboard + server-side BFF |
| Railway Free/Trial service 1 | PostgreSQL, with the single persistent volume |
| Railway Free/Trial service 2 | Redis, ephemeral; no additional volume |
| Railway Free/Trial service 3 | Django API + one Celery worker + embedded beat |

`backend/run_cloud.py` supervises the API and worker. It runs migrations and sandbox cleanup before starting, binds Gunicorn to Railway's `PORT`, and points the managed receiver at loopback. If a child stops, the sibling is shut down and the container exits for a platform restart. Keep **exactly one replica** of this combined service. The database outbox recovers due events if Redis loses its contents.

The local Docker Compose stack still supports independent API, worker, and beat services. Combining processes is an explicit free-demo compromise; split them again when resource isolation or independent scaling becomes necessary.

## 1. Railway account and data services

1. Sign in to Railway and confirm this workspace can use Free/Trial without billing. If the account already has a paid plan or a nonempty Free project, stop and choose an existing free-compatible setup with the owner; do not change their other projects or billing plan.
2. Create one project named `WebhookLab`.
3. Add PostgreSQL. Assign the 0.5 GB volume to PostgreSQL only. Do not enable volume auto-grow or a paid plan.
4. Add Redis without a persistent volume. Keep it reachable on the project's private network.
5. Add the GitHub repository `Fanndev/WebhookLab` as the third service, named `webhooklab-api`.

## 2. API service

Set these service settings before deploying:

| Setting | Value |
|---|---|
| Branch | `main` |
| Root directory | `/backend` |
| Builder | Dockerfile (`backend/Dockerfile` after root selection) |
| Start command | `python run_cloud.py` |
| Healthcheck path | `/api/health/` |
| Healthcheck timeout | `180` seconds |
| Replicas | `1` |
| Restart policy | On failure |

No separate scheduler service or platform cron job is required. The embedded beat handles dispatch and hourly sandbox cleanup. The root directory belongs to service settings, not a legacy `railway.toml`; Railway's legacy config format is approaching retirement.

Set the API variables:

```dotenv
DEBUG=0
DJANGO_SECRET_KEY=<random secret, at least 50 characters>
BACKEND_PROXY_SECRET=<different random secret, at least 32 characters>
DATABASE_URL=${{Postgres.DATABASE_URL}}
REDIS_URL=${{Redis.REDIS_URL}}
ALLOWED_HOSTS=127.0.0.1,localhost,healthcheck.railway.app
```

Choose the actual database service names from Railway's variable-reference picker. The API reads `RAILWAY_PUBLIC_DOMAIN` automatically after a public domain is generated. Use private database/broker URLs and do not publish them in README, screenshots, or client environment variables. `SIMULATOR_BASE_URL` should remain unset: the cloud runner uses `http://127.0.0.1:$PORT`.

Generate a public `*.up.railway.app` domain for the API. Wait for a successful healthcheck. The public health endpoint checks PostgreSQL and Redis. Application API routes require both the private BFF key and the user's sandbox token; receiver routes independently verify HMAC signatures.

## 3. Vercel frontend

Import `Fanndev/WebhookLab` into a **new** Vercel project. Keep the existing portfolio project separate.

| Setting | Value |
|---|---|
| Framework | Next.js |
| Root directory | `frontend` |
| Node.js | `24.x` |
| Install | `npm ci` |
| Build | `npm run build` |
| Output | Framework default |

Set production environment variables:

```dotenv
BACKEND_URL=https://<actual-api-domain>.up.railway.app
APP_ORIGIN=https://<actual-frontend-domain>.vercel.app
BACKEND_PROXY_SECRET=<exactly the same value as the API>
COOKIE_SECURE=1
```

`APP_ORIGIN` contains scheme + hostname only, without a trailing slash. Use the actual domain assigned to the project. Do not use `NEXT_PUBLIC_` for any of these variables. Cookie security is automatically enabled when running on Vercel. Production rejects missing backend configuration and an HTTP backend URL.

Deploy after configuring the variables. Vercel preview deployments need a matching preview origin and should not be presented as the interview production link.

## 4. Verify the public demo

1. Open the Vercel production URL in a fresh browser session.
2. Open a sandbox and run **Run failure demo**.
3. Confirm `503 → 503 → 200`, verified signatures, and one receiver effect.
4. Replay the event. Confirm `duplicate: true` and the effect count stays one.
5. Test a permanent 400 response, invalid JSON feedback, and the mobile layout.
6. Check Railway logs, memory usage, credit balance, and that only three services exist.

Automated verification:

```sh
python scripts/smoke_test.py https://<actual-frontend-domain>.vercel.app
```

## Before an interview

Open the link a few minutes early, check credits and service status, and run a fresh failure/recovery trace. Free services may need to wake up, and provider limits can pause them. Keep the local Docker demo available as a backup. Stop unused demo services through Railway's dashboard if you want to preserve credits; do not delete the PostgreSQL volume.

## Secrets and operations

Signing keys are derived per endpoint from `DJANGO_SECRET_KEY` with a domain-separated HMAC; they are no longer stored as plaintext fields. Rotating the master key rotates every managed receiver key. The BFF proxy key is separate and can be rotated on Vercel and Railway together.

Expired demo sessions are removed hourly by Celery beat, limiting persistent data growth. Monitor the 0.5 GB database volume and available credits; neither the session quotas nor cleanup is a billing guarantee.
