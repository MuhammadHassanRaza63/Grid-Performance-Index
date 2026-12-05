from django.urls import path
from django.views.generic import RedirectView

from . import views

app_name = "grid_report"

urlpatterns = [
    path("", RedirectView.as_view(pattern_name="grid_report:report", permanent=False), name="home"),
    path("report/", views.report, name="report"),                        # /grid/report/
    path("dashboard/", views.dashboard, name="dashboard"),               # /grid/dashboard/
    path("analysis/", views.analysis, name="analysis"),                  # /grid/analysis/
    path("production/", views.production_dashboard, name="production"),  # /grid/production/
    path("data.json", views.report_json, name="data"),
    path("multiyear.json", views.multiyear_json, name="multiyear_data"),
    path("grid_map.json", views.grid_map_json, name="grid_map"),           # Grid score map (Grids tab), loaded when the tab opens
]
