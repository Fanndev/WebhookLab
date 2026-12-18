import os
from pathlib import Path

import dj_database_url

from .environment import validate_production_environment

BASE_DIR = Path(__file__).resolve().parent.parent
DEBUG = os.getenv("DEBUG", "1") == "1"
SECRET_KEY = os.getenv("DJANGO_SECRET_KEY", "local-development-only-change-before-deploying")
DATABASE_URL = os.getenv("DATABASE_URL", "")
REDIS_URL = os.getenv("REDIS_URL", "redis://127.0.0.1:6379/0" if DEBUG else "")
BACKEND_PROXY_SECRET = os.getenv("BACKEND_PROXY_SECRET", "")
validate_production_environment(
    debug=DEBUG,
    secret_key=SECRET_KEY,
    database_url=DATABASE_URL,
    redis_url=REDIS_URL,
    proxy_secret=BACKEND_PROXY_SECRET,
)
ALLOWED_HOSTS = [
    host.strip()
    for host in os.getenv("ALLOWED_HOSTS", "127.0.0.1,localhost,api,testserver").split(",")
    if host.strip()
]
if os.getenv("RAILWAY_PUBLIC_DOMAIN"):
    ALLOWED_HOSTS.append(os.environ["RAILWAY_PUBLIC_DOMAIN"])
if os.getenv("RAILWAY_ENVIRONMENT_ID"):
    ALLOWED_HOSTS.append("healthcheck.railway.app")
INSTALLED_APPS = [
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "rest_framework",
    "rest_framework.authtoken",
    "lab",
]
MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "lab.middleware.BackendProxyMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]
ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"
DATABASES = {
    "default": dj_database_url.config(
        default=f"sqlite:///{BASE_DIR / 'db.sqlite3'}",
        conn_max_age=60,
    )
}
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
USE_TZ = True
TIME_ZONE = "UTC"
REST_FRAMEWORK = {
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "DEFAULT_AUTHENTICATION_CLASSES": ["lab.authentication.SandboxTokenAuthentication"],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "DEFAULT_THROTTLE_CLASSES": [
        "rest_framework.throttling.AnonRateThrottle",
        "rest_framework.throttling.UserRateThrottle",
    ],
    "DEFAULT_THROTTLE_RATES": {"anon": "60/min", "user": "180/min"},
    "EXCEPTION_HANDLER": "lab.errors.exception_handler",
}
CELERY_BROKER_URL = REDIS_URL
CELERY_TASK_IGNORE_RESULT = True
CELERY_TASK_ACKS_LATE = True
CELERY_WORKER_PREFETCH_MULTIPLIER = 1
CELERY_BROKER_CONNECTION_RETRY_ON_STARTUP = True
CELERY_BEAT_SCHEDULE = {
    "dispatch-due-events": {
        "task": "lab.dispatch_due",
        "schedule": 2.0 if not DEBUG else 1.0,
    },
    "purge-expired-sandboxes": {
        "task": "lab.purge_expired_sandboxes",
        "schedule": 3600.0,
    },
}
CELERY_BROKER_TRANSPORT_OPTIONS = {"visibility_timeout": 60}
if not DEBUG:
    CACHES = {
        "default": {
            "BACKEND": "django.core.cache.backends.redis.RedisCache",
            "LOCATION": REDIS_URL,
            "KEY_PREFIX": "webhooklab:cache",
            "OPTIONS": {"socket_connect_timeout": 3, "socket_timeout": 3},
        }
    }
SIMULATOR_BASE_URL = os.getenv(
    "SIMULATOR_BASE_URL", f"http://127.0.0.1:{os.getenv('PORT', '8010')}"
)
DELIVERY_TIMEOUT_SECONDS = 2
DELIVERY_LEASE_SECONDS = 30
MAX_EVENT_BYTES = 16384
MAX_SESSION_EVENTS = 100
DATA_UPLOAD_MAX_MEMORY_SIZE = 32768
SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = "DENY"
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SECURE = not DEBUG
CSRF_COOKIE_SECURE = not DEBUG
SECURE_SSL_REDIRECT = not DEBUG
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
# Loopback receiver requests and platform healthchecks do not terminate TLS.
SECURE_REDIRECT_EXEMPT = [r"^api/health/$", r"^api/receiver/[a-f0-9-]+/$"]
SECURE_HSTS_SECONDS = 3600 if not DEBUG else 0
SECURE_HSTS_INCLUDE_SUBDOMAINS = not DEBUG
SECURE_HSTS_PRELOAD = False
