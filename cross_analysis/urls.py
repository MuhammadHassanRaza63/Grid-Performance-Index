from django.urls import path

from . import views

app_name = "cross_analysis"

urlpatterns = [
    path("", views.index, name="index"),
    path("data/", views.data, name="data"),
    path("data/<str:name>.js", views.data_js, name="data_js"),
    path("api/integrated-data/", views.integrated_data, name="integrated_data"),
    path("traffic-revenue/", views.traffic_revenue, name="traffic_revenue"),
    path("fuel-cp/", views.fuel_cp, name="fuel_cp"),
    path("api/fuel-cp/", views.fuel_cp_data, name="fuel_cp_data"),
    path("api/traffic-revenue/", views.traffic_revenue_data, name="traffic_revenue_data"),
    path("api/ceo-overview/", views.ceo_overview_data, name="ceo_overview_data"),
    path("api/ctr/", views.ctr_data, name="ctr_data"),
    path("api/alarms/", views.alarms_data, name="alarms_data"),
]