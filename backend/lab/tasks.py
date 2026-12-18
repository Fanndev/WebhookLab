from celery import shared_task
from django.core.management import call_command

from .services import due_event_ids, process_delivery


@shared_task(name="lab.deliver")
def deliver(event_id):
    process_delivery(event_id)


@shared_task(name="lab.dispatch_due")
def dispatch_due():
    # The database is a durable outbox. A broker outage cannot erase an accepted event.
    for event_id in due_event_ids():
        deliver.delay(str(event_id))


@shared_task(name="lab.purge_expired_sandboxes")
def purge_expired_sandboxes():
    call_command("purge_demo_sessions")
