"""Geography hierarchy and user data-access scope.

Region (Central-A/B) -> SubRegion (Central-1..6) -> Grid (C1001 ...).
District is an independent administrative dimension.
"""
from django.conf import settings
from django.db import models


class TimeStamped(models.Model):
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class Region(TimeStamped):
    name = models.CharField(max_length=64, unique=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class SubRegion(TimeStamped):
    name = models.CharField(max_length=64, unique=True)
    region = models.ForeignKey(Region, on_delete=models.PROTECT, related_name="sub_regions", null=True, blank=True)

    class Meta:
        ordering = ["name"]
        verbose_name = "sub-region"

    def __str__(self):
        return self.name


class Grid(TimeStamped):
    code = models.CharField(max_length=32, unique=True)
    sub_region = models.ForeignKey(SubRegion, on_delete=models.PROTECT, related_name="grids", null=True, blank=True)

    class Meta:
        ordering = ["code"]

    def __str__(self):
        return self.code


class District(TimeStamped):
    name = models.CharField(max_length=96, unique=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class UserScope(models.Model):
    """Restricts what a user can see. No scope row (or all_access) = everything."""

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="scope")
    all_access = models.BooleanField(default=False, help_text="See every sub-region and grid.")
    sub_regions = models.ManyToManyField(SubRegion, blank=True)
    grids = models.ManyToManyField(Grid, blank=True, help_text="Optional: limit further to these grids.")

    def __str__(self):
        return f"Scope of {self.user}"
