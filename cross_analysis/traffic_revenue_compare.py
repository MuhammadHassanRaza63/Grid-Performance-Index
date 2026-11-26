"""`traffic_revenue` block of cross.json (feeds the "Traffic vs Revenue" tab of the Cross Analysis page).

* Slide 1-2 numbers come unchanged from traffic_revenue.build_traffic_revenue (already validated against the PPT).
* Extra comparisons (classification, terrain, availability / load shedding, revenue yield, YoY, cities) are
  computed from the same Tracker sheet with the same site base, thresholds and Q1-26 baseline.
* No correlation coefficients are produced anywhere in this block.
"""
from __future__ import annotations

from collections import Counter, defaultdict
from pathlib import Path

from cross_analysis.traffic_revenue import (
    MONTHS, REVENUE_BAND_RS_MONTH, TRAFFIC_BAND_GB_DAY,
    _classify, _find_month_block, _mean_present, _number, _rows, build_traffic_revenue,
)

Q1 = [(2026, 1), (2026, 2), (2026, 3)]
LS_MONTH_ORDER = [(2024, 10), (2024, 11), (2024, 12)] + [(2025, m) for m in range(1, 13)] + [(2026, m) for m in range(1, 11)]
GROUPS = ("both_down", "both_up", "both_flat", "divergent")
CLASS_ORDER = ["P+", "Platinum", "Gold", "Silver", "Bronze", "Strategic", "LRS"]
TERRAIN_ORDER = ["Urban", "Rural", "Highway", "Other"]


def _group(t, r):
    if t == "down" and r == "down":
        return "both_down"
    if t == "up" and r == "up":
        return "both_up"
    if t == "flat" and r == "flat":
        return "both_flat"
    return "divergent"


def _r(v, d=1):
    return None if v is None else round(v, d)


def _mean(vals):
    vals = [v for v in vals if v is not None]
    return sum(vals) / len(vals) if vals else None


def _records(xlsb_path):
    from pyxlsb import open_workbook
    with open_workbook(str(xlsb_path)) as wb:
        rows = _rows(wb, "Tracker")
    hi = next(i for i, r in enumerate(rows) if "Site" in r and "Sub-Region" in r and "Grid" in r)
    H = rows[hi]
    col = {v: i for i, v in enumerate(H) if isinstance(v, str)}
    dcols = _find_month_block(H, "YTD-25 Data (Jan-Oct)")
    rcols = _find_month_block(H, "YTD-25 Revenue (Jan-Oct)")
    acols = _find_month_block(H, "Chronic Below Base (Oct vs Sep Months)")
    ls0 = col["YTD-25 LS (Jan-Oct)"] - 25
    lcols = {m: ls0 + k for k, m in enumerate(LS_MONTH_ORDER)}
    g = lambda row, i: _number(row[i]) if i is not None and i < len(row) else None
    out, seen = [], set()
    for row in rows[hi + 1:]:
        s = _number(row[col["Site"]]) if len(row) > col["Site"] else None
        if s is None or s in seen:
            continue
        seen.add(s)
        dq, rq = _mean_present(row, [dcols[m] for m in Q1]), _mean_present(row, [rcols[m] for m in Q1])
        d_oct, r_oct = g(row, dcols[(2026, 10)]), g(row, rcols[(2026, 10)])
        if None in (dq, rq, d_oct, r_oct):
            continue
        tc, rc = _classify(d_oct - dq, TRAFFIC_BAND_GB_DAY), _classify(r_oct - rq, REVENUE_BAND_RS_MONTH)
        txt = lambda name: (str(row[col[name]]).strip() if name in col and col[name] < len(row) and row[col[name]] else "")
        terr = txt("Terrain")
        out.append({
            "sr": txt("Sub-Region") or "Unmapped", "cls": txt("Classification") or "Other", "city": txt("City") or "Unmapped",
            "terrain": terr if terr in TERRAIN_ORDER[:3] else "Other",
            "dq": dq, "d": d_oct, "rq": rq, "r": r_oct, "dd": d_oct - dq, "dr": r_oct - rq,
            "t": tc, "rv": rc, "grp": _group(tc, rc),
            "d_m": {m: g(row, dcols[(2026, m)]) for m in range(1, 11)},
            "r_m": {m: g(row, rcols[(2026, m)]) for m in range(1, 11)},
            "a_m": {m: g(row, acols[(2026, m)]) for m in range(1, 11)},
            "l_m": {m: g(row, lcols[(2026, m)]) for m in range(1, 11)},
            "d25": g(row, dcols[(2025, 10)]), "r25": g(row, rcols[(2025, 10)]),
        })
    return out


def _q1(rec, key):
    return _mean([rec[key].get(m) for m in (1, 2, 3)])


def _mix(recs, order, keyf):
    res = []
    by = defaultdict(list)
    for r in recs:
        by[keyf(r)].append(r)
    for k in order:
        xs = by.get(k, [])
        if not xs:
            continue
        n = len(xs)
        c = Counter(x["grp"] for x in xs)
        res.append({
            "name": k, "sites": n,
            **{g: c.get(g, 0) for g in GROUPS},
            **{g + "_pct": _r(c.get(g, 0) / n * 100) for g in GROUPS},
            "both_down_dr": round(sum(x["dr"] for x in xs if x["grp"] == "both_down")),
            "both_up_dr": round(sum(x["dr"] for x in xs if x["grp"] == "both_up")),
            "net_dr": round(sum(x["dr"] for x in xs)),
            "net_dd": _r(sum(x["dd"] for x in xs)),
        })
    return res


