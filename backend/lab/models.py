import secrets
import uuid

from django.conf import settings
from django.db import models
from django.utils import timezone
from django.utils.crypto import salted_hmac

from .domain import DeliveryStatus


def signing_secret():
    return secrets.token_hex(32)


class Project(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    name = models.CharField(max_length=60)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]


class Endpoint(models.Model):
    class Mode(models.TextChoices):
        SUCCESS = "success", "Always succeeds"
        FLAKY = "flaky", "Fails twice, then succeeds"
        FAILURE = "failure", "Always fails (503)"
        TIMEOUT = "timeout", "Slow response (timeout)"
        REJECT = "reject", "Rejects request (400)"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    project = models.OneToOneField(Project, on_delete=models.CASCADE, related_name="endpoint")
    mode = models.CharField(max_length=16, choices=Mode.choices, default=Mode.FLAKY)

    @property
    def secret(self):
        # Separate endpoint keys without storing recoverable signing secrets in the database.
        # Rotating DJANGO_SECRET_KEY rotates all managed receiver keys.
        return salted_hmac(
            "webhooklab.endpoint.signing.v1", str(self.id), algorithm="sha256"
        ).hexdigest()


class Event(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    endpoint = models.ForeignKey(Endpoint, on_delete=models.CASCADE, related_name="events")
    event_type = models.CharField(max_length=80)
    payload = models.JSONField()
    status = models.CharField(
        max_length=16,
        choices=[(s.value, s.value) for s in DeliveryStatus],
        default=DeliveryStatus.PENDING,
    )
    attempt_count = models.PositiveIntegerField(default=0)
    cycle_attempts = models.PositiveIntegerField(default=0)
    replay_count = models.PositiveIntegerField(default=0)
    idempotency_key = models.CharField(max_length=100)
    next_attempt_at = models.DateTimeField(default=timezone.now)
    lease_until = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["endpoint", "idempotency_key"],
                name="unique_endpoint_idempotency",
            )
        ]
        indexes = [models.Index(fields=["status", "next_attempt_at"])]


class DeliveryAttempt(models.Model):
    event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name="attempts")
    number = models.PositiveIntegerField()
    status_code = models.PositiveIntegerField(null=True)
    duration_ms = models.PositiveIntegerField(default=0)
    response_body = models.CharField(max_length=1000, blank=True)
    error = models.CharField(max_length=200, blank=True)
    signature_valid = models.BooleanField(default=False)
    started_at = models.DateTimeField(auto_now_add=True)
    completed_at = models.DateTimeField(null=True)

    class Meta:
        ordering = ["number"]
        constraints = [
            models.UniqueConstraint(fields=["event", "number"], name="unique_event_attempt")
        ]


class Receipt(models.Model):
    event = models.OneToOneField(Event, on_delete=models.CASCADE, related_name="receipt")
    processed_at = models.DateTimeField(auto_now_add=True)
