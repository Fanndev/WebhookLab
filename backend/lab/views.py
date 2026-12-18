import time
import uuid

from django.contrib.auth.models import User
from django.db import DatabaseError, transaction
from django.shortcuts import get_object_or_404
from redis.exceptions import RedisError
from rest_framework.authtoken.models import Token
from rest_framework.decorators import (
    api_view,
    authentication_classes,
    permission_classes,
    throttle_classes,
)
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from .models import Endpoint, Event, Receipt
from .selectors import events_for, projects_for
from .serializers import (
    CreateEventSerializer,
    EndpointInputSerializer,
    EndpointSerializer,
    EventSerializer,
    ProjectInputSerializer,
    ProjectSerializer,
)
from .services import create_event, create_project, replay_event
from .signatures import verify_signature


@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([])
def health(request):
    from django.core.cache import cache
    from django.db import connection

    try:
        connection.ensure_connection()
        cache.set("healthcheck", "ok", timeout=10)
        if cache.get("healthcheck") != "ok":
            raise RuntimeError("Cache unavailable")
    except (DatabaseError, RedisError, RuntimeError):
        return Response({"status": "unavailable"}, status=503)
    return Response({"status": "ok", "service": "WebhookLab API", "database": connection.vendor})


@api_view(["POST"])
@permission_classes([AllowAny])
def demo_session(request):
    with transaction.atomic():
        user = User.objects.create_user(username=f"demo_{uuid.uuid4().hex}")
        token = Token.objects.create(user=user)
        project = create_project(owner=user, name="Acme Store")
        create_event(
            endpoint=project.endpoint,
            event_type="order.paid",
            payload={"order_id": "ORD-1042", "amount": 150000, "currency": "IDR"},
            idempotency_key=uuid.uuid4().hex,
        )
    return Response({"token": token.key}, status=201)


@api_view(["GET"])
def workspace(request):
    queryset = events_for(request.user)
    counts = {
        status: queryset.filter(status=status).count()
        for status in ["pending", "processing", "retrying", "delivered", "failed"]
    }
    return Response(
        {
            "projects": ProjectSerializer(projects_for(request.user), many=True).data,
            "events": EventSerializer(queryset[:100], many=True).data,
            "counts": counts,
            "session": {
                "name": "Personal sandbox",
                "event_limit": 100,
                "project_limit": 5,
            },
        }
    )


@api_view(["POST"])
def projects(request):
    serializer = ProjectInputSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    project = create_project(owner=request.user, **serializer.validated_data)
    return Response(ProjectSerializer(project).data, status=201)


@api_view(["PATCH"])
def update_endpoint(request, endpoint_id):
    endpoint = get_object_or_404(Endpoint, pk=endpoint_id, project__owner=request.user)
    serializer = EndpointInputSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    endpoint.mode = serializer.validated_data["mode"]
    endpoint.save(update_fields=["mode"])
    return Response(EndpointSerializer(endpoint).data)


@api_view(["POST"])
def events(request):
    serializer = CreateEventSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    data = serializer.validated_data
    project = get_object_or_404(projects_for(request.user), pk=data.pop("project_id"))
    event, created = create_event(endpoint=project.endpoint, **data)
    return Response(
        {"event": EventSerializer(event).data, "deduplicated": not created},
        status=202 if created else 200,
    )


@api_view(["GET"])
def event_detail(request, event_id):
    return Response(EventSerializer(get_object_or_404(events_for(request.user), pk=event_id)).data)


@api_view(["POST"])
def replay(request, event_id):
    event = get_object_or_404(events_for(request.user), pk=event_id)
    return Response(EventSerializer(replay_event(event.id)).data, status=202)


@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([])
def receiver(request, endpoint_id):
    endpoint = get_object_or_404(Endpoint, pk=endpoint_id)
    body = request.body
    event_id = request.headers.get("X-WebhookLab-ID", "")
    valid = verify_signature(
        endpoint.secret,
        event_id,
        request.headers.get("X-WebhookLab-Timestamp", ""),
        body,
        request.headers.get("X-WebhookLab-Signature", ""),
    )
    if not valid:
        return Response({"error": "Invalid or expired signature."}, status=401)
    event = get_object_or_404(Event, id=event_id, endpoint=endpoint)
    headers = {"X-Signature-Verified": "true"}
    if Receipt.objects.filter(event=event).exists():
        return Response({"received": True, "duplicate": True, "effect_count": 1}, headers=headers)
    if endpoint.mode == Endpoint.Mode.TIMEOUT:
        time.sleep(3)
        return Response(
            {"error": "Simulated slow receiver; no effect committed."},
            status=504,
            headers=headers,
        )
    if endpoint.mode == Endpoint.Mode.REJECT:
        return Response({"error": "Simulated validation failure."}, status=400, headers=headers)
    if endpoint.mode == Endpoint.Mode.FAILURE or (
        endpoint.mode == Endpoint.Mode.FLAKY and event.cycle_attempts <= 2
    ):
        return Response({"error": "Simulated temporary outage."}, status=503, headers=headers)
    # Unique event constraint makes concurrent duplicate receipts safe.
    receipt, created = Receipt.objects.get_or_create(event=event)
    return Response(
        {"received": True, "duplicate": not created, "effect_count": 1}, headers=headers
    )
