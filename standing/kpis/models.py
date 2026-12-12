"""KPI catalogue and monthly site facts (long format).

Adding a new KPI = add a KPI row (admin) with the Tracker group label or
header tag it comes from. No code or schema change is needed.
"""
from django.db import models

from standing.core.models import TimeStamped
from standing.network.models import Site


class KPI(TimeStamped):
    AVG, SUM = "avg", "sum"
    AGG_CHOICES = [(AVG, "Average per site"), (SUM, "Total of all sites")]
    ICON_CHOICES = [
        ("tower", "Cell tower"), ("power-off", "Power cut"), ("phone", "Phone / voice"), ("data", "Data transfer"),
        ("money", "Money"), ("fuel", "Fuel pump"), ("bolt", "Electricity"), ("battery", "Battery"),
        ("signal-5g", "5G signal"), ("complaint", "Complaint"), ("chart", "Generic chart"),
    ]

    code = models.SlugField(max_length=48, unique=True)
    name = models.CharField(max_length=96)
    short_name = models.CharField(max_length=32, blank=True)
    unit = models.CharField(max_length=32, blank=True)
    icon = models.CharField(max_length=24, choices=ICON_CHOICES, default="chart", help_text="Icon shown next to the KPI")
    aggregation = models.CharField(max_length=8, choices=AGG_CHOICES, default=AVG)
    higher_is_better = models.BooleanField(default=True)
    decimals = models.PositiveSmallIntegerField(default=2)
    sort_order = models.PositiveSmallIntegerField(default=100)
    on_dashboard = models.BooleanField(default=True, help_text="Show in Central KPI insights.")
    is_active = models.BooleanField(default=True)
    source_group = models.CharField(
        max_length=255, blank=True,
        help_text="Tracker group label(s) above monthly date columns, comma separated. e.g. 'Cell Avail%/d'",
    )
    source_tag = models.CharField(
        max_length=64, blank=True,
        help_text="Word after 'Mon-YY' in text headers, e.g. 'LS' for 'Nov-26 LS'.",
    )
    description = models.TextField(blank=True)

    class Meta:
        ordering = ["sort_order", "code"]
        verbose_name = "KPI"

    def __str__(self):
        return self.name


class KPIBand(TimeStamped):
    """Named value range of a KPI, e.g. Revenue P+ >= 1.5M. Drawn as zones on trend charts."""

    kpi = models.ForeignKey(KPI, on_delete=models.CASCADE, related_name="bands")
    label = models.CharField(max_length=32)
    min_value = models.FloatField(null=True, blank=True, help_text="Inclusive lower bound. Empty = no lower bound.")
    max_value = models.FloatField(null=True, blank=True, help_text="Exclusive upper bound. Empty = no upper bound.")
    color = models.CharField(max_length=16, default="#64748b", help_text="Hex colour, e.g. #7c3aed")
    sort_order = models.PositiveSmallIntegerField(default=100)

    class Meta:
        ordering = ["kpi", "sort_order"]
        constraints = [models.UniqueConstraint(fields=["kpi", "label"], name="uniq_kpi_band")]
        verbose_name = "KPI band"

    def __str__(self):
        return f"{self.kpi.code}: {self.label}"


class KPIThreshold(TimeStamped):
    kpi = models.ForeignKey(KPI, on_delete=models.CASCADE, related_name="thresholds")
    revenue_group = models.CharField(max_length=32)
    base = models.FloatField(null=True, blank=True)
    target = models.FloatField(null=True, blank=True)
    stretch = models.FloatField(null=True, blank=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["kpi", "revenue_group"], name="uniq_kpi_threshold")]
        verbose_name = "KPI threshold"

    def __str__(self):
        return f"{self.kpi.code} / {self.revenue_group}"


class SiteKPIMonthly(models.Model):
    site = models.ForeignKey(Site, on_delete=models.CASCADE, related_name="kpi_values")
    kpi = models.ForeignKey(KPI, on_delete=models.CASCADE, related_name="values")
    month = models.DateField(help_text="First day of the month")
    value = models.FloatField()
    batch = models.ForeignKey("ingestion.ImportBatch", on_delete=models.SET_NULL, null=True, blank=True, related_name="+")

    class Meta:
        constraints = [models.UniqueConstraint(fields=["site", "kpi", "month"], name="uniq_site_kpi_month")]
        indexes = [models.Index(fields=["kpi", "month"])]
        verbose_name = "site KPI (monthly)"
        verbose_name_plural = "site KPIs (monthly)"

    def __str__(self):
        return f"{self.site_id} {self.kpi_id} {self.month:%b-%y}={self.value}"
