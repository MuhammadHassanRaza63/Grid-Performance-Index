"""Operational tracker sheets -> Issue rows.

Each sheet has its own columns, so a small mapping says which header feeds
which Issue field. Every original column is also kept in Issue.attributes.
"""
import hashlib

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from standing.core.models import Grid, SubRegion
from standing.network.models import Site
from standing.ops.models import Issue, IssueType

from .readers import is_error, norm, to_date, to_datetime, to_float, to_int, to_text

CLOSED_WORDS = {"resolved", "closed", "done", "cleared", "ok to scratch", "operational", "rectified", "completed"}

COMMON = {"sub_region": ["subregion", "sub region", "sub-region", "region"], "grid": ["grid"]}

SHEETS = {
    "Down Cells": dict(type=IssueType.DOWN_CELL, site=["site id"], reference=["cell name"], title=["down technology"],
                       occurred=["occur time"], category=["fault type"], status=["status"],
                       rca=["feedback received from region"], timeline=["fault duration"]),
    "Zero Traffic": dict(type=IssueType.ZERO_TRAFFIC, site=["sid"], reference=["zero traffic cell"], title=["technology"],
                         status=["status"], rca=["detailed rca"], action_plan=["action plan"]),
    "VSWR": dict(type=IssueType.VSWR, site=["site"], reference=["ne name"], title=["alarm title"],
                 occurred=["occurrence notify time (nt)"], aging=["aging"], status=["status"], category=["issue category"],
                 rca=["detailed rca"], action_plan=["action plan"], timeline=["timeline"]),
    "High TempAlm": dict(type=IssueType.HIGH_TEMP, site=["site"], reference=["ne name"], title=["alarm title"],
                         occurred=["occur time"], aging=["aging"], status=["status"], rca=["rca"], timeline=["wayout/timeline"]),
    "T Prime": dict(type=IssueType.T_PRIME, site=["site id"], category=["t-prime category"], title=["complete description"],
                    occurred=["t-prime date"], aging=["aging"], status=["status"], timeline=["timeline"]),
    "TXN Critical Alarms": dict(type=IssueType.TXN_ALARM, site=["sites"], reference=["alarm source"], title=["name"],
                                category=["severity"], occurred=["first occurred (st)"], aging=["aging (days)"],
                                status=["resolved status"], rca=["remarks"], timeline=["wayout/timeline"]),
    "2 Phase Missing": dict(type=IssueType.PHASE_MISSING, site=["site name"], category=["vendor"], status=["status"],
                            action_plan=["action plan"], default_title="Phase missing"),
    "Fluctuated Sites": dict(type=IssueType.FLUCTUATION, site=["site"], status=["current status"], rca=["detailed rca"],
                             action_plan=["action plan"], default_title="Power fluctuation"),
    "Not Operational DGs": dict(type=IssueType.DG_NOT_OPERATIONAL, site=["dg current site"], reference=["dg engine serial number"],
                                title=["operational status"], category=["remarks category"], status=["current status"],
                                rca=["fops remarks"], timeline=["timeline to be operational"]),
    # Full list of links: only links under 99 % availability are open issues.
    "E-Band Availability": dict(type=IssueType.EBAND, site=["sites"], reference=["link name"], category=["remarks <99%"],
                                rca=["fops remarks"], timeline=["wayout/timeline"], default_title="E-Band link availability",
                                availability=["link availability"], availability_min=0.99),
    "RSL Deviation Link": dict(type=IssueType.RSL_DEVIATION, site=["site ids"], reference=["unique link name"],
                               status=["status"], rca=["remarks"], default_title="RSL deviation", default_status="Open"),
}

TEXT_LIMITS = {f.name: f.max_length for f in Issue._meta.fields if getattr(f, "max_length", None)}


def _clean_attr(v):
    if v is None or is_error(v):
        return None
    if isinstance(v, float):
        return int(v) if v.is_integer() else round(v, 6)
    if hasattr(v, "isoformat"):
        return v.isoformat()
    return v


def _first_header_row(rows):
    for i, r in enumerate(rows[:15]):
        if r and sum(1 for v in r if isinstance(v, str) and v.strip()) >= 3:
            return i
    return None


