"""One issue table for every operational tracker sheet (VSWR, Down Cells ...)."""
from django.conf import settings
from django.db import models

from standing.core.models import Grid, SubRegion, TimeStamped
from standing.network.models import Site


class IssueType(models.TextChoices):
    DOWN_CELL = "down_cell", "Down cells"
    ZERO_TRAFFIC = "zero_traffic", "Zero traffic"
    VSWR = "vswr", "VSWR"
    HIGH_TEMP = "high_temp", "High temperature"
    T_PRIME = "t_prime", "T-Prime"
    TXN_ALARM = "txn_alarm", "TXN critical alarms"
    PHASE_MISSING = "phase_missing", "2-phase missing"
    FLUCTUATION = "fluctuation", "Power fluctuation"
    DG_NOT_OPERATIONAL = "dg_not_operational", "Not operational DGs"
    EBAND = "eband", "E-Band availability"
    RSL_DEVIATION = "rsl_deviation", "RSL deviation"


class Issue(TimeStamped):
    issue_type = models.CharField(max_length=32, choices=IssueType.choices, db_index=True)
    natural_key = models.CharField(max_length=255, help_text="Stable key from the source row, used for re-imports.")

    site = models.ForeignKey(Site, on_delete=models.SET_NULL, null=True, blank=True, related_name="issues")
    site_code = models.PositiveIntegerField(null=True, blank=True, db_index=True)
    sub_region = models.ForeignKey(SubRegion, on_delete=models.SET_NULL, null=True, blank=True)
    grid = models.ForeignKey(Grid, on_delete=models.SET_NULL, null=True, blank=True)

    reference = models.CharField(max_length=255, blank=True, help_text="Cell, NE, link or DG serial")
    title = models.CharField(max_length=255, blank=True)
    category = models.CharField(max_length=128, blank=True, db_index=True)
    occurred_at = models.DateTimeField(null=True, blank=True)
    aging_days = models.FloatField(null=True, blank=True)

    status = models.CharField(max_length=96, blank=True, db_index=True)
    is_open = models.BooleanField(default=True, db_index=True)
    rca = models.TextField("RCA", blank=True)
    action_plan = models.TextField(blank=True)
    timeline = models.CharField(max_length=128, blank=True)

    attributes = models.JSONField(default=dict, blank=True, help_text="All original columns of the source row")
    edited_in_app = models.BooleanField(default=False, help_text="If set, re-imports keep status/RCA/plan edited here.")
    batch = models.ForeignKey("ingestion.ImportBatch", on_delete=models.SET_NULL, null=True, blank=True, related_name="+")

    class Meta:
        ordering = ["-is_open", "-occurred_at", "-id"]
        constraints = [models.UniqueConstraint(fields=["issue_type", "natural_key"], name="uniq_issue_key")]

    def __str__(self):
        return f"{self.get_issue_type_display()} · {self.site_code or self.reference}"


class IssueEvent(models.Model):
    issue = models.ForeignKey(Issue, on_delete=models.CASCADE, related_name="events")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    at = models.DateTimeField(auto_now_add=True)
    changes = models.JSONField(default=dict)

    class Meta:
        ordering = ["-at"]
