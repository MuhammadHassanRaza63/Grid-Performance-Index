from django.contrib import admin

from .models import District, Grid, Region, SubRegion, UserScope


@admin.register(Region)
class RegionAdmin(admin.ModelAdmin):
    search_fields = ["name"]


@admin.register(SubRegion)
class SubRegionAdmin(admin.ModelAdmin):
    list_display = ["name", "region"]
    list_filter = ["region"]
    search_fields = ["name"]


@admin.register(Grid)
class GridAdmin(admin.ModelAdmin):
    list_display = ["code", "sub_region"]
    list_filter = ["sub_region"]
    search_fields = ["code"]


@admin.register(District)
class DistrictAdmin(admin.ModelAdmin):
    search_fields = ["name"]


@admin.register(UserScope)
class UserScopeAdmin(admin.ModelAdmin):
    list_display = ["user", "all_access"]
    filter_horizontal = ["sub_regions", "grids"]
    autocomplete_fields = ["user"]
