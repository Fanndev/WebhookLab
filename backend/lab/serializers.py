import json

from django.conf import settings
from rest_framework import serializers

from .models import DeliveryAttempt, Endpoint, Event, Project


class EndpointSerializer(serializers.ModelSerializer):
    path = serializers.SerializerMethodField()

    class Meta:
        model = Endpoint
        fields = ["id", "mode", "path"]

    def get_path(self, obj):
        return f"/api/receiver/{obj.id}/"


class ProjectSerializer(serializers.ModelSerializer):
    endpoint = EndpointSerializer(read_only=True)

    class Meta:
        model = Project
        fields = ["id", "name", "endpoint", "created_at"]


class AttemptSerializer(serializers.ModelSerializer):
    class Meta:
        model = DeliveryAttempt
        fields = [
            "id",
            "number",
            "status_code",
            "duration_ms",
            "response_body",
            "error",
            "signature_valid",
            "started_at",
            "completed_at",
        ]


class EventSerializer(serializers.ModelSerializer):
    attempts = AttemptSerializer(many=True, read_only=True)
    project_name = serializers.CharField(source="endpoint.project.name", read_only=True)
    project_id = serializers.UUIDField(source="endpoint.project_id", read_only=True)
    receipt = serializers.SerializerMethodField()

    class Meta:
        model = Event
        fields = [
            "id",
            "project_id",
            "project_name",
            "event_type",
            "payload",
            "status",
            "attempt_count",
            "cycle_attempts",
            "replay_count",
            "next_attempt_at",
            "created_at",
            "updated_at",
            "attempts",
            "receipt",
        ]

    def get_receipt(self, obj):
        receipt = getattr(obj, "receipt", None)
        return {"processed_at": receipt.processed_at, "effect_count": 1} if receipt else None


class CreateEventSerializer(serializers.Serializer):
    project_id = serializers.UUIDField()
    event_type = serializers.RegexField(r"^[a-z][a-z0-9_.-]{1,79}$")
    payload = serializers.JSONField()
    idempotency_key = serializers.CharField(max_length=100)

    def validate_payload(self, value):
        if not isinstance(value, dict):
            raise serializers.ValidationError("Payload must be a JSON object.")
        if len(json.dumps(value).encode()) > settings.MAX_EVENT_BYTES:
            raise serializers.ValidationError("Payload must be smaller than 16 KB.")
        return value


class ProjectInputSerializer(serializers.Serializer):
    name = serializers.CharField(min_length=2, max_length=60)


class EndpointInputSerializer(serializers.Serializer):
    mode = serializers.ChoiceField(choices=Endpoint.Mode.choices)
