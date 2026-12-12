"""Site master: one row per network site (Tracker sheet, attribute columns)."""
from django.db import models

from standing.core.models import District, Grid, TimeStamped


class Site(TimeStamped):
    site_id = models.PositiveIntegerField(unique=True, help_text="Network site code, e.g. 4024")

    # Classification
    classification = models.CharField(max_length=32, blank=True, db_index=True)
    revenue_group = models.CharField(max_length=32, blank=True, db_index=True)
    coa_info = models.CharField("rollout / COA info", max_length=64, blank=True, db_index=True)
    is_active = models.BooleanField(default=True, db_index=True)

    # Geography
    grid = models.ForeignKey(Grid, on_delete=models.PROTECT, related_name="sites", null=True, blank=True)
    district = models.ForeignKey(District, on_delete=models.PROTECT, related_name="sites", null=True, blank=True)
    city = models.CharField(max_length=96, blank=True, db_index=True)
    single_city = models.BooleanField(default=False)
    latitude = models.FloatField(null=True, blank=True)
    longitude = models.FloatField(null=True, blank=True)
    address = models.TextField(blank=True)
    terrain = models.CharField(max_length=32, blank=True, db_index=True)

    # Physical
    site_type = models.CharField(max_length=32, blank=True, db_index=True)
    tower_type = models.CharField(max_length=32, blank=True, db_index=True)
    hub_type = models.CharField("HUB / single", max_length=48, blank=True, db_index=True)
    dependency = models.IntegerField(null=True, blank=True)
    technology = models.CharField(max_length=32, blank=True, db_index=True)
    txn_method = models.CharField("transmission", max_length=32, blank=True, db_index=True)
    rf_height = models.CharField(max_length=64, blank=True)
    onair_date = models.DateField(null=True, blank=True)
    onair_5g_date = models.DateField(null=True, blank=True)

    # Sharing
    sharing_status = models.CharField(max_length=32, blank=True, db_index=True)
    operator = models.CharField(max_length=64, blank=True, db_index=True)
    power_sharing = models.CharField(max_length=48, blank=True)
    sharing_model = models.CharField(max_length=48, blank=True, db_index=True)

    # Power
    avg_load_a = models.FloatField("avg load (A)", null=True, blank=True)
    max_load_a = models.FloatField("max load (A)", null=True, blank=True)
    max_load_kw = models.FloatField("max load (kW)", null=True, blank=True)
    dg_status = models.CharField(max_length=48, blank=True, db_index=True)
    bb_type = models.CharField("battery bank type", max_length=32, blank=True, db_index=True)
    li_cap_ah = models.FloatField("Li-ion capacity (AH)", null=True, blank=True)
    li_bb_date = models.DateField("Li-ion BB date", null=True, blank=True)
    li_bb_category = models.CharField(max_length=48, blank=True, db_index=True)
    bb_aging = models.CharField("battery bank aging", max_length=48, blank=True, db_index=True)
    solar_status = models.CharField(max_length=64, blank=True, db_index=True)
    solar_dep_date = models.DateField(null=True, blank=True)

    # Programs
    bb_milestone_y26 = models.CharField("Y26 BB deployment milestone", max_length=64, blank=True, db_index=True)
    mimo_y24 = models.CharField("8T8R/MIMO Y24", max_length=64, blank=True)
    mimo_y25 = models.CharField("8T8R/MIMO Y25", max_length=64, blank=True)

    last_batch = models.ForeignKey("ingestion.ImportBatch", on_delete=models.SET_NULL, null=True, blank=True, related_name="+")

    class Meta:
        ordering = ["site_id"]
        indexes = [models.Index(fields=["grid", "revenue_group"])]

    def __str__(self):
        return str(self.site_id)

    @property
    def sub_region(self):
        return self.grid.sub_region if self.grid_id else None


# Sites the Tracker marks "Dismantled/Locked" (COA Info). A grid counts only when at least one of its
# sites is not dismantled: C1007 and C1009 hold one dismantled site each, so Central has 47 grids,
# the same number as the Grid Excellence module and the workbook's Central Database sheet.
DISMANTLED = "Dismantled/Locked"


def counted_grids(sites):
    """Number of working grids among a Site queryset."""
    return sites.exclude(coa_info=DISMANTLED).order_by().values("grid").distinct().count()
