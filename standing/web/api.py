"""JSON API consumed by the HTML/JS frontend. All endpoints honour user scope."""
import csv
from collections import defaultdict
from datetime import date

from django.core.cache import cache
from django.core.paginator import Paginator
from django.db.models import Avg, Count, F, OuterRef, Q, Subquery
from django.http import Http404, HttpResponseBadRequest, JsonResponse, StreamingHttpResponse
from django.utils import timezone
from django.views.decorators.http import require_GET

from standing.core.models import Grid
from standing.core.scope import BLANK, SITE_FILTER_FIELDS, scope_cache_key, scoped_q, user_scope_q
from standing.ingestion.models import ImportBatch
from standing.kpis.models import SiteKPIMonthly
from standing.kpis.services import GROUPS, add_months, chronic_site_ids, data_version, kpi_catalog, kpi_insights, month_range
from standing.network.models import DISMANTLED, Site, counted_grids
from standing.core.models import UserScope
from standing.opex.models import FuelCPMonthly, FuelCPSummary, METRICS, SEGMENT_CHOICES
from standing.opex.readers import AREA_ORDER
from standing.ops.models import Issue, IssueType

# Site classification blocks as on the Excel "Central Database" sheet.
# LRS sits under SB with the same logic as Bronze.
CLASSIFICATION_GROUPS = [
    ("PGS", ["P+", "Platinum", "Gold", "Strategic"]),
    ("SB", ["Silver", "Bronze", "LRS"]),
]
ORDER = {
    "classification": [c for _, classes in CLASSIFICATION_GROUPS for c in classes],
    "revenue_group": GROUPS,
}


def _classification_groups(items):
    """Split classification items into the PGS / SB blocks (+ Other for unknown values)."""
    by_value = {i["value"]: i for i in items}
    out, used = [], set()
    for name, classes in CLASSIFICATION_GROUPS:
        rows = [by_value.get(c, {"value": c, "label": c, "count": 0}) for c in classes]
        used.update(classes)
        out.append({"name": name, "total": sum(r["count"] for r in rows), "items": rows})
    rest = [i for i in items if i["value"] not in used]
    if rest:
        out.append({"name": "Other", "total": sum(r["count"] for r in rest), "items": rest})
    return out
BREAKDOWNS = [
    ("classification", "Site classification", "Unclassified"),
    ("sharing_status", "Sharing status", "Not set"),
    ("site_type", "Site type", "Not set"),
    ("tower_type", "Tower type", "Not set"),
    ("terrain", "Terrain", "Not set"),
    ("bb_type", "Battery bank type", "Not set"),
    ("li_bb_category", "Li-ion BB capacity", "Not Li-ion"),
    ("bb_aging", "Battery bank aging", "Not set"),
    ("hub_type", "HUB / single", "Not set"),
    ("dg_status", "DG status", "No DG"),
    ("solar_status", "Solar status", "No solar"),
    ("coa_info", "Rollout / COA", "Existing site"),
    ("technology", "Technology", "Not set"),
    ("txn_method", "Transmission", "Not set"),
    ("sharing_model", "Sharing model", "Not shared"),
    ("bb_milestone_y26", "Y26 BB deployment", "Not in plan"),
]
LIST_KPIS = ["cell_avail", "ls_hours", "voice_erl", "data_gb", "revenue"]
SORTABLE = {"site_id", "classification", "revenue_group", "grid__code", "grid__sub_region__name", "district__name", "city",
            "hub_type", "dg_status", "bb_type", "terrain", "tower_type", "onair_date"}


def ok(data, status=200):
    return JsonResponse(data, status=status, safe=not isinstance(data, list), json_dumps_params={"separators": (",", ":")})


def _ordered(field, items):
    order = ORDER.get(field)
    if order:
        rank = {v: i for i, v in enumerate(order)}
        return sorted(items, key=lambda x: (rank.get(x["value"], 99), -x["count"]))
    return sorted(items, key=lambda x: (x["value"] == BLANK, -x["count"], str(x["value"])))


def _catalog_map():
    return {k["code"]: k for k in kpi_catalog()}


def _last_import():
    b = ImportBatch.objects.filter(status=ImportBatch.SUCCESS).order_by("-finished_at").first()
    return {"id": b.id, "file": b.file_name, "at": b.finished_at} if b else None


