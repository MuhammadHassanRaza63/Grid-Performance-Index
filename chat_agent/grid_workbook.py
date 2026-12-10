"""Builds the chatbot's Grid tables straight from the Grid Excellence master workbook (.xlsb).

Same table names and column style as before, so the chatbot rules keep working:
  tracker (one row per site, every column TEXT), grid_scoring_pre_vs_post, fuel_trend, revenue_category,
  network_kpi_reports / fluctuated_sites, down_cell, zero_traffic, high_templaram, eband_availibilty,
  t_prim, vswr, two_phase_missing, not_operational_dg, rsl_deviation_liink, txn_critical_alaram.
"""
import re
from datetime import date, timedelta

import pandas as pd

MON = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]
TRACKER_BLOCKS = {  # row-1 group label -> column prefix
    "Cell Avail%/d": "cella", "Voice Erl/d": "avg_voice_erl", "Data GB/d": "avg_data_gb",
    "Revenue*30/mo": "rev_normalized_30", "Fuel Ltrs/mo": "fuel_ltrs", "Units KWh/mo": "units_kwh",
}
TRACKER_DATES = {"site_onair_date", "m_5g_onair_date", "li_bb_date_yr", "solar_dep_date"}

# sheet -> (table, header style, date columns)
FAULT_SHEETS = [
    ("Fluctuated Sites", "network_kpi_reports", "raw", {"BB Date/Yr"}),
    ("Fluctuated Sites", "fluctuated_sites", "raw", {"BB Date/Yr"}),
    ("Down Cells", "down_cell", "raw", set()),
    ("Zero Traffic", "zero_traffic", "raw", {"on Air"}),
    ("High TempAlm", "high_templaram", "raw", {"Occur Time"}),
    ("E-Band Availability", "eband_availibilty", "raw", set()),
    ("T Prime", "t_prim", "snake", {"t_prime_date", "resolved_date", "timeline"}),
    ("VSWR", "vswr", "snake", set()),
    ("2 Phase Missing", "two_phase_missing", "snake", set()),
    ("Not Operational DGs", "not_operational_dg", "snake", {"moh_completion_date"}),
    ("RSL Deviation Link", "rsl_deviation_liink", "snake", set()),
    ("TXN Critical Alarms", "txn_critical_alaram", "snake", set()),
]


def snake(c) -> str:
    s = re.sub(r"[^a-z0-9]+", "_", str(c or "").strip().lower()).strip("_") or "col_unnamed"
    return f"m_{s}" if s[0].isdigit() else s


def _serial(v):
    """Excel serial day -> date, else None."""
    if isinstance(v, (int, float)) and 20000 < v < 80000:
        return date(1899, 12, 30) + timedelta(days=int(v))
    return None


def _mon_label(v):
    d = _serial(v)
    return f"{MON[d.month - 1]}_{d.year % 100:02d}" if d else None


def _plain(v):
    if isinstance(v, float) and v.is_integer():
        return int(v)
    if isinstance(v, str):
        v = v.strip()
        return v or None
    return v


def _rows(wb, sheet):
    with wb.get_sheet(sheet) as sh:
        return [[c.v for c in r] for r in sh.rows()]


def _unique(names):
    seen, out = {}, []
    for n in names:
        if n in seen:
            seen[n] += 1
            out.append(f"{n}_{seen[n]}")
        else:
            seen[n] = 0
            out.append(n)
    return out


def _frame(rows, hi, style, dates, key_cols=2):
    """Header at row `hi`, data below; drops empty columns and rows with no key values."""
    head = rows[hi]
    keep = [j for j, h in enumerate(head) if h not in (None, "")]
    names = [str(head[j]).strip() if style == "raw" else snake(head[j]) for j in keep]
    names = _unique(names)
    data = []
    for r in rows[hi + 1:]:
        r = (r + [None] * len(head))[:len(head)]
        vals = [_plain(r[j]) for j in keep]
        if all(v is None for v in vals[:key_cols]):
            continue
        data.append(vals)
    df = pd.DataFrame(data, columns=names, dtype=object)
    for c in df.columns:
        if c in dates or c.strip() in dates:
            df[c] = df[c].map(lambda v: _serial(v).isoformat() if _serial(v) else v)
    return df.dropna(axis=1, how="all") if style == "raw" else df


def _blocks(head, grp):
    """Month columns of the Tracker: {col index: prefix} (only the first column of a block carries the group label)."""
    out, block = {}, None
    for j, h in enumerate(head):
        if isinstance(h, float):
            g = grp[j] if j < len(grp) else None
            block = TRACKER_BLOCKS.get(g, block)
            out[j] = block
    return out


def tracker(rows):
    hi = next(i for i, r in enumerate(rows[:10]) if r and r[0] == "Site")
    head = rows[hi]
    blk = _blocks(head, rows[0])
    cols = []
    for j, h in enumerate(head):
        if j in blk:
            cols.append((j, f"{blk[j]}_{_mon_label(h)}"))
        elif h not in (None, ""):
            cols.append((j, snake(h)))
    names = _unique([n for _, n in cols])
    data = []
    for r in rows[hi + 1:]:
        if not r or r[0] in (None, ""):
            continue
        r = r + [None] * (len(head) - len(r))
        data.append([_plain(r[j]) for j, _ in cols])
    df = pd.DataFrame(data, columns=names, dtype=object)
    for c in TRACKER_DATES & set(df.columns):
        df[c] = df[c].map(lambda v: _serial(v).isoformat() if _serial(v) else v)

    # Jan..last-month per-site averages for availability and load shedding (the sheet gives them for the other KPIs)
    last = max(MON.index(n.split("_")[1]) for n in df.columns if re.fullmatch(r"cella_[a-z]{3}_26", n))
    span = f"jan_{MON[last]}"
    for yy in ("25", "26"):
        av = [f"cella_{m}_{yy}" for m in MON[:last + 1]]
        ls = [c for m in MON[:last + 1] for c in (f"{m}_{yy}_ls", f"june_{yy}_ls" if m == "jun" else "",
                                                     f"july_{yy}_ls" if m == "jul" else "") if c in df.columns]
        df[f"ytd_{yy}_cell_avl_{span}"] = df[[c for c in av if c in df.columns]].apply(pd.to_numeric, errors="coerce").mean(axis=1)
        df[f"ytd_{yy}_ls_{span}"] = df[ls].apply(pd.to_numeric, errors="coerce").mean(axis=1)
    return df.map(lambda v: None if v is None or (isinstance(v, float) and pd.isna(v)) else str(v))


