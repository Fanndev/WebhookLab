from django.urls import path
from lab import views

urlpatterns = [
    path("api/health/", views.health),
    path("api/demo-session/", views.demo_session),
    path("api/workspace/", views.workspace),
    path("api/projects/", views.projects),
    path("api/endpoints/<uuid:endpoint_id>/", views.update_endpoint),
    path("api/events/", views.events),
    path("api/events/<uuid:event_id>/", views.event_detail),
    path("api/events/<uuid:event_id>/replay/", views.replay),
    path("api/receiver/<uuid:endpoint_id>/", views.receiver),
]