# --------------------------------------------------------------- filters
@require_GET
def filters(request):
    key = "filters|" + scope_cache_key(request) + "|" + data_version()
    data = cache.get(key)
    if data is None:
        base = Site.objects.filter(user_scope_q(request.user), is_active=True)
        grid_ids = set(base.order_by().values_list("grid_id", flat=True).distinct())
        subs = defaultdict(list)
        for g in Grid.objects.filter(id__in=grid_ids).select_related("sub_region__region"):
            subs[g.sub_region].append(g.code)
        dims = {}
        for f in SITE_FILTER_FIELDS:
            if f == "city":
                continue
            vals = [v for v in base.order_by().values_list(f, flat=True).distinct() if v]
            items = _ordered(f, [{"value": v, "count": 0} for v in vals])
            dims[f] = [i["value"] for i in items]
        data = {
            "regions": sorted({s.region.name for s in subs if s and s.region}),
            "sub_regions": [
                {"name": s.name, "region": s.region.name if s.region else "", "grids": sorted(g)}
                for s, g in sorted(subs.items(), key=lambda x: x[0].name if x[0] else "")
                if s
            ],
            "dims": dims,
            "kpis": kpi_catalog(),
            "issue_types": [{"value": v, "label": l} for v, l in IssueType.choices],
        }
        cache.set(key, data, 3600)
    return ok(data)


# --------------------------------------------------------------- dashboard
@require_GET
def dashboard(request):
    key = "dash|" + scope_cache_key(request) + "|" + data_version()
    data = cache.get(key)
    if data is None:
        q = scoped_q(request)
        sites = Site.objects.filter(q)
        total = sites.count()
        by_sub = list(
            sites.values("grid__sub_region__name", "grid__sub_region__region__name").annotate(n=Count("id")).order_by("grid__sub_region__name")
        )
        by_group = dict(sites.values_list("revenue_group").annotate(n=Count("id")))
        breakdowns = []
        for field, label, blank in BREAKDOWNS:
            items = [
                {"value": r[field] or BLANK, "label": r[field] or blank, "count": r["n"]}
                for r in sites.values(field).annotate(n=Count("id"))
            ]
            entry = {"field": field, "label": label, "items": _ordered(field, items)}
            if field == "classification":
                entry["groups"] = _classification_groups(entry["items"])
            breakdowns.append(entry)
        fq = scoped_q(request, prefix="site__")
        chronic = chronic_site_ids(q)
        open_issues = Issue.objects.filter(is_open=True, site__in=sites).count()
        data = {
            "summary": {
                "sites": total,
                "core_locations": sites.filter(hub_type="Core Location").count(),
                "grids": counted_grids(sites),
                "districts": sites.order_by().values("district").distinct().count(),
                "cities": sites.exclude(city="").order_by().values("city").distinct().count(),
                "chronic": len(chronic),
                "open_issues": open_issues,
                "groups": [{"name": g, "count": by_group.get(g, 0)} for g in GROUPS],
                "sub_regions": [
                    {"name": r["grid__sub_region__name"] or "Unassigned", "region": r["grid__sub_region__region__name"] or "", "count": r["n"]}
                    for r in by_sub
                ],
            },
            "breakdowns": breakdowns,
            "kpis": kpi_insights(fq),
            "last_import": _last_import(),
        }
        cache.set(key, data, 3600)
    return ok(data)


# --------------------------------------------------------------- sites
def _site_queryset(request):
    qs = Site.objects.filter(scoped_q(request, include_inactive=request.GET.get("inactive") == "1"))
    term = (request.GET.get("q") or "").strip()
    if term:
        cond = Q(city__icontains=term) | Q(address__icontains=term) | Q(grid__code__iexact=term) | Q(operator__icontains=term)
        if term.isdigit():
            cond |= Q(site_id=int(term))
        qs = qs.filter(cond)
    if request.GET.get("chronic") == "1":
        qs = qs.filter(pk__in=chronic_site_ids())
    if v := request.GET.get("has_issue"):
        qs = qs.filter(issues__is_open=True, **({"issues__issue_type": v} if v != "any" else {})).distinct()
    return qs


