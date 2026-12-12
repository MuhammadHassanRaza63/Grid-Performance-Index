"""Row-level data access + request filters, shared by pages, API and exports."""
from django.db.models import Q

from .models import UserScope

BLANK = "__blank__"

# Site fields that can be filtered with ?field=value from any page.
SITE_FILTER_FIELDS = [
    "classification", "revenue_group", "coa_info", "terrain", "site_type", "tower_type", "hub_type",
    "technology", "txn_method", "sharing_status", "operator", "sharing_model", "dg_status", "bb_type",
    "li_bb_category", "bb_aging", "solar_status", "bb_milestone_y26", "city",
]


def user_scope_q(user, prefix=""):
    """Q object restricting Site rows (optionally through a relation prefix) to the user's scope."""
    if user is None or user.is_superuser:
        return Q()
    try:
        scope = user.scope
    except UserScope.DoesNotExist:
        return Q()
    if scope.all_access:
        return Q()
    grid_ids = list(scope.grids.values_list("id", flat=True))
    sub_ids = list(scope.sub_regions.values_list("id", flat=True))
    if grid_ids:
        return Q(**{f"{prefix}grid_id__in": grid_ids})
    if sub_ids:
        return Q(**{f"{prefix}grid__sub_region_id__in": sub_ids})
    return Q(**{f"{prefix}pk__in": []})


def request_site_q(params, prefix=""):
    """Q from querystring filters (sub_region, grid, region, any SITE_FILTER_FIELDS)."""
    q = Q()
    if v := params.get("region"):
        q &= Q(**{f"{prefix}grid__sub_region__region__name": v})
    if v := params.get("sub_region"):
        q &= Q(**{f"{prefix}grid__sub_region__name": v})
    if v := params.get("grid"):
        q &= Q(**{f"{prefix}grid__code": v})
    if v := params.get("district"):
        q &= Q(**{f"{prefix}district__name": v})
    for field in SITE_FILTER_FIELDS:
        v = params.get(field)
        if v is None or v == "":
            continue
        if v == BLANK:
            q &= Q(**{f"{prefix}{field}": ""})
        elif "," in v:  # several values, e.g. classification=Silver,Bronze,LRS
            q &= Q(**{f"{prefix}{field}__in": [x.strip() for x in v.split(",") if x.strip()]})
        else:
            q &= Q(**{f"{prefix}{field}": v})
    return q


def scoped_q(request, prefix="", include_inactive=False):
    q = user_scope_q(request.user, prefix) & request_site_q(request.GET, prefix)
    if not include_inactive:
        q &= Q(**{f"{prefix}is_active": True})
    return q


def scope_cache_key(request, extra=""):
    """Cache key that changes with user scope and filters."""
    user = request.user
    scope_part = "all"
    if not user.is_superuser:
        try:
            s = user.scope
            if not s.all_access:
                scope_part = "g" + ",".join(map(str, s.grids.values_list("id", flat=True))) + "s" + ",".join(
                    map(str, s.sub_regions.values_list("id", flat=True)))
        except UserScope.DoesNotExist:
            pass
    params = "&".join(f"{k}={request.GET.get(k)}" for k in sorted(request.GET.keys()))
    return f"{extra}|{scope_part}|{params}"
