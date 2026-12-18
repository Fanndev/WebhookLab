"""A server-to-server key prevents direct access around the Next.js BFF."""

import secrets

from django.conf import settings
from django.http import JsonResponse


class BackendProxyMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        internal_receiver = request.path.startswith("/api/receiver/")
        protected_api = request.path.startswith("/api/") and request.path != "/api/health/"
        if protected_api and not internal_receiver and settings.BACKEND_PROXY_SECRET:
            provided = request.headers.get("X-WebhookLab-Proxy-Key", "")
            if not secrets.compare_digest(provided, settings.BACKEND_PROXY_SECRET):
                return JsonResponse(
                    {"error": "Frontend proxy authentication required."}, status=403
                )
        return self.get_response(request)