def _annotate_kpis(qs, codes):
    cat = _catalog_map()
    ann = {}
    for code in codes:
        k = cat.get(code)
        if k and k["latest"]:
            ann[f"k_{code}"] = Subquery(
                SiteKPIMonthly.objects.filter(site=OuterRef("pk"), kpi_id=k["id"], month=k["latest"]).values("value")[:1]
            )
    return qs.annotate(**ann)


def _site_row(s, codes):
    return {
        "site_id": s.site_id, "classification": s.classification, "revenue_group": s.revenue_group,
        "region": s.grid.sub_region.region.name if s.grid and s.grid.sub_region and s.grid.sub_region.region else "",
        "sub_region": s.grid.sub_region.name if s.grid and s.grid.sub_region else "", "grid": s.grid.code if s.grid else "",
        "district": s.district.name if s.district else "", "city": s.city, "hub_type": s.hub_type, "dg_status": s.dg_status,
        "bb_type": s.bb_type, "terrain": s.terrain, "tower_type": s.tower_type, "is_active": s.is_active,
        "kpis": {c: getattr(s, f"k_{c}", None) for c in codes},
    }


@require_GET
def sites(request):
    qs = _site_queryset(request).select_related("grid__sub_region__region", "district")
    if request.GET.get("format") == "csv":
        return _sites_csv(qs)
    sort = request.GET.get("sort") or "site_id"
    desc = sort.startswith("-")
    field = sort.lstrip("-")
    total = qs.count()
    qs = _annotate_kpis(qs, LIST_KPIS)
    if field.startswith("k_") and field[2:] in LIST_KPIS:
        qs = qs.order_by(F(field).desc(nulls_last=True) if desc else F(field).asc(nulls_last=True), "site_id")
    elif field in SORTABLE:
        qs = qs.order_by(f"-{field}" if desc else field, "site_id")
    else:
        qs = qs.order_by("site_id")
    try:
        size = max(10, min(int(request.GET.get("page_size", 50)), 200))
        page_no = max(1, int(request.GET.get("page", 1)))
    except ValueError:
        return HttpResponseBadRequest("bad paging")
    pager = Paginator(qs, size)
    page = pager.get_page(page_no)
    return ok({
        "count": total, "page": page.number, "pages": pager.num_pages, "page_size": size,
        "kpis": [{k: c[k] for k in ("code", "short", "unit", "icon", "decimals", "latest", "higher_is_better", "thresholds")} for c in kpi_catalog() if c["code"] in LIST_KPIS],
        "results": [_site_row(s, LIST_KPIS) for s in page.object_list],
    })


class _Echo:
    def write(self, value):
        return value


def _sites_csv(qs):
    cat = kpi_catalog()
    codes = [k["code"] for k in cat if k["latest"]]
    fields = [f.name for f in Site._meta.fields if f.name not in {"id", "grid", "district", "last_batch", "created_at", "updated_at"}]
    qs = _annotate_kpis(qs, codes).order_by("site_id")
    writer = csv.writer(_Echo())

    def rows():
        yield "﻿" + writer.writerow(["sub_region", "grid", "district"] + fields + [f"{k['short']} ({date.fromisoformat(str(k['latest'])):%b-%y})" for k in cat if k["latest"]])
        for s in qs.iterator(chunk_size=1000):
            yield writer.writerow(
                [s.grid.sub_region.name if s.grid and s.grid.sub_region else "", s.grid.code if s.grid else "", s.district.name if s.district else ""]
                + [getattr(s, f) if getattr(s, f) is not None else "" for f in fields]
                + [getattr(s, f"k_{c}") if getattr(s, f"k_{c}") is not None else "" for c in codes]
            )

    resp = StreamingHttpResponse(rows(), content_type="text/csv; charset=utf-8")
    resp["Content-Disposition"] = f'attachment; filename="sites_{timezone.now():%Y%m%d}.csv"'
    return resp


def _group_monthly_avg(revenue_group):
    key = f"grp_avg|{revenue_group}|{data_version()}"
    data = cache.get(key)
    if data is None:
        data = defaultdict(dict)
        for r in (SiteKPIMonthly.objects.filter(site__revenue_group=revenue_group, site__is_active=True)
                  .values("kpi_id", "month").annotate(a=Avg("value"))):
            data[r["kpi_id"]][r["month"].isoformat()] = r["a"]
        data = dict(data)
        cache.set(key, data, 3600)
    return data


