from django.urls import path
from . import views

# Every dashboard has its own URL, so opening one page shows only that page.
urlpatterns = [
    path('', views.home, name='home'),
    path('dashboards/', views.dashboards, name='dashboards'),
    path('dashboards/integrated/', views.integrated, name='integrated'),
    path('dashboards/<slug:key>/', views.dashboard_page, name='dashboard_page'),
    # the old complaint hub (/complaints/...) was removed: its links open the Complaints & Fiber dashboard
    path('complaints/', views.hub_gone),
    path('complaints/<slug:key>/', views.hub_gone),
]
