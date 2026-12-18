from datetime import timedelta

from django.contrib.auth.models import User
from django.test import TestCase
from django.utils import timezone

from lab.domain import DeliveryStatus
from lab.models import Event
from lab.services import (
    Conflict,
    claim_delivery,
    create_event,
    create_project,
    due_event_ids,
    process_delivery,
    replay_event,
)
from lab.transport import TransportResult


class FakeTransport:
    def __init__(self, status=200):
        self.status = status
        self.calls = 0

    def send(self, **kwargs):
        self.calls += 1
        return TransportResult(self.status, 12, '{"received": true}', signature_valid=True)


class DeliveryTests(TestCase):
    def setUp(self):
        user = User.objects.create_user(username="engineer")
        self.project = create_project(owner=user, name="Billing")
        self.event, _ = create_event(
            endpoint=self.project.endpoint,
            event_type="order.paid",
            payload={"order_id": "42"},
            idempotency_key="request-42",
        )

    def test_success_records_attempt_and_terminal_state(self):
        transport = FakeTransport()
        process_delivery(self.event.id, transport)
        self.event.refresh_from_db()
        self.assertEqual(self.event.status, DeliveryStatus.DELIVERED)
        self.assertEqual(self.event.attempt_count, 1)
        self.assertEqual(self.event.attempts.get().status_code, 200)
        self.assertTrue(self.event.attempts.get().signature_valid)

    def test_duplicate_job_does_not_send_again(self):
        transport = FakeTransport()
        process_delivery(self.event.id, transport)
        process_delivery(self.event.id, transport)
        self.assertEqual(transport.calls, 1)

    def test_active_lease_cannot_be_claimed_twice(self):
        self.assertIsNotNone(claim_delivery(self.event.id))
        self.assertIsNone(claim_delivery(self.event.id))

    def test_failure_stays_in_outbox_until_retry_is_due(self):
        process_delivery(self.event.id, FakeTransport(503))
        self.event.refresh_from_db()
        self.assertEqual(self.event.status, DeliveryStatus.RETRYING)
        self.assertGreater(self.event.next_attempt_at, timezone.now())
        self.assertNotIn(self.event.id, due_event_ids())
        Event.objects.filter(pk=self.event.id).update(
            next_attempt_at=timezone.now() - timedelta(seconds=1)
        )
        self.assertIn(self.event.id, due_event_ids())

    def test_worker_recovers_expired_lease(self):
        claim_delivery(self.event.id)
        Event.objects.filter(pk=self.event.id).update(
            lease_until=timezone.now() - timedelta(seconds=1)
        )
        process_delivery(self.event.id, FakeTransport())
        self.event.refresh_from_db()
        self.assertEqual(self.event.status, DeliveryStatus.DELIVERED)
        self.assertIn("interrupted", self.event.attempts.first().error)

    def test_timeout_is_retried(self):
        process_delivery(self.event.id, FakeTransport(None))
        self.event.refresh_from_db()
        self.assertEqual(self.event.status, DeliveryStatus.RETRYING)

    def test_manual_replay_preserves_identity_and_attempt_history(self):
        process_delivery(self.event.id, FakeTransport())
        replayed = replay_event(self.event.id)
        self.assertEqual(replayed.id, self.event.id)
        self.assertEqual(replayed.replay_count, 1)
        self.assertEqual(replayed.attempt_count, 1)
        self.assertEqual(replayed.cycle_attempts, 0)
        self.assertEqual(replayed.status, DeliveryStatus.PENDING)

    def test_cannot_replay_in_flight_event(self):
        with self.assertRaises(Conflict):
            replay_event(self.event.id)

    def test_idempotency_key_returns_original_event(self):
        repeated, created = create_event(
            endpoint=self.project.endpoint,
            event_type="order.paid",
            payload={"order_id": "42"},
            idempotency_key="request-42",
        )
        self.assertFalse(created)
        self.assertEqual(repeated.id, self.event.id)

    def test_idempotency_key_cannot_be_reused_for_other_data(self):
        with self.assertRaises(Conflict):
            create_event(
                endpoint=self.project.endpoint,
                event_type="order.paid",
                payload={"order_id": "99"},
                idempotency_key="request-42",
            )
