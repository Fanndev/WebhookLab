"""Read operations always begin with the authenticated owner's scope."""

from .models import Event, Project


def projects_for(user):
    return Project.objects.filter(owner=user).select_related("endpoint")


def events_for(user):
    return (
        Event.objects.filter(endpoint__project__owner=user)
        .select_related("endpoint__project")
        .prefetch_related("attempts", "receipt")
    )
