"""Reads the Grid Excellence workbook (.xlsb) and returns the `network` block of cross.json."""
import datetime as dt
import re

MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct"]
_EPOCH = dt.datetime(1899, 12, 30)


def _n(v):
    return float(v) if isinstance(v, (int, float)) else None


def _date(v):
    return (_EPOCH + dt.timedelta(days=v)).strftime("%Y-%m-%d") if isinstance(v, (int, float)) else None


def _rows(wb, name):
    with wb.get_sheet(name) as s:
        return [[c.v for c in r] for r in s.rows()]


def _g(r, i):
    return r[i] if i < len(r) else None


def _perf(r):
    g = lambda i: _n(_g(r, i))
    tr = lambda a: [None if _n(_g(r, a + k)) is None else round(_n(_g(r, a + k)), 4) for k in range(10)]
    return {
        "grid": r[1], "score": g(3), "sites": g(4),
        "availability_mtd": g(14), "availability_ytd": g(20),
        "ls_mtd": g(26), "ls_ytd26": g(27), "ls_ytd25": g(28), "ls_yoy": g(29),
        "voice_mtd": g(31), "voice_ytd26": g(32), "voice_ytd25": g(33), "voice_yoy": g(34),
        "data_mtd": g(37), "data_ytd26": g(38), "data_ytd25": g(39), "data_yoy": g(40),
        "fuel_mtd": g(49), "fuel_ytd26": g(50), "underutil_dg": g(51), "high_fuel": g(52), "not_operational_dg": g(53),
        "units_mtd": g(54), "units_ytd26": g(55), "units_ytd25": g(56), "units_yoy": g(57),
        "revenue_oct": g(43), "revenue_ytd26": g(44), "revenue_ytd25": g(45), "revenue_yoy": g(46),
        "trend": {"avail": tr(120), "ls": tr(130), "voice": tr(140), "data": tr(150), "revenue": tr(160)},
    }