def import_sheet(name, rows, batch):
    cfg = SHEETS[name]
    hi = _first_header_row(rows)
    if hi is None:
        return {"rows": 0, "note": "no header"}
    headers = [to_text(h) for h in rows[hi]]
    nh = [norm(h) for h in headers]

    def col(keys):
        for k in keys or []:
            if k in nh:
                return nh.index(k)
        return None

    cols = {f: col(cfg.get(f)) for f in ["site", "reference", "title", "occurred", "aging", "status", "category", "rca", "action_plan", "timeline", "availability"]}
    cols["sub_region"], cols["grid"] = col(COMMON["sub_region"]), col(COMMON["grid"])

    subs = {s.name: s for s in SubRegion.objects.all()}
    grids = {g.code: g for g in Grid.objects.all()}
    site_pk = dict(Site.objects.values_list("site_id", "pk"))
    existing = {i.natural_key: i for i in Issue.objects.filter(issue_type=cfg["type"])}

    seen_keys, created, updated = set(), 0, 0
    key_counter = {}
    now = timezone.now()
    to_create, to_update = [], []

    def get(r, f):
        c = cols.get(f)
        return r[c] if c is not None and c < len(r) else None

    for r in rows[hi + 1:]:
        if not r or not any(v not in (None, "") and not is_error(v) for v in r):
            continue
        site_code = to_int(get(r, "site"))
        reference = to_text(get(r, "reference"), 255)
        if not site_code and not reference:
            continue
        occurred = to_datetime(get(r, "occurred"))
        if occurred and occurred.year < 2000:
            occurred = None
        if occurred and settings.USE_TZ and timezone.is_naive(occurred):   # USE_TZ is off in RCTO Central
            occurred = timezone.make_aware(occurred)
        title = to_text(get(r, "title"), 255) or cfg.get("default_title", "")
        status = to_text(get(r, "status"), 96) or cfg.get("default_status", "Open")
        base_key = f"{site_code}|{reference}|{occurred.isoformat() if occurred else ''}|{title}"
        n = key_counter.get(base_key, 0)
        key_counter[base_key] = n + 1
        nk = hashlib.sha1(f"{base_key}|{n}".encode()).hexdigest()
        seen_keys.add(nk)

        attrs = {h: _clean_attr(r[i]) for i, h in enumerate(headers) if h and i < len(r) and _clean_attr(r[i]) is not None}
        timeline_raw = get(r, "timeline")
        timeline = to_text(timeline_raw, 128)
        if isinstance(timeline_raw, (int, float)) and to_date(timeline_raw):
            timeline = to_date(timeline_raw).isoformat()
        sub = subs.get(to_text(get(r, "sub_region")))
        grid = grids.get(to_text(get(r, "grid")))
        if grid and not sub:
            sub = grid.sub_region

        values = dict(
            site_id=site_pk.get(site_code), site_code=site_code, sub_region=sub, grid=grid, reference=reference,
            title=title, category=to_text(get(r, "category"), 128), occurred_at=occurred,
            aging_days=to_float(get(r, "aging")), attributes=attrs, batch=batch,
        )
        workflow = dict(
            status=status, is_open=norm(status) not in CLOSED_WORDS, rca=to_text(get(r, "rca")),
            action_plan=to_text(get(r, "action_plan")), timeline=timeline,
        )
        if cfg.get("availability_min") is not None:
            avail = to_float(get(r, "availability"))
            degraded = avail is not None and avail < cfg["availability_min"]
            workflow["is_open"] = degraded
            workflow["status"] = "Degraded" if degraded else "Healthy"
        obj = existing.get(nk)
        if obj is None:
            to_create.append(Issue(issue_type=cfg["type"], natural_key=nk, **values, **workflow))
            created += 1
        else:
            for k, v in values.items():
                setattr(obj, k, v)
            if not obj.edited_in_app:
                for k, v in workflow.items():
                    setattr(obj, k, v)
            obj.updated_at = now
            to_update.append(obj)
            updated += 1

    with transaction.atomic():
        Issue.objects.bulk_create(to_create, batch_size=500)
        if to_update:
            Issue.objects.bulk_update(
                to_update,
                ["site", "site_code", "sub_region", "grid", "reference", "title", "category", "occurred_at", "aging_days",
                 "attributes", "batch", "status", "is_open", "rca", "action_plan", "timeline", "updated_at"],
                batch_size=500,
            )
        closed = (
            Issue.objects.filter(issue_type=cfg["type"], is_open=True, edited_in_app=False)
            .exclude(natural_key__in=seen_keys)
            .update(is_open=False, status="Cleared (not in latest report)", updated_at=now)
        )
    return {"rows": created + updated, "created": created, "updated": updated, "auto_closed": closed}


def import_ops(sheets_rows, batch, progress=lambda pct, msg: None):
    out = {}
    names = [n for n in SHEETS if n in sheets_rows]
    for i, name in enumerate(names):
        out[name] = import_sheet(name, sheets_rows[name], batch)
        progress(88 + int(10 * (i + 1) / max(len(names), 1)), f"{name}: {out[name].get('rows', 0)} issues")
    return out
