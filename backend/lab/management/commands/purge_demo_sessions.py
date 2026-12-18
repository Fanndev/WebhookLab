from datetime import timedelta

from django.contrib.auth.models import User
from django.core.management.base import BaseCommand
from django.utils import timezone


class Command(BaseCommand):
    help = "Delete generated sandbox sessions older than 24 hours."

    def handle(self, *args, **options):
        count, _ = User.objects.filter(
            username__startswith="demo_", date_joined__lt=timezone.now() - timedelta(days=1)
        ).delete()
        self.stdout.write(f"Removed {count} expired sandbox records.")
