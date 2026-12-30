from django.urls import path
from django.views.generic import RedirectView

from . import api, views

# Mounted at /standing/ in config/urls.py. Sign-in is the site-wide page /login/ (config/loginrequired.py).
app_name = "standing"

urlpatterns = [
    path("login/", RedirectView.as_view(pattern_name="login", query_string=True, permanent=False)),   # old link
    path("", views.dashboard, name="dashboard"),
    path("sites/", views.sites, name="sites"),
    path("sites/<int:site_id>/", views.site_detail, name="site_detail"),
    path("grids/", views.grids, name="grids"),
    path("fuel-cp/", views.fuel_cp, name="fuel_cp"),
    # JSON API
    path("api/filters/", api.filters, name="api_filters"),
    path("api/dashboard/", api.dashboard, name="api_dashboard"),
    path("api/sites/", api.sites, name="api_sites"),
    path("api/sites/<int:site_id>/", api.site_detail, name="api_site_detail"),
    path("api/grids/", api.grids, name="api_grids"),
    path("api/fuel-cp/", api.fuel_cp, name="api_fuel_cp"),
]
