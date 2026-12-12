"""Tracker sheet -> geo + Site master + SiteKPIMonthly facts.

The sheet is "wide": one column per KPI per month. We unpivot it into
(site, kpi, month, value) rows. Column -> KPI mapping comes from the KPI
table (source_group / source_tag) so new KPIs need no code change.
"""
import logging

from django.db import transaction
from django.utils import timezone

from standing.core.models import District, Grid, Region, SubRegion
from standing.kpis.models import KPI, SiteKPIMonthly
from standing.network.models import Site

from .readers import month_from_header, norm, to_date, to_float, to_int, to_text

log = logging.getLogger(__name__)

TRACKER_SHEET = "Tracker"

# normalised header -> (Site field, converter)
ATTR_COLUMNS = {
    "site": ("site_id", to_int),
    "classification": ("classification", to_text),
    "revenue group": ("revenue_group", to_text),
    "dg status": ("dg_status", to_text),
    "bb type": ("bb_type", to_text),
    "li cap ah": ("li_cap_ah", to_float),
    "li bb date/yr": ("li_bb_date", to_date),
    "hub / single": ("hub_type", to_text),
    "dep": ("dependency", to_int),
    "coa info": ("coa_info", to_text),
    "site onair date": ("onair_date", to_date),
    "5g onair date": ("onair_5g_date", to_date),
    "tech": ("technology", to_text),
    "avg load (a) on site": ("avg_load_a", to_float),
    "mx load (a) on site": ("max_load_a", to_float),
    "site type": ("site_type", to_text),
    "sharing status": ("sharing_status", to_text),
    "operator": ("operator", to_text),
    "power sharing with omo/b2s": ("power_sharing", to_text),
    "sharing model": ("sharing_model", to_text),
    "tower type": ("tower_type", to_text),
    "terrain": ("terrain", to_text),
    "city": ("city", to_text),
    "latitude": ("latitude", to_float),
    "longitude": ("longitude", to_float),
    "single city": ("single_city", lambda v: to_text(v).lower() in {"yes", "y", "1", "true"}),
    "solar status": ("solar_status", to_text),
    "solar dep date": ("solar_dep_date", to_date),
    "li bb categorization": ("li_bb_category", to_text),
    "battery bank aging": ("bb_aging", to_text),
    "y26 bb deployment milestone": ("bb_milestone_y26", to_text),
    "8t8r/mimo expansions y24": ("mimo_y24", to_text),
    "8t8r/mimo expansions y25": ("mimo_y25", to_text),
    "address": ("address", to_text),
    "txn method": ("txn_method", to_text),
    "rf heights": ("rf_height", to_text),
}
PREFIX_COLUMNS = {"mx load (kw)": ("max_load_kw", to_float)}
GEO_COLUMNS = {"region", "sub-region", "grid", "district"}

TEXT_LIMITS = {f.name: f.max_length for f in Site._meta.fields if getattr(f, "max_length", None)}


class TrackerError(Exception):
    pass


def _find_header(rows):
    for i, r in enumerate(rows[:25]):
        if r and norm(r[0]) == "site":
            return i
    raise TrackerError("Header row not found: expected a row whose first cell is 'Site'.")


def _group_labels(rows, header_idx, width):
    """For each column, the nearest non-empty label above the header row."""
    labels = [""] * width
    for c in range(width):
        for r in range(header_idx - 1, -1, -1):
            row = rows[r]
            if c < len(row) and row[c] not in (None, "") and isinstance(row[c], str):
                labels[c] = norm(row[c])
                break
    return labels


def build_column_plan(rows):
    header_idx = _find_header(rows)
    header = rows[header_idx]
    width = len(header)
    groups = _group_labels(rows, header_idx, width)

    kpis = list(KPI.objects.filter(is_active=True))
    by_group, by_tag = {}, {}
    for k in kpis:
        for g in filter(None, (norm(x) for x in k.source_group.split(","))):
            by_group[g] = k
        if k.source_tag:
            by_tag[norm(k.source_tag)] = k

    attr_cols, geo_cols, kpi_cols, unknown = {}, {}, [], []
    for c, h in enumerate(header):
        hn = norm(h)
        if hn in ATTR_COLUMNS:
            attr_cols.setdefault(c, ATTR_COLUMNS[hn])
            continue
        if hn in GEO_COLUMNS:
            geo_cols[hn] = c
            continue
        prefix = next((p for p in PREFIX_COLUMNS if hn.startswith(p)), None)
        if prefix:
            attr_cols[c] = PREFIX_COLUMNS[prefix]
            continue
        month, tag = month_from_header(h)
        if month:
            kpi = None
            if tag:
                tag_n = norm(tag)
                kpi = by_tag.get(tag_n) or next((k for t, k in by_tag.items() if tag_n.startswith(t)), None)
            elif groups[c]:
                kpi = by_group.get(groups[c])
            if kpi:
                kpi_cols.append((c, kpi, month))
                continue
        if hn:
            unknown.append(str(h))
    if "grid" not in geo_cols:
        raise TrackerError("'Grid' column not found in Tracker header.")
    return header_idx, attr_cols, geo_cols, kpi_cols, unknown


