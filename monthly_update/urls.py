from django.urls import path

from . import views

urlpatterns = [
    path("", views.page, name="monthly_update"),
    path("status/", views.status, name="monthly_update_status"),
]
