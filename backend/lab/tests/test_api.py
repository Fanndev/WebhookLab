import json
import time
from datetime import timedelta

from django.contrib.auth.models import User
from django.test import TestCase
from django.utils import timezone
from rest_framework.authtoken.models import Token
from rest_framework.test import APIClient

from lab.models import Endpoint, Event, Receipt
from lab.services import create_event, create_project
from lab.signatures import sign_payload


class ApiTests(TestCase):
    def setUp(self):
        self.owner = User.objects.create_user(username="owner")
        self.token = Token.objects.create(user=self.owner)
        self.project = create_project(owner=self.owner, name="My project")
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {self.token.key}")

    def test_authentication_required(self):
        self.assertEqual(APIClient().get("/api/workspace/").status_code, 401)

    def test_expired_sandbox_is_rejected(self):
        Token.objects.filter(pk=self.token.pk).update(created=timezone.now() - timedelta(days=2))
        self.assertEqual(self.client.get("/api/workspace/").status_code, 401)

    def test_other_users_project_is_not_visible(self):
        other = User.objects.create_user(username="other")
        foreign = create_project(owner=other, name="Private")
        response = self.client.get("/api/workspace/")
        self.assertEqual([p["id"] for p in response.data["projects"]], [str(self.project.id)])
        self.assertEqual(
            self.client.patch(
                f"/api/endpoints/{foreign.endpoint.id}/", {"mode": "success"}, format="json"
            ).status_code,
            404,
        )
        self.assertEqual(
            self.client.post(
                "/api/events/",
                {
                    "project_id": str(foreign.id),
                    "event_type": "order.paid",
                    "payload": {},
                    "idempotency_key": "foreign",
                },
                format="json",
            ).status_code,
            404,
        )

    def test_event_is_persisted_without_broker(self):
        response = self.client.post(
            "/api/events/",
            {
                "project_id": str(self.project.id),
                "event_type": "order.paid",
                "payload": {"id": 1},
                "idempotency_key": "one",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 202)
        self.assertEqual(Event.objects.get().status, "pending")

    def test_non_object_payload_is_rejected(self):
        response = self.client.post(
            "/api/events/",
            {
                "project_id": str(self.project.id),
                "event_type": "order.paid",
                "payload": [1, 2],
                "idempotency_key": "one",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_forged_receiver_request_is_rejected(self):
        response = APIClient().post(f"/api/receiver/{self.project.endpoint.id}/", {}, format="json")
        self.assertEqual(response.status_code, 401)
        self.assertEqual(Receipt.objects.count(), 0)

    def test_duplicate_signed_event_has_one_business_effect(self):
        endpoint = self.project.endpoint
        endpoint.mode = Endpoint.Mode.SUCCESS
        endpoint.save()
        event, _ = create_event(
            endpoint=endpoint,
            event_type="order.paid",
            payload={"id": 1},
            idempotency_key="receipt-1",
        )
        body = json.dumps(
            {"id": str(event.id), "type": event.event_type, "data": event.payload}
        ).encode()
        timestamp = str(int(time.time()))
        headers = {
            "HTTP_X_WEBHOOKLAB_ID": str(event.id),
            "HTTP_X_WEBHOOKLAB_TIMESTAMP": timestamp,
            "HTTP_X_WEBHOOKLAB_SIGNATURE": sign_payload(
                endpoint.secret, str(event.id), timestamp, body
            ),
        }
        client = APIClient()
        first = client.post(
            f"/api/receiver/{endpoint.id}/", body, content_type="application/json", **headers
        )
        second = client.post(
            f"/api/receiver/{endpoint.id}/", body, content_type="application/json", **headers
        )
        self.assertEqual(first.status_code, 200)
        self.assertFalse(first.data["duplicate"])
        self.assertTrue(second.data["duplicate"])
        self.assertEqual(Receipt.objects.count(), 1)