SITE_SECTIONS = [
    ("Classification", ["classification", "revenue_group", "coa_info", "is_active"]),
    ("Location", ["city", "single_city", "terrain", "latitude", "longitude", "address"]),
    ("Infrastructure", ["site_type", "tower_type", "hub_type", "dependency", "technology", "txn_method", "rf_height", "onair_date", "onair_5g_date"]),
    ("Sharing", ["sharing_status", "operator", "sharing_model", "power_sharing"]),
    ("Power", ["dg_status", "bb_type", "li_cap_ah", "li_bb_date", "li_bb_category", "bb_aging", "solar_status", "solar_dep_date", "avg_load_a", "max_load_a", "max_load_kw"]),
    ("Programs", ["bb_milestone_y26", "mimo_y24", "mimo_y25"]),
]


@require_GET
def site_detail(request, site_id):
    s = Site.objects.filter(user_scope_q(request.user)).select_related("grid__sub_region__region", "district").filter(site_id=site_id).first()
    if not s:
        raise Http404("Site not found or outside your scope")
    sections = []
    for title, fields in SITE_SECTIONS:
        items = []
        for f in fields:
            fld = Site._meta.get_field(f)
            v = getattr(s, f)
            label = str(fld.verbose_name)
            items.append({"field": f, "label": label[:1].upper() + label[1:], "value": v})
        sections.append({"title": title, "items": items})
    grp_avg = _group_monthly_avg(s.revenue_group)
    values = defaultdict(dict)
    for kpi_id, m, v in SiteKPIMonthly.objects.filter(site=s).values_list("kpi_id", "month", "value"):
        values[kpi_id][m.isoformat()] = v
    kpis = []
    for k in kpi_catalog():
        sv = values.get(k["id"], {})
        if not sv:
            continue
        months = sorted(set(sv) | set(grp_avg.get(k["id"], {})))
        months = [m for m in months if m >= min(sv)]
        kpis.append({
            **{x: k[x] for x in ("code", "name", "short", "unit", "icon", "decimals", "higher_is_better", "thresholds")},
            "months": months, "site": [sv.get(m) for m in months], "group": [grp_avg.get(k["id"], {}).get(m) for m in months],
            "latest": sv.get(max(sv)), "latest_month": max(sv),
        })
    issues = [_issue_row(i) for i in s.issues.select_related("grid", "sub_region").order_by("-is_open", "-occurred_at")[:200]]
    return ok({
        "site_id": s.site_id, "classification": s.classification, "revenue_group": s.revenue_group,
        "region": s.grid.sub_region.region.name if s.grid and s.grid.sub_region and s.grid.sub_region.region else "",
        "sub_region": s.grid.sub_region.name if s.grid and s.grid.sub_region else "", "grid": s.grid.code if s.grid else "",
        "district": s.district.name if s.district else "", "city": s.city, "latitude": s.latitude, "longitude": s.longitude,
        "is_active": s.is_active, "chronic": s.pk in chronic_site_ids(), "sections": sections, "kpis": kpis, "issues": issues,
    })


# --------------------------------------------------------------- grids
GRID_KPIS = ["cell_avail", "ls_hours", "voice_erl", "data_gb", "revenue", "fuel_ltrs", "units_kwh"]


