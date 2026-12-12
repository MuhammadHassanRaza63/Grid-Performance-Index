"""KPI analytics used by the dashboard, grids page and site pages.

Definitions (documented on the dashboard too):
* Last month = latest month that has data for that KPI.
* Last Q     = the 3 months ending at last month.
* YTD        = January of last month's year up to last month.
* Value      = average of all site-month values in the period (avg KPIs),
               or average monthly total (sum KPIs).
"""
from collections import defaultdict
from datetime import date

from django.core.cache import cache
from django.db.models import Count, Max, Sum

from standing.ingestion.models import ImportBatch

from .models import KPI, KPIBand, KPIThreshold, SiteKPIMonthly

GROUPS = ["Platinum+", "PGS", "SB"]
DEFAULT_BASE = {"Platinum+": 98.0, "PGS": 98.0, "SB": 95.0}


def add_months(d, n):
    y, m = divmod(d.year * 12 + d.month - 1 + n, 12)
    return date(y, m + 1, 1)


def month_range(start, end):
    out, d = [], start
    while d <= end:
        out.append(d)
        d = add_months(d, 1)
    return out


def data_version():
    v = cache.get("data_version")
    if v is None:
        last = ImportBatch.objects.filter(status=ImportBatch.SUCCESS).aggregate(m=Max("finished_at"))["m"]
        v = last.isoformat() if last else "0"
        cache.set("data_version", v, 300)
    return v


def kpi_catalog():
    key = f"kpi_catalog|{data_version()}"
    cat = cache.get(key)
    if cat is None:
        latest = dict(SiteKPIMonthly.objects.values("kpi_id").annotate(m=Max("month")).values_list("kpi_id", "m"))
        thresholds = defaultdict(dict)
        for t in KPIThreshold.objects.all():
            thresholds[t.kpi_id][t.revenue_group] = {"base": t.base, "target": t.target, "stretch": t.stretch}
        bands = defaultdict(list)
        for b in KPIBand.objects.order_by("sort_order", "min_value"):
            bands[b.kpi_id].append({"label": b.label, "min": b.min_value, "max": b.max_value, "color": b.color})
        cat = [
            {
                "id": k.id, "code": k.code, "name": k.name, "short": k.short_name or k.name, "unit": k.unit, "icon": k.icon,
                "agg": k.aggregation, "higher_is_better": k.higher_is_better, "decimals": k.decimals,
                "on_dashboard": k.on_dashboard, "latest": latest.get(k.id), "thresholds": thresholds.get(k.id, {}),
                "bands": bands.get(k.id, []),
            }
            for k in KPI.objects.filter(is_active=True).order_by("sort_order", "code")
        ]
        cache.set(key, cat, 3600)
    return cat


def _combine(cells, months, agg):
    """cells: {month: (sum, n)} -> period value."""
    s = sum(cells[m][0] for m in months if m in cells)
    n = sum(cells[m][1] for m in months if m in cells)
    if not n:
        return None, 0
    if agg == KPI.SUM:
        present = sum(1 for m in months if m in cells)
        return s / present, n
    return s / n, n


def kpi_insights(site_q, trend_months=14):
    """Per KPI: periods x groups + monthly trend, for sites matching site_q."""
    cat = [k for k in kpi_catalog() if k["latest"]]
    if not cat:
        return []
    global_start = min(add_months(k["latest"], -(trend_months - 1)) for k in cat)
    global_start = min(global_start, min(date(k["latest"].year, 1, 1) for k in cat))
    rows = SiteKPIMonthly.objects.filter(kpi_id__in=[k["id"] for k in cat], month__gte=global_start)
    if site_q is not None:  # site_q must use the "site__" prefix
        rows = rows.filter(site_q)
    rows = rows.values("kpi_id", "month", "site__revenue_group").annotate(s=Sum("value"), n=Count("id"))

    cells = defaultdict(lambda: defaultdict(dict))  # kpi -> group -> month -> (s, n)
    for r in rows:
        grp = r["site__revenue_group"] or "Other"
        cells[r["kpi_id"]][grp][r["month"]] = (r["s"], r["n"])
        allc = cells[r["kpi_id"]]["All"].get(r["month"], (0.0, 0))
        cells[r["kpi_id"]]["All"][r["month"]] = (allc[0] + r["s"], allc[1] + r["n"])

    out = []
    for k in cat:
        L = k["latest"]
        periods = {
            "ytd": month_range(date(L.year, 1, 1), L),
            "last_q": month_range(add_months(L, -2), L),
            "last_month": [L],
            "prev_month": [add_months(L, -1)],
        }
        trend = month_range(add_months(L, -(trend_months - 1)), L)
        kc = cells.get(k["id"], {})
        groups = {}
        for g in GROUPS + ["All"]:
            gc = kc.get(g, {})
            groups[g] = {p: _combine(gc, ms, k["agg"])[0] for p, ms in periods.items()}
            groups[g]["sites"] = gc.get(L, (0, 0))[1]
            groups[g]["trend"] = [_combine(gc, [m], k["agg"])[0] for m in trend]
        out.append({
            **{x: k[x] for x in ("code", "name", "short", "unit", "icon", "agg", "higher_is_better", "decimals", "on_dashboard", "thresholds", "bands")},
            "latest": L.isoformat(),
            "periods": {p: [m.isoformat() for m in (ms[0], ms[-1])] for p, ms in periods.items()},
            "trend_months": [m.isoformat() for m in trend],
            "groups": groups,
        })
    return out


def latest_values(site_ids, codes):
    """{site_pk: {code: value}} at each KPI's latest month."""
    cat = {k["code"]: k for k in kpi_catalog()}
    out = defaultdict(dict)
    for code in codes:
        k = cat.get(code)
        if not k or not k["latest"]:
            continue
        for sid, v in SiteKPIMonthly.objects.filter(kpi_id=k["id"], month=k["latest"], site_id__in=site_ids).values_list("site_id", "value"):
            out[sid][code] = v
    return out


def chronic_site_ids(site_q=None, months=3, kpi_code="cell_avail"):
    """Sites below their revenue-group base target for `months` consecutive months (latest)."""
    cat = {k["code"]: k for k in kpi_catalog()}
    k = cat.get(kpi_code)
    if not k or not k["latest"]:
        return set()
    key = f"chronic|{kpi_code}|{months}|{data_version()}"
    allc = cache.get(key)
    if allc is None:
        base = {**DEFAULT_BASE, **{g: t["base"] for g, t in k["thresholds"].items() if t.get("base") is not None}}
        start = add_months(k["latest"], -(months - 1))
        counts = defaultdict(int)
        qs = SiteKPIMonthly.objects.filter(kpi_id=k["id"], month__gte=start, month__lte=k["latest"]).values_list(
            "site_id", "site__revenue_group", "value")
        for sid, grp, v in qs:
            b = base.get(grp)
            if b is not None and v < b:
                counts[sid] += 1
        allc = {sid for sid, c in counts.items() if c >= months}
        cache.set(key, allc, 3600)
    if site_q is None:
        return allc
    from standing.network.models import Site

    return allc & set(Site.objects.filter(site_q).values_list("pk", flat=True))
