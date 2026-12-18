"""Pure policy: no Django, HTTP client, clock, or queue dependencies."""

from dataclasses import dataclass
from enum import StrEnum


class DeliveryStatus(StrEnum):
    PENDING = "pending"
    PROCESSING = "processing"
    RETRYING = "retrying"
    DELIVERED = "delivered"
    FAILED = "failed"


@dataclass(frozen=True)
class DeliveryDecision:
    status: DeliveryStatus
    retry_after: int | None = None


def decide_delivery(
    status_code: int | None, attempt: int, max_attempts: int = 5
) -> DeliveryDecision:
    if status_code is not None and 200 <= status_code < 300:
        return DeliveryDecision(DeliveryStatus.DELIVERED)
    retryable = status_code is None or status_code in (408, 425, 429) or status_code >= 500
    if not retryable or attempt >= max_attempts:
        return DeliveryDecision(DeliveryStatus.FAILED)
    # Short, bounded intervals make the entire retry lifecycle visible in an interview.
    return DeliveryDecision(DeliveryStatus.RETRYING, min(2**attempt, 16))