@require_GET
def grids(request):
    key = "grids|" + scope_cache_key(request) + "|" + data_version()
    data = cache.get(key)
    if data is not None:
        return ok(data)
    q = scoped_q(request)
    fq = scoped_q(request, prefix="site__")
    cat = _catalog_map()
    rows = {}
    for r in Site.objects.filter(q).values("grid__code", "grid__sub_region__name", "revenue_group").annotate(n=Count("id")):
        g = rows.setdefault(r["grid__code"], {"grid": r["grid__code"], "sub_region": r["grid__sub_region__name"], "sites": 0,
                                              "groups": {x: 0 for x in GROUPS}, "kpis": {}, "prev": {}, "ytd": {}})
        g["sites"] += r["n"]
        if r["revenue_group"] in g["groups"]:
            g["groups"][r["revenue_group"]] += r["n"]
    kmeta = []
    for code in GRID_KPIS:
        k = cat.get(code)
        if not k or not k["latest"]:
            continue
        L = k["latest"]
        kmeta.append({x: k[x] for x in ("code", "short", "unit", "icon", "decimals", "higher_is_better", "latest", "thresholds")})
        base = SiteKPIMonthly.objects.filter(fq, kpi_id=k["id"])
        for label, months in (("kpis", [L]), ("prev", [add_months(L, -1)]), ("ytd", month_range(date(L.year, 1, 1), L))):
            if label == "ytd" and code != "cell_avail":
                continue
            for r in base.filter(month__in=months).values("site__grid__code").annotate(a=Avg("value")):
                if r["site__grid__code"] in rows:
                    rows[r["site__grid__code"]][label][code] = r["a"]
    chronic = chronic_site_ids(q)
    for gcode, n in Site.objects.filter(pk__in=chronic).values_list("grid__code").annotate(n=Count("id")):
        if gcode in rows:
            rows[gcode]["chronic"] = n
    for gcode, n in Issue.objects.filter(is_open=True, site__in=Site.objects.filter(q)).values_list("site__grid__code").annotate(n=Count("id")):
        if gcode in rows:
            rows[gcode]["open_issues"] = n
    # a grid whose sites are all Dismantled/Locked is not a working grid (47, as in Grid Excellence)
    live = set(Site.objects.filter(q).exclude(coa_info=DISMANTLED).values_list("grid__code", flat=True))
    out = sorted((g for g in rows.values() if g["grid"] in live), key=lambda g: -(g["kpis"].get("cell_avail") or 0))
    for i, g in enumerate(out, 1):
        g["rank"] = i
        g.setdefault("chronic", 0)
        g.setdefault("open_issues", 0)
    data = {"kpis": kmeta, "results": out}
    cache.set(key, data, 3600)
    return ok(data)


