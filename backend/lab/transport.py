"""HTTP adapter. Tests inject a deterministic substitute at this boundary."""

import time
from dataclasses import dataclass

import httpx
from django.conf import settings


@dataclass(frozen=True)
class TransportResult:
    status_code: int | None
    duration_ms: int
    body: str = ""
    error: str = ""
    signature_valid: bool = False


class HttpWebhookTransport:
    def send(self, *, url: str, body: bytes, headers: dict) -> TransportResult:
        started = time.perf_counter()
        try:
            with httpx.Client(
                timeout=settings.DELIVERY_TIMEOUT_SECONDS, follow_redirects=False, trust_env=False
            ) as client:
                response = client.post(url, content=body, headers=headers)
            return TransportResult(
                response.status_code,
                int((time.perf_counter() - started) * 1000),
                response.text[:1000],
                signature_valid=response.headers.get("X-Signature-Verified") == "true",
            )
        except httpx.TimeoutException:
            return TransportResult(
                None,
                int((time.perf_counter() - started) * 1000),
                error="Receiver did not respond within 2 seconds.",
            )
        except httpx.RequestError:
            return TransportResult(
                None,
                int((time.perf_counter() - started) * 1000),
                error="Could not connect to the receiver.",
            )
