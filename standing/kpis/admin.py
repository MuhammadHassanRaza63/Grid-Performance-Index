from django.contrib import admin

from .models import KPI, KPIBand, KPIThreshold, SiteKPIMonthly


class ThresholdInline(admin.TabularInline):
    model = KPIThreshold
    extra = 0



class BandInline(admin.TabularInline):
    model = KPIBand
    extra = 0
    fields = ["label", "min_value", "max_value", "color", "sort_order"]


@admin.register(KPI)
class KPIAdmin(admin.ModelAdmin):
    list_display = ["code", "name", "icon", "unit", "aggregation", "higher_is_better", "on_dashboard", "is_active", "sort_order", "source_group", "source_tag"]
    list_editable = ["icon", "on_dashboard", "is_active", "sort_order"]
    inlines = [ThresholdInline, BandInline]


@admin.register(SiteKPIMonthly)
class SiteKPIMonthlyAdmin(admin.ModelAdmin):
    list_display = ["site", "kpi", "month", "value"]
    list_filter = ["kpi", "month"]
    search_fields = ["site__site_id"]
    raw_id_fields = ["site"]
    show_full_result_count = False
    list_per_page = 50
