from datetime import timedelta
from unittest import TestCase as UnitTestCase
from unittest.mock import patch

from config.environment import validate_production_environment
from django.contrib.auth.models import User
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.authtoken.models import Token
from rest_framework.test import APIClient

from lab.services import create_project
from lab.tasks import purge_expired_sandboxes


class ProductionEnvironmentTests(UnitTestCase):
    def test_missing_production_dependencies_fail_closed(self):
        valid = {
            "debug": False,
            "secret_key": "test-only-" + "x" * 64,
            "database_url": "postgresql://test:test@localhost/test",
            "redis_url": "redis://localhost:6379/0",
            "proxy_secret": "test-only-" + "y" * 32,
        }
        validate_production_environment(**valid)
        for field, bad in [
            ("secret_key", "local-development-only"),
            ("database_url", "sqlite:///db.sqlite3"),
            ("redis_url", ""),
            ("proxy_secret", ""),
        ]:
            with self.subTest(field=field), self.assertRaises(RuntimeError):
                validate_production_environment(**{**valid, field: bad})


@override_settings(BACKEND_PROXY_SECRET="test-only-proxy-key-for-unit-tests")
class BackendProxyTests(TestCase):
    def setUp(self):
        self.owner = User.objects.create_user(username="deployment-owner")
        self.token = Token.objects.create(user=self.owner)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {self.token.key}")

    def test_direct_requests_cannot_bypass_the_frontend_proxy(self):
        self.assertEqual(self.client.get("/api/workspace/").status_code, 403)
        self.assertEqual(APIClient().post("/api/demo-session/").status_code, 403)
        response = self.client.get(
            "/api/workspace/",
            HTTP_X_WEBHOOKLAB_PROXY_KEY="test-only-proxy-key-for-unit-tests",
        )
        self.assertEqual(response.status_code, 200)

    def test_healthcheck_does_not_require_proxy_key(self):
        response = APIClient().get("/api/health/", HTTP_ACCEPT="text/html,*/*;q=0.8")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["Content-Type"], "application/json")

    def test_healthcheck_reports_dependency_failure_without_internal_details(self):
        with patch("django.core.cache.cache.set", side_effect=RuntimeError("private details")):
            response = APIClient().get("/api/health/")
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.data, {"status": "unavailable"})

    def test_receivers_keep_independent_signing_keys(self):
        first = create_project(owner=self.owner, name="First")
        second = create_project(owner=self.owner, name="Second")
        self.assertNotEqual(first.endpoint.secret, second.endpoint.secret)
        original = first.endpoint.secret
        first.endpoint.refresh_from_db()
        self.assertEqual(original, first.endpoint.secret)
        with override_settings(SECRET_KEY="another-test-only-master-key"):
            self.assertNotEqual(original, first.endpoint.secret)


class SandboxCleanupTests(TestCase):
    def test_cleanup_preserves_active_sessions_and_non_demo_users(self):
        expired = User.objects.create_user(username="demo_expired")
        active = User.objects.create_user(username="demo_active")
        ordinary = User.objects.create_user(username="ordinary")
        User.objects.filter(pk__in=[expired.pk, ordinary.pk]).update(
            date_joined=timezone.now() - timedelta(days=2)
        )
        purge_expired_sandboxes()
        self.assertFalse(User.objects.filter(pk=expired.pk).exists())
        self.assertTrue(User.objects.filter(pk__in=[active.pk, ordinary.pk]).count() == 2)
