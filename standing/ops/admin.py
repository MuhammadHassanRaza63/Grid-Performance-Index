from django.contrib import admin

from .models import Issue, IssueEvent


class EventInline(admin.TabularInline):
    model = IssueEvent
    extra = 0
    readonly_fields = ["at", "user", "changes"]


@admin.register(Issue)
class IssueAdmin(admin.ModelAdmin):
    list_display = ["issue_type", "site_code", "grid", "reference", "status", "is_open", "occurred_at", "aging_days"]
    list_filter = ["issue_type", "is_open", "sub_region", "status"]
    search_fields = ["site_code", "reference", "title", "rca"]
    raw_id_fields = ["site", "grid", "sub_region"]
    inlines = [EventInline]