def build_network(xlsb_path):
    from pyxlsb import open_workbook
    wb = open_workbook(xlsb_path)

    # --- Grid Performance Dash: Central row + Central-1..6 rows
    gp = _rows(wb, "Grid Performance Dash")
    central, grids = None, []
    for r in gp[5:12]:
        if r[1] == "Central":
            central = _perf(r)
        elif isinstance(r[1], str) and re.fullmatch(r"Central-\d", r[1]):
            grids.append(_perf(r))
    grids.sort(key=lambda x: x["grid"])
    grid_codes = []
    for r in gp[12:]:
        if isinstance(r[1], str) and re.fullmatch(r"C\d{4}", r[1]) and _n(_g(r, 20)) is not None:
            grid_codes.append({"grid": r[1], "score": _n(_g(r, 3)), "sites": _n(_g(r, 4)), "availability_mtd": _n(_g(r, 14)),
                               "availability_ytd": _n(_g(r, 20)), "ls_ytd26": _n(_g(r, 27)), "ls_ytd25": _n(_g(r, 28))})

    # --- Executive Summ: monthly score + grids >= 90%
    ex = _rows(wb, "Executive Summ")
    score_hist, ge90, region_scores = {}, None, []
    for r in ex[3:13]:
        if r[0] == "Central":
            score_hist = {k: _n(r[i]) for k, i in (("Jul", 1), ("Aug", 2), ("Sep", 3), ("Oct", 5))}
            total = int(_n(r[7]) or 0)
    for r in ex[3:14]:
        if isinstance(r[0], str) and re.fullmatch(r"Central-\d", r[0]):
            region_scores.append({"region": r[0], "jul": _n(r[1]), "aug": _n(r[2]), "sep": _n(r[3]), "oct": _n(r[5]), "grids": int(_n(r[7]) or 0)})
    for r in ex[3:8]:
        m = re.search(r">90% Grids:\s*(\d+)\s*/\s*(\d+)", str(_g(r, 8) or ""))
        if m:
            ge90 = [int(m.group(1)), int(m.group(2))]

    # --- 3 Basics + TXN: read from Grid Performance Dash (the '3 Basics Graph' sheet shows T Prime = 0, the Dash and the 'T Prime' tab have 11)
    keys = ["two_phase", "fluctuation", "down_cells", "zero_traffic", "complaints", "vswr", "high_temp", "t_prime", "hicap_link", "rsl_dev", "critical_alarms"]
    basics, basics_central = [], None
    for r in gp[5:12]:
        if not isinstance(r[1], str):
            continue
        row = {k: int(_n(_g(r, 59 + i)) or 0) for i, k in enumerate(keys)}
        if r[1] == "Central":
            basics_central = row
        elif re.fullmatch(r"Central-\d", r[1]):
            row["team"] = r[1]
            basics.append(row)
    basics.sort(key=lambda x: x["team"])

    # --- Electricity (units / site / month) and Fuel (litres): monthly series, same basis as the Dash MTD figures
    def month_cols(row_dates, lo=0, hi=10**6):
        out = {}
        for j, v in enumerate(row_dates):
            if j < lo or j >= hi:
                continue
            if isinstance(v, (int, float)) and 40000 < v < 60000:
                d = _EPOCH + dt.timedelta(days=v)
                out.setdefault((d.year, d.month), j)
        return out

    def two_years(vals, cols):
        g = lambda y: [None if (y, m) not in cols or _n(_g(vals, cols[(y, m)])) is None else round(_n(_g(vals, cols[(y, m)])), 3) for m in range(1, 11)]
        return g(2026), g(2025)

    units26, units25, fuel26, fuel25, fuel_ytd25 = None, None, None, None, None
    try:
        with wb.get_sheet("Tracker") as s:
            tr = []
            for i, r in enumerate(s.rows()):
                tr.append([c.v for c in r])
                if i >= 3:
                    break
        ucols = month_cols(tr[3], 226, 252)
        units26, units25 = two_years(tr[1], ucols)
    except Exception:
        pass
    try:
        fd = _rows(wb, "Fuel Dispersion Trend")
        fcols = month_cols(fd[4])
        fuel26, fuel25 = two_years(fd[2], fcols)
        for j, h in enumerate(fd[4]):
            if isinstance(h, str) and h.startswith("YTD-25"):
                fuel_ytd25 = _n(fd[2][j])
    except Exception:
        pass

    # --- Down cells (headings in the sheet are swapped: 'Down Technology' = hours, 'Fault Duration' = tech)
    down = []
    for r in _rows(wb, "Down Cells")[1:]:
        if r[0] is None:
            continue
        dur, tech = (r[9], r[10]) if isinstance(r[9], (int, float)) else (r[10], r[9])
        down.append({"site": int(r[0]), "region": r[1], "grid": r[2], "category": r[4], "manager": r[6], "cell": r[7],
                     "occur": _date(r[8]), "duration_hours": _n(dur), "technology": tech, "status": r[11],
                     "fault_type": r[12], "feedback": r[13]})
    down.sort(key=lambda x: -(x["duration_hours"] or 0))

    zero = []
    for r in _rows(wb, "Zero Traffic")[1:]:
        if r[0] is None:
            continue
        zero.append({"cell": r[0], "site": int(r[1]), "region": r[2], "grid": r[3], "technology": r[4],
                     "on_air": _date(r[5]), "status": r[6], "rca": r[7], "action": r[8], "ca": _n(r[9]), "repetitive": r[10]})

    # --- Grid League: per-grid Jul-Oct score from 'Grid Scoring pre vs post' (tiers are applied in the frontend)
    league = []
    if "Grid Scoring pre vs post" in wb.sheets:
        for r in _rows(wb, "Grid Scoring pre vs post")[3:]:
            if isinstance(_g(r, 2), str) and re.fullmatch(r"C\d{4}", _g(r, 2)) and _n(_g(r, 7)) is not None:
                league.append({"grid": r[2], "sub": r[1], "jul": _n(_g(r, 3)), "aug": _n(_g(r, 4)), "sep": _n(_g(r, 5)),
                               "q3": _n(_g(r, 6)), "oct": _n(_g(r, 7)), "move": _g(r, 8) if isinstance(_g(r, 8), str) else None})

    open_issues = None
    if basics_central:
        open_issues = sum(v for k, v in basics_central.items())
    return {
        "months": MONTHS,
        "summary": {
            "down_cells": len(down), "zero_traffic": len(zero),
            "zero_repetitive": sum(1 for z in zero if str(z["repetitive"]).lower() == "yes"),
            "grids_ge90": ge90, "score_hist": score_hist, "open_issues": open_issues,
            "top_issue": (max(((k, v) for k, v in basics_central.items()), key=lambda kv: kv[1]) if basics_central else None),
        },
        "central": central,
        "energy": {"units": {"y26": units26, "y25": units25}, "fuel": {"y26": fuel26, "y25": fuel25, "ytd25": fuel_ytd25}},
        "region_scores": region_scores,
        "grid_performance": grids,
        "grid_codes": grid_codes,
        "league": league,
        "three_basics": basics,
        "three_basics_central": basics_central,
        "down_cells": down,
        "zero_traffic": zero,
    }