def _avail_ls(recs):
    out = {}
    for g in GROUPS + ("all",):
        xs = recs if g == "all" else [r for r in recs if r["grp"] == g]
        a = [(_q1(r, "a_m"), r["a_m"].get(10)) for r in xs]
        a = [(q, o) for q, o in a if q is not None and o is not None]
        l = [(_q1(r, "l_m"), r["l_m"].get(10)) for r in xs]
        l = [(q, o) for q, o in l if q is not None and o is not None]
        out[g] = {
            "sites": len(xs),
            "avail_q1": _r(_mean([q for q, _ in a]), 2), "avail_oct": _r(_mean([o for _, o in a]), 2),
            "avail_sites": len(a), "avail_drop_sites": sum(1 for q, o in a if o - q <= -1),
            "avail_drop_pct": _r(sum(1 for q, o in a if o - q <= -1) / len(a) * 100) if a else None,
            "ls_q1": _r(_mean([q for q, _ in l]), 2), "ls_oct": _r(_mean([o for _, o in l]), 2),
        }
    return out


def _yield(xs):
    dq, d, rq, r = (sum(x[k] for x in xs) for k in ("dq", "d", "rq", "r"))
    yq = rq / (dq * 30) if dq else None   # Rs per GB (traffic is GB/day, revenue Rs/month)
    yo = r / (d * 30) if d else None
    return {"sites": len(xs), "q1": _r(yq, 2), "oct": _r(yo, 2), "chg_pct": _r((yo / yq - 1) * 100) if yq and yo else None}


def _trend(recs):
    q1d, q1r = sum(r["dq"] for r in recs), sum(r["rq"] for r in recs)
    traffic = [_r(sum(r["d_m"][m] for r in recs if r["d_m"][m] is not None) / q1d * 100) for m in range(1, 11)]
    revenue = [_r(sum(r["r_m"][m] for r in recs if r["r_m"][m] is not None) / q1r * 100) for m in range(1, 11)]
    av = [_r(_mean([r["a_m"][m] for r in recs]), 2) for m in range(1, 11)]
    ls = [_r(_mean([r["l_m"][m] for r in recs]), 2) for m in range(1, 11)]
    return {"traffic": traffic, "revenue": revenue, "avail": av, "ls": ls}


def _yoy(xs):
    a = [x for x in xs if x["d25"] is not None]
    b = [x for x in xs if x["r25"] is not None]
    dd = (sum(x["d"] for x in a) / sum(x["d25"] for x in a) - 1) * 100 if a and sum(x["d25"] for x in a) else None
    rr = (sum(x["r"] for x in b) / sum(x["r25"] for x in b) - 1) * 100 if b and sum(x["r25"] for x in b) else None
    return {"sites": len(xs), "traffic_pct": _r(dd), "revenue_pct": _r(rr)}


def _cities(recs, top=10):
    by = defaultdict(list)
    for r in recs:
        by[r["city"]].append(r)
    rows = []
    for c, xs in by.items():
        bd = [x for x in xs if x["grp"] == "both_down"]
        if not bd:
            continue
        rows.append({
            "city": c, "sub_region": Counter(x["sr"] for x in xs).most_common(1)[0][0], "sites": len(xs),
            "both_down_sites": len(bd), "both_down_pct": _r(len(bd) / len(xs) * 100),
            "dr": round(sum(x["dr"] for x in bd)), "dd": _r(sum(x["dd"] for x in bd)),
        })
    rows.sort(key=lambda x: x["dr"])
    return rows[:top]


def build_traffic_revenue_compare(xlsb_path):
    base = build_traffic_revenue(xlsb_path)
    recs = _records(xlsb_path)
    regions = sorted({r["sr"] for r in recs})
    present_cls = [c for c in CLASS_ORDER if any(r["cls"] == c for r in recs)] + sorted({r["cls"] for r in recs} - set(CLASS_ORDER))
    extra = {
        "mix_by_class": _mix(recs, present_cls, lambda r: r["cls"]),
        "mix_by_terrain": _mix(recs, TERRAIN_ORDER, lambda r: r["terrain"]),
        "avail_ls": _avail_ls(recs),
        "avail_ls_both_down_region": {
            sr: _avail_ls([r for r in recs if r["sr"] == sr and r["grp"] == "both_down"])["both_down"] for sr in regions},
        "yield": {
            "groups": {g: _yield([r for r in recs if r["grp"] == g]) for g in GROUPS} | {"all": _yield(recs)},
            "regions": {sr: _yield([r for r in recs if r["sr"] == sr]) for sr in regions},
        },
        "central_trend": _trend(recs),
        "yoy": {"central": _yoy(recs), "regions": {sr: _yoy([r for r in recs if r["sr"] == sr]) for sr in regions},
                "groups": {g: _yoy([r for r in recs if r["grp"] == g]) for g in GROUPS}},
        "cities": _cities(recs),
    }
    base["extra"] = extra
    base["meta"] = dict(base["meta"], extra_note="Extra comparisons use the same analysed sites, +/-50 GB/day and +/-Rs 50K/month bands, "
                        "Q1-26 baseline and Oct-26 as the slide 1-2 figures. Revenue yield = Rs/month / (GB/day x 30). "
                        "YoY compares Oct-26 with Oct-25 for sites that have both values.")
    return base
