from django.contrib import admin

from .models import Site


@admin.register(Site)
class SiteAdmin(admin.ModelAdmin):
    list_display = ["site_id", "classification", "revenue_group", "grid", "district", "city", "dg_status", "bb_type", "is_active"]
    list_filter = ["is_active", "revenue_group", "classification", "grid__sub_region", "terrain", "dg_status", "bb_type", "hub_type", "sharing_status"]
    search_fields = ["site_id", "city", "address", "operator"]
    list_select_related = ["grid", "district"]
    raw_id_fields = ["grid", "district"]
    readonly_fields = ["created_at", "updated_at", "last_batch"]
    list_per_page = 50
