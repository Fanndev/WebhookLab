import time

from django.core.management.base import BaseCommand
from django.db import close_old_connections

from lab.services import due_event_ids, process_delivery


class Command(BaseCommand):
    help = "Local SQLite fallback worker. Docker uses Celery + Redis instead."

    def handle(self, *args, **options):
        self.stdout.write("Local worker running. Ctrl+C to stop.")
        try:
            while True:
                close_old_connections()
                for event_id in due_event_ids():
                    process_delivery(event_id)
                time.sleep(0.5)
        except KeyboardInterrupt:
            self.stdout.write("Worker stopped.")
