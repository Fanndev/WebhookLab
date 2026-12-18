"""Fail closed when the public demo is missing its required infrastructure."""


def validate_production_environment(*, debug, secret_key, database_url, redis_url, proxy_secret):
    if debug:
        return
    if len(secret_key) < 50 or secret_key.startswith("local-development"):
        raise RuntimeError(
            "Production requires a random DJANGO_SECRET_KEY of at least 50 characters."
        )
    if not database_url.startswith(("postgres://", "postgresql://")):
        raise RuntimeError("Production requires a PostgreSQL DATABASE_URL.")
    if not redis_url.startswith(("redis://", "rediss://")):
        raise RuntimeError("Production requires REDIS_URL.")
    if len(proxy_secret) < 32:
        raise RuntimeError("Production requires BACKEND_PROXY_SECRET of at least 32 characters.")
