"""Seed the KPI catalogue that maps the Tracker sheet columns.

To add a KPI later: Admin > KPIs > Add, set source_group (label above the
monthly date columns) or source_tag (word after 'Mon-YY' in text headers).
"""
from django.db import migrations

KPIS = [
    # code, name, short, unit, agg, higher_better, decimals, order, dashboard, group, tag
    ("cell_avail", "Cell availability", "Cell Avail", "%", "avg", True, 2, 10, True, "Cell Avail%/d", ""),
    ("ls_hours", "Load shedding", "LS", "hrs/day", "avg", False, 2, 20, True, "Load Shedding/d", "LS"),
    ("voice_erl", "Voice traffic", "Voice", "Erl/day", "avg", True, 1, 30, True, "Voice Erl/d", ""),
    ("data_gb", "Data traffic", "Data", "GB/day", "avg", True, 1, 40, True, "Data GB/d", ""),
    ("revenue", "Revenue", "Revenue", "per month", "avg", True, 0, 50, True, "Revenue*30/mo", ""),
    ("fuel_ltrs", "Fuel dispersion", "Fuel", "L/month", "avg", False, 1, 60, True, "Fuel Ltrs/mo", ""),
    ("units_kwh", "Unit consumption", "Units", "kWh/month", "avg", False, 0, 70, True, "Units KWh/mo", ""),
    ("power_avail", "Power availability (BTSA, DG sites)", "BTSA", "%", "avg", True, 2, 80, False, "Power Avail%/d", "BTSA"),
    ("avail_5g", "5G cell availability (TDD)", "5G Avail", "%", "avg", True, 2, 90, False, "5G Cell Avail%/d", "5G"),
    ("complaints", "Customer complaints (CPM)", "Complaints", "count", "sum", False, 0, 100, False, "", "Complaints"),
]

THRESHOLDS = [("cell_avail", "Platinum+", 98), ("cell_avail", "PGS", 98), ("cell_avail", "SB", 95)]


def seed(apps, schema_editor):
    KPI = apps.get_model("kpis", "KPI")
    KPIThreshold = apps.get_model("kpis", "KPIThreshold")
    for code, name, short, unit, agg, hib, dec, order, dash, group, tag in KPIS:
        KPI.objects.update_or_create(code=code, defaults=dict(
            name=name, short_name=short, unit=unit, aggregation=agg, higher_is_better=hib, decimals=dec,
            sort_order=order, on_dashboard=dash, source_group=group, source_tag=tag))
    for code, grp, base in THRESHOLDS:
        KPIThreshold.objects.update_or_create(kpi=KPI.objects.get(code=code), revenue_group=grp, defaults={"base": base})


def unseed(apps, schema_editor):
    apps.get_model("kpis", "KPI").objects.filter(code__in=[k[0] for k in KPIS]).delete()


class Migration(migrations.Migration):
    dependencies = [("kpis", "0001_initial")]
    operations = [migrations.RunPython(seed, unseed)]