# --------------------------------------------------------------- Fuel & CP
@require_GET
def fuel_cp(request):
    scope_areas = None
    if not request.user.is_superuser:
        try:
            scope = request.user.scope
        except UserScope.DoesNotExist:
            scope = None
        if scope and not scope.all_access:
            if scope.grids.exists() or not scope.sub_regions.exists():
                return ok({"error": "Fuel & CP data is available only at national, regional, and sub-region levels."}, 403)
            scope_areas = list(scope.sub_regions.values_list("name", flat=True))

    segment = request.GET.get("segment", "combined")
    if segment not in {value for value, _ in SEGMENT_CHOICES}:
        return HttpResponseBadRequest("Unknown Fuel & CP segment.")
    metric = request.GET.get("metric", "fuel_ltrs_site")
    metric_fields = [field for field, _, _ in METRICS]
    if metric not in metric_fields:
        return HttpResponseBadRequest("Unknown Fuel & CP metric.")

    period = FuelCPSummary.objects.order_by("-period").values_list("period", flat=True).first()
    if period is None:
        return ok({
            "period": None, "areas": [], "monthly_areas": [], "summary": [],
            "trend": [], "trends": {field: [] for field in metric_fields},
            "impacts": {}, "selected_area": "",
        })

    summary_qs = FuelCPSummary.objects.filter(period=period, segment=segment)
    monthly_qs = FuelCPMonthly.objects.filter(segment=segment)
    if scope_areas is not None:
        summary_qs = summary_qs.filter(area__in=scope_areas)
        monthly_qs = monthly_qs.filter(area__in=scope_areas)

    area_names = set(summary_qs.values_list("area", flat=True)) | set(monthly_qs.values_list("area", flat=True))
    areas = sorted(area_names, key=lambda area: AREA_ORDER.index(area) if area in AREA_ORDER else len(AREA_ORDER))
    monthly_areas = sorted(set(monthly_qs.values_list("area", flat=True)), key=lambda area: AREA_ORDER.index(area) if area in AREA_ORDER else len(AREA_ORDER))

    requested_area = request.GET.get("area", "").strip()
    if requested_area and requested_area not in areas:
        if scope_areas is not None and requested_area not in scope_areas:
            return ok({"error": "The requested Fuel & CP area is outside your data scope."}, 403)
        return HttpResponseBadRequest("Unknown Fuel & CP area.")
    selected_area = requested_area or ("Central" if "Central" in areas else (monthly_areas[0] if monthly_areas else (areas[0] if areas else "")))
    trend = []
    trends = {field: [] for field in metric_fields}
    impacts = {}
    if selected_area:
        trend = [
            {"month": month.isoformat(), "value": float(value) if value is not None else None}
            for month, value in monthly_qs.filter(area=selected_area).order_by("month").values_list("month", metric)
        ]
        monthly_rows = list(monthly_qs.filter(
            area=selected_area, month__year=period.year, month__month__lte=11, month__lte=period,
        ).order_by("month").values("month", *metric_fields))
        trends = {
            field: [
                {"month": row["month"].isoformat(), "value": float(row[field]) if row[field] is not None else None}
                for row in monthly_rows
            ]
            for field in metric_fields
        }
        current_month = date(period.year, period.month, 1)
        previous_month = date(period.year - 1, 12, 1) if period.month == 1 else date(period.year, period.month - 1, 1)
        previous_year_month = date(period.year - 1, period.month, 1)
        comparison_rows = {
            row["month"]: row
            for row in monthly_qs.filter(
                area=selected_area,
                month__in=(current_month, previous_month, previous_year_month),
            ).values("month", *metric_fields)
        }
        current_values = comparison_rows.get(current_month, {})
        previous_values = comparison_rows.get(previous_month, {})
        previous_year_values = comparison_rows.get(previous_year_month, {})

        def percent_change(current, previous):
            if current is None or previous is None or previous == 0:
                return None
            return float((current - previous) / abs(previous) * 100)

        impacts = {
            field: {
                "yoy_pct": percent_change(current_values.get(field), previous_year_values.get(field)),
                "mom_pct": percent_change(current_values.get(field), previous_values.get(field)),
                "current_month": current_month.isoformat(),
                "previous_year_month": previous_year_month.isoformat(),
                "previous_month": previous_month.isoformat(),
            }
            for field in metric_fields
        }

    summary = []
    for row in summary_qs.order_by("area"):
        values = {}
        for field, _, _ in METRICS:
            values[field] = {}
            for key, value in (
                ("value", getattr(row, field)),
                ("pre", getattr(row, field + "_pre")),
                ("post", getattr(row, field + "_post")),
                ("delta_pct", getattr(row, field + "_delta_pct")),
            ):
                values[field][key] = None if value is None else float(value) * (100 if key == "delta_pct" else 1)
        summary.append({"area": row.area, "metrics": values})

    return ok({
        "period": period.isoformat(),
        "segment": segment,
        "metric": metric,
        "areas": areas,
        "monthly_areas": monthly_areas,
        "selected_area": selected_area,
        "summary": summary,
        "trend": trend,
        "trends": trends,
        "impacts": impacts,
    })


# --------------------------------------------------------------- issues
def _issue_row(i):
    return {
        "id": i.id, "type": i.issue_type, "type_label": i.get_issue_type_display(), "site_code": i.site_code,
        "sub_region": i.sub_region.name if i.sub_region else "", "grid": i.grid.code if i.grid else "",
        "reference": i.reference, "title": i.title, "category": i.category, "occurred_at": i.occurred_at,
        "aging_days": i.aging_days, "status": i.status, "is_open": i.is_open, "rca": i.rca, "action_plan": i.action_plan,
        "timeline": i.timeline, "edited_in_app": i.edited_in_app, "updated_at": i.updated_at,
    }


# --------------------------------------------------------------- cache warm-up
class _SystemUser:
    """Full-access pseudo user used only to pre-compute the unfiltered views."""

    is_superuser = True
    is_authenticated = True
    is_active = True


def warm_cache():
    """Pre-compute the heavy, unfiltered responses (called after each import)."""
    from django.test import RequestFactory

    rf = RequestFactory()
    for view, url in ((filters, "/api/filters/"), (dashboard, "/api/dashboard/"), (grids, "/api/grids/")):
        req = rf.get(url)
        req.user = _SystemUser()
        view(req)
