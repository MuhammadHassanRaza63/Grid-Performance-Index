"""tracker.csv -> tracker.json conversion + CEO Executive Overview aggregation.

Pure Python (no pandas needed).  Used by:
  * management command  ``build_tracker_json``  (CSV -> data/tracker.json)
  * view                ``ceo_overview_data``    (tracker.json -> chart payload)
"""
import csv
import json
import math
import re
from collections import Counter, defaultdict
from pathlib import Path

DEFAULT_MONTH = "Nov-26"
_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
_EMPTY = {"", "nan", "NaN", "NAN", "None", "null", "#N/A", "N/A", "#DIV/0!", "#VALUE!", "#REF!", "-"}


def _num(s):
    try:
        v = float(s)
    except (TypeError, ValueError):
        return None
    return v if math.isfinite(v) else None


# --------------------------------------------------------------------------- CSV -> JSON
def csv_to_records(csv_path):
    """Read tracker.csv and return a list of row dicts (empty cells are omitted)."""
    with open(csv_path, newline="", encoding="utf-8-sig") as fh:
        reader = csv.DictReader(fh)
        raw = list(reader)
        cols = reader.fieldnames or []

    # a column is numeric when >= 90 % of its filled cells parse as numbers
    numeric = set()
    for c in cols:
        filled = parsed = 0
        for r in raw:
            v = (r.get(c) or "").strip()
            if v in _EMPTY:
                continue
            filled += 1
            if _num(v.replace(",", "")) is not None:
                parsed += 1
        if filled and parsed / filled >= 0.9:
            numeric.add(c)

    records = []
    for r in raw:
        rec = {}
        for c in cols:
            v = (r.get(c) or "").strip()
            if v in _EMPTY:
                continue
            if c in numeric:
                n = _num(v.replace(",", ""))
                if n is None:
                    continue
                rec[c] = int(n) if n.is_integer() and abs(n) < 1e15 else round(n, 6)
            else:
                rec[c] = v
        records.append(rec)
    return records


def save_tracker_json(records, out_path):
    out_path = Path(out_path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as fh:
        json.dump(records, fh, separators=(",", ":"), ensure_ascii=False)
    return out_path


def load_tracker_json(path):
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)


# --------------------------------------------------------------------------- aggregation
def _month_sort_key(m):
    mon, yy = m.split("-")
    return (int(yy), _MONTHS.index(mon) if mon in _MONTHS else 0)


def _ls_key(month, keys):
    for cand in (f"{month} LS", f"{month.replace('Jun-', 'June-')} LS", f"{month.replace('Jul-', 'July-')} LS"):
        if cand in keys:
            return cand
    return None


def _mean(vals):
    vals = [v for v in vals if v is not None]
    return sum(vals) / len(vals) if vals else None


def build_ceo_overview(rows, month=DEFAULT_MONTH):
    """Aggregate tracker rows into the 4-chart CEO overview payload."""
    if not re.fullmatch(r"[A-Za-z]{3}-\d{2}", month or ""):
        raise ValueError("month must look like 'Oct-26'")

    keys = set()
    for r in rows:
        keys.update(r.keys())

    k_rev = f"Rev Normalized*30 {month}"
    k_av = f"CellA {month}"
    k_fuel = f"Fuel Ltrs {month}"
    k_data = f"Avg Data(GB) {month}"
    k_ls = _ls_key(month, keys)
    # load shedding / fuel not yet received for the month: show the latest month that has them, and say which
    ls_month = fuel_month = month
    earlier = [f"{m}-{month[-2:]}" for m in reversed(_MONTHS[:_MONTHS.index(month[:3]) + 1])] if month[:3] in _MONTHS else [month]
    if not k_ls:
        ls_month = next((m for m in earlier if _ls_key(m, keys)), month)
        k_ls = _ls_key(ls_month, keys)
    if k_fuel not in keys:
        fuel_month = next((m for m in earlier if f"Fuel Ltrs {m}" in keys), month)
        k_fuel = f"Fuel Ltrs {fuel_month}"
    if k_rev not in keys:
        raise ValueError(f"No revenue column for month '{month}'")

    months = sorted(
        {m.group(1) for k in keys for m in [re.fullmatch(r"Rev Normalized\*30 (\w{3}-\d{2})", k)] if m},
        key=_month_sort_key,
    )

    sr = defaultdict(lambda: {"rev": 0.0, "av": [], "ls": [], "fuel": 0.0, "sites": 0})
    gr = defaultdict(lambda: {"rev": 0.0, "data": 0.0, "av": [], "sites": 0, "sr": Counter()})

    for r in rows:
        s, g = r.get("Sub-Region"), r.get("Grid")
        rev = r.get(k_rev) or 0
        av = r.get(k_av)
        if s:
            a = sr[s]
            a["rev"] += rev
            a["fuel"] += r.get(k_fuel) or 0
            a["sites"] += 1
            if av is not None:
                a["av"].append(av)
            if k_ls and r.get(k_ls) is not None:
                a["ls"].append(r[k_ls])
        if g:
            b = gr[g]
            b["rev"] += rev
            b["data"] += r.get(k_data) or 0
            b["sites"] += 1
            if av is not None:
                b["av"].append(av)
            if s:
                b["sr"][s] += 1

    sub_regions = [
        {
            "name": name,
            "revenue_m": round(a["rev"] / 1e6, 3),
            "availability": None if not a["av"] else round(_mean(a["av"]), 4),
            "load_shedding": None if not a["ls"] else round(_mean(a["ls"]), 4),
            "fuel_k": round(a["fuel"] / 1e3, 3),
            "sites": a["sites"],
        }
        for name, a in sorted(sr.items())
    ]

    grids, excluded = [], 0
    for name, b in gr.items():
        if b["rev"] <= 0 or b["data"] <= 0:      # empty grids cannot be placed on a revenue/traffic chart
            excluded += 1
            continue
        grids.append({
            "grid": name,
            "sub_region": b["sr"].most_common(1)[0][0] if b["sr"] else "",
            "revenue_m": round(b["rev"] / 1e6, 3),
            "data_tb": round(b["data"] / 1e6, 6),           # sum of Avg Data(GB) / 1e6, same as the reference plot
            "availability": None if not b["av"] else round(_mean(b["av"]), 4),
            "sites": b["sites"],
        })
    grids.sort(key=lambda g: -g["revenue_m"])

    return {
        "month": month,
        "ls_month": ls_month,
        "fuel_month": fuel_month,
        "months_available": months,
        "sub_regions": sub_regions,
        "grids": grids,
        "meta": {"sites": len(rows), "grids_plotted": len(grids), "grids_excluded": excluded,
                 "source": "tracker.json"},
    }