def grid_blocks_from_report(path=None):
    """network.league and network.grid_metrics from the Grid report (grid_report/data/report.json), so the Leadership
    Scorecard and the grid correlations follow the same workbook as the Grid pages.
    league: previous and latest month score per grid (keys = month names, e.g. 'oct' / 'nov'), plus the workbook's status.
    grid_metrics: one row per grid (latest month), basics = open issues over the 11 '3 Basics + MW' KPIs."""
    import json
    from pathlib import Path
    p = Path(path) if path else Path(__file__).resolve().parents[1] / "grid_report" / "data" / "report.json"
    rep = json.loads(p.read_text(encoding="utf-8"))
    meta = rep["meta"]
    last, now = meta["last"].lower()[:3], meta["now"].lower()[:3]
    K = ["k_phase", "k_fluct", "k_down", "k_zero", "k_compl", "k_vswr", "k_temp", "k_tprime", "k_link", "k_rsl", "k_crit"]
    r4 = lambda v: None if v is None else round(float(v), 4)
    league, gm = [], []
    for g in rep["grids"]:
        league.append({"grid": g["name"], "sub": g["region"], last: r4(g.get("last")), now: r4(g.get("score")),
                       "q3": r4(g.get("q3")), "move": g.get("move")})
        sites = g.get("sites") or 0
        gm.append({"grid": g["name"], "sub": g["region"], "score": r4(g.get("score")), "sites": sites,
                   "avail_mtd": r4(g.get("avl")), "avail_ytd": r4(g.get("avl_ytd")), "ls_mtd": r4(g.get("ls")),
                   "voice_mtd": r4(g.get("voice")), "data_mtd": r4(g.get("data")),
                   "rev_mtd": r4((g.get("rev") or 0) / 1000) if g.get("rev") is not None else None,
                   "rev_yoy": r4((g.get("yoy") or 0) * 100) if g.get("yoy") is not None else None,
                   "fuel_mtd": r4(g.get("fuel")), "units_ytd": r4(g.get("units_ytd")),
                   "liion": r4(100 * (g.get("liion") or 0) / sites) if sites else None,
                   "basics": float(sum(g.get(k) or 0 for k in K)), "cpm": float(g.get("k_compl") or 0), "crit": float(g.get("k_crit") or 0)})
    return {"league": league, "grid_metrics": gm,
            "league_meta": {"months": [[last, f"{meta['last']}-{meta['period'][-2:]}"], [now, meta["period"]]], "score": meta.get("score")}}