class GeoCache:
    def __init__(self):
        self.regions = {r.name: r for r in Region.objects.all()}
        self.subs = {s.name: s for s in SubRegion.objects.all()}
        self.grids = {g.code: g for g in Grid.objects.all()}
        self.districts = {d.name: d for d in District.objects.all()}

    def region(self, name):
        if not name:
            return None
        if name not in self.regions:
            self.regions[name] = Region.objects.create(name=name)
        return self.regions[name]

    def sub_region(self, name, region):
        if not name:
            return None
        s = self.subs.get(name)
        if s is None:
            s = self.subs[name] = SubRegion.objects.create(name=name, region=region)
        elif region and s.region_id != region.id:
            s.region = region
            s.save(update_fields=["region", "updated_at"])
        return s

    def grid(self, code, sub):
        if not code:
            return None
        g = self.grids.get(code)
        if g is None:
            g = self.grids[code] = Grid.objects.create(code=code, sub_region=sub)
        elif sub and g.sub_region_id != sub.id:
            g.sub_region = sub
            g.save(update_fields=["sub_region", "updated_at"])
        return g

    def district(self, name):
        if not name:
            return None
        if name not in self.districts:
            self.districts[name] = District.objects.create(name=name)
        return self.districts[name]


def import_tracker(rows, batch, progress=lambda pct, msg: None, deactivate_missing=True):
    header_idx, attr_cols, geo_cols, kpi_cols, unknown = build_column_plan(rows)
    data_rows = [r for r in rows[header_idx + 1:] if r and to_int(r[0])]
    if not data_rows:
        raise TrackerError("Tracker has no site rows.")
    progress(5, f"{len(data_rows):,} site rows, {len(kpi_cols)} KPI-month columns found")

    def cell(r, c):
        return r[c] if c is not None and c < len(r) else None

    # ---- geo + sites
    geo = GeoCache()
    sites, seen = [], set()
    with transaction.atomic():
        for r in data_rows:
            sid = to_int(r[0])
            if sid in seen:
                continue
            seen.add(sid)
            region = geo.region(to_text(cell(r, geo_cols.get("region"))))
            sub = geo.sub_region(to_text(cell(r, geo_cols.get("sub-region"))), region)
            grid = geo.grid(to_text(cell(r, geo_cols.get("grid"))), sub)
            district = geo.district(to_text(cell(r, geo_cols.get("district"))))
            obj = Site(site_id=sid, grid=grid, district=district, is_active=True, last_batch=batch)
            for c, (field, conv) in attr_cols.items():
                if field == "site_id":
                    continue
                val = conv(cell(r, c))
                if isinstance(val, str) and field in TEXT_LIMITS:
                    val = val[: TEXT_LIMITS[field]]
                setattr(obj, field, val)
            sites.append(obj)
        update_fields = sorted({f for f, _ in attr_cols.values() if f != "site_id"} | {"grid", "district", "is_active", "last_batch", "updated_at"})
        now = timezone.now()
        for s in sites:
            s.created_at = s.updated_at = now
        Site.objects.bulk_create(sites, batch_size=500, update_conflicts=True, unique_fields=["site_id"], update_fields=update_fields)
        deactivated = 0
        if deactivate_missing:
            deactivated = Site.objects.filter(is_active=True).exclude(site_id__in=seen).update(is_active=False)
    progress(20, f"{len(sites):,} sites saved ({deactivated} marked inactive)")

    # ---- KPI facts: replace (kpi, month) slices present in the file
    pk_by_site = dict(Site.objects.filter(site_id__in=seen).values_list("site_id", "pk"))
    by_kpi = {}
    for c, kpi, month in kpi_cols:
        by_kpi.setdefault(kpi, []).append((c, month))

    total_facts, per_kpi = 0, {}
    for i, (kpi, cols) in enumerate(sorted(by_kpi.items(), key=lambda x: x[0].sort_order)):
        months = sorted({m for _, m in cols})
        facts = []
        for r in data_rows:
            spk = pk_by_site.get(to_int(r[0]))
            if not spk:
                continue
            for c, month in cols:
                v = to_float(cell(r, c))
                if v is not None:
                    facts.append(SiteKPIMonthly(site_id=spk, kpi=kpi, month=month, value=v, batch=batch))
        # duplicate (site, month) columns: keep the last one
        dedup = {(f.site_id, f.month): f for f in facts}
        with transaction.atomic():
            SiteKPIMonthly.objects.filter(kpi=kpi, month__in=months).delete()
            SiteKPIMonthly.objects.bulk_create(dedup.values(), batch_size=4000)
        per_kpi[kpi.code] = {"rows": len(dedup), "months": [m.isoformat() for m in months]}
        total_facts += len(dedup)
        progress(20 + int(65 * (i + 1) / max(len(by_kpi), 1)), f"{kpi.name}: {len(dedup):,} values ({len(months)} months)")

    return {
        "sites": len(sites),
        "deactivated": deactivated,
        "kpi_values": total_facts,
        "kpis": per_kpi,
        "unmapped_columns": unknown,
    }
