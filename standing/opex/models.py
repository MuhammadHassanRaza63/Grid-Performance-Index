from django.db import models


ACCESS = "access"
CORE = "core"
COMBINED = "combined"
SEGMENT_CHOICES = (
    (ACCESS, "Access Only"),
    (CORE, "Core Only"),
    (COMBINED, "Access + Core"),
)

METRICS = (
    ("fuel_ltrs_site", "Fuel Ltrs/site", "L/site"),
    ("cp_units_kwh_site", "CP Units KWh/site", "KWh/site"),
    ("fuel_pkr_site", "Fuel PKR/site", "PKR/site"),
    ("cp_units_pkr_site", "CP Units PKR/site", "PKR/site"),
)


def value_field():
    return models.DecimalField(max_digits=20, decimal_places=4, null=True, blank=True)


class FuelCPMonthly(models.Model):
    month = models.DateField()
    area = models.CharField(max_length=32)
    segment = models.CharField(max_length=16, choices=SEGMENT_CHOICES)
    fuel_ltrs_site = value_field()
    cp_units_kwh_site = value_field()
    fuel_pkr_site = value_field()
    cp_units_pkr_site = value_field()

    class Meta:
        db_table = "standing_opex_monthly"
        ordering = ["month", "area", "segment"]
        constraints = [
            models.UniqueConstraint(fields=["month", "area", "segment"], name="uniq_opex_month_area_segment"),
        ]


class FuelCPSummary(models.Model):
    period = models.DateField()
    area = models.CharField(max_length=32)
    segment = models.CharField(max_length=16, choices=SEGMENT_CHOICES)

    fuel_ltrs_site = value_field()
    fuel_ltrs_site_pre = value_field()
    fuel_ltrs_site_post = value_field()
    fuel_ltrs_site_delta_pct = value_field()

    cp_units_kwh_site = value_field()
    cp_units_kwh_site_pre = value_field()
    cp_units_kwh_site_post = value_field()
    cp_units_kwh_site_delta_pct = value_field()

    fuel_pkr_site = value_field()
    fuel_pkr_site_pre = value_field()
    fuel_pkr_site_post = value_field()
    fuel_pkr_site_delta_pct = value_field()

    cp_units_pkr_site = value_field()
    cp_units_pkr_site_pre = value_field()
    cp_units_pkr_site_post = value_field()
    cp_units_pkr_site_delta_pct = value_field()

    class Meta:
        db_table = "standing_opex_summary"
        ordering = ["area", "segment"]
        constraints = [
            models.UniqueConstraint(fields=["period", "area", "segment"], name="uniq_opex_period_area_segment"),
        ]
