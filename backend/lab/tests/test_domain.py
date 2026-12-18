import time
from unittest import TestCase

from lab.domain import DeliveryStatus, decide_delivery
from lab.signatures import sign_payload, verify_signature


class DeliveryPolicyTests(TestCase):
    def test_success_is_terminal(self):
        for status in [200, 201, 204, 299]:
            self.assertEqual(decide_delivery(status, 1).status, DeliveryStatus.DELIVERED)

    def test_temporary_errors_have_bounded_backoff(self):
        for status in [None, 408, 425, 429, 500, 503]:
            self.assertEqual(
                [decide_delivery(status, n).retry_after for n in range(1, 5)], [2, 4, 8, 16]
            )

    def test_permanent_errors_do_not_retry(self):
        for status in [301, 400, 401, 403, 404, 422]:
            self.assertEqual(decide_delivery(status, 1).status, DeliveryStatus.FAILED)

    def test_retry_budget_is_finite(self):
        self.assertEqual(decide_delivery(503, 5).status, DeliveryStatus.FAILED)


class SignatureTests(TestCase):
    def test_authentic_body_is_accepted(self):
        timestamp = str(int(time.time()))
        signature = sign_payload("test-secret", "event-1", timestamp, b'{"ok":true}')
        self.assertTrue(
            verify_signature("test-secret", "event-1", timestamp, b'{"ok":true}', signature)
        )

    def test_modified_payload_is_rejected(self):
        timestamp = str(int(time.time()))
        signature = sign_payload("test-secret", "event-1", timestamp, b'{"ok":true}')
        self.assertFalse(
            verify_signature("test-secret", "event-1", timestamp, b'{"ok":false}', signature)
        )

    def test_expired_or_malformed_timestamp_is_rejected(self):
        for timestamp in ["invalid", str(int(time.time()) - 1000)]:
            self.assertFalse(
                verify_signature("test-secret", "event-1", timestamp, b"{}", "anything")
            )