def fuel_trend(rows):
    """One row per DG site with fuel data: monthly litres plus the sheet's YTD columns."""
    hi = next(i for i, r in enumerate(rows[:10]) if r and r[0] == "Site")
    head = rows[hi]
    idx = {h: j for j, h in enumerate(head) if isinstance(h, str)}
    fuel = [(j, _serial(head[j])) for j, b in _blocks(head, rows[0]).items() if b == "fuel_ltrs"]
    ytd = [h for h in head if isinstance(h, str) and h.startswith("YTD-") and "Fuel" in h]
    out = []
    for r in rows[hi + 1:]:
        if not r or r[0] in (None, ""):
            continue
        r = r + [None] * (len(head) - len(r))
        vals = [r[j] if isinstance(r[j], (int, float)) else None for j, _ in fuel]
        if not any(v for v in vals):
            continue
        out.append([_plain(r[0]), r[idx["Sub-Region"]], r[idx["Grid"]], r[idx["Classification"]],
                    r[idx["HUB / Single"]], _plain(r[idx["Dep"]])] + [round(v) if v is not None else None for v in vals]
                   + [round(r[idx[h]]) if isinstance(r[idx[h]], (int, float)) else None for h in ytd])
    cols = ["DG Site", "Region", "Grid", "Rev", "Hub/Single", "dep"] + [d.strftime("%b-%y") for _, d in fuel] \
        + [re.sub(r"YTD-(\d+) Fuel \((.*)\)", r"YTD-\1 \2", h) for h in ytd]
    return pd.DataFrame(out, columns=cols)


def grid_scoring(rows):
    hi = next(i for i, r in enumerate(rows) if len(r) > 4 and isinstance(r[4], str) and r[4].endswith("Score%")
              and r[4].split()[0][:3].lower() in MON)
    last, now = (rows[hi][4].split()[0][:3].lower(), rows[hi][5].split()[0][:3].lower())
    out = []
    for r in rows[hi + 1:]:
        if len(r) < 12 or not r[3]:
            continue
        out.append({"now_score": r[1], "region": r[2], "grid": r[3],
                    f"{last}_score": round(r[4], 2), f"{now}_score": round(r[5], 2),
                    "score_change": round(r[5] - r[4], 2), "score_status": r[6],
                    "cell_availability": r[7], "fuel_efficiency": r[8], "underutilized_dgs": r[9],
                    "energy_efficiency": r[10], "basics_mw_issue_control": r[11]})
    df = pd.DataFrame(out)
    df.insert(0, "id", range(1, len(df) + 1))
    for c in ["cell_availability", "fuel_efficiency", "underutilized_dgs", "energy_efficiency", "basics_mw_issue_control"]:
        df[c] = pd.to_numeric(df[c], errors="coerce").round(2)
    return df


def revenue_category(rows):
    hi = next(i for i, r in enumerate(rows) if "Central-1" in r)
    head = rows[hi]
    c2 = [j for j, h in enumerate(head) if h == "Central-1"][1]
    names = ["Conversion", "Revenue Category"]
    for j in range(2, len(head)):
        h = head[j]
        if h is None:
            continue
        names.append(f"{h} (<98% >=2 3x Mo)" if j >= c2 else str(h).strip())
    out, grp = [], None
    for r in rows[hi + 1:]:
        if not r or r[1] in (None, ""):
            continue
        grp = r[0] or grp
        out.append([None if r[1] == "Grand Total" else grp, r[1]]
                   + [_plain(r[j]) if j < len(r) else None for j in range(2, len(head)) if head[j] is not None])
    return pd.DataFrame(out, columns=names)


def build_tables(xlsb_path) -> dict:
    from pyxlsb import open_workbook
    out = {}
    with open_workbook(str(xlsb_path)) as wb:
        tr = _rows(wb, "Tracker")
        out["tracker"] = tracker(tr)
        out["fuel_trend"] = fuel_trend(tr)
        del tr
        out["grid_scoring_pre_vs_post"] = grid_scoring(_rows(wb, "Grid Scoring"))
        out["revenue_category"] = revenue_category(_rows(wb, "Rev Category Conversion"))
        cache = {}
        for sheet, table, style, dates in FAULT_SHEETS:
            rows = cache.setdefault(sheet, _rows(wb, sheet))
            hi = next(i for i, r in enumerate(rows[:10]) if any(isinstance(v, str) and v.strip() for v in r))
            out[table] = _frame(rows, hi, style, dates)
    return out


def load(target, xlsb_path, log=print) -> dict:
    counts = {}
    for name, df in build_tables(xlsb_path).items():
        if name != "tracker":
            df = df.infer_objects()
        df.to_sql(name, target, if_exists="replace", index=False, chunksize=1000, method="multi")
        counts[name] = len(df)
        log(f"  {name}: {len(df)} rows, {len(df.columns)} cols")
    return counts
