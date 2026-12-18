from concurrent.futures import ThreadPoolExecutor
from unittest import skipUnless

from django.contrib.auth.models import User
from django.db import connection, connections
from django.test import TransactionTestCase

from lab.models import Event
from lab.services import claim_delivery, create_event, create_project


@skipUnless(connection.vendor == "postgresql", "Row-lock tests require PostgreSQL; run in Docker.")
class ConcurrencyTests(TransactionTestCase):
    def setUp(self):
        self.project = create_project(
            owner=User.objects.create_user(username="concurrent"), name="Concurrent lab"
        )
        self.event, _ = create_event(
            endpoint=self.project.endpoint,
            event_type="order.paid",
            payload={},
            idempotency_key="concurrent",
        )

    def test_two_workers_cannot_claim_the_same_delivery(self):
        def claim():
            try:
                return claim_delivery(self.event.id) is not None
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(lambda _: claim(), range(2)))
        self.assertEqual(sorted(results), [False, True])
        self.assertEqual(Event.objects.get(pk=self.event.id).attempt_count, 1)
