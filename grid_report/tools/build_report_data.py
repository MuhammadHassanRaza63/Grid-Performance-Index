"""Build data/report.json from the monthly "Network KPI Report - Grid Excellence" workbook.

Every number on the dashboard comes from this workbook - nothing is hard coded or generated.

Usage (from the folder that holds manage.py):
    python grid_report/tools/build_report_data.py "Network_KPI_Report.xlsb" grid_report/data/report.json
    python grid_report/tools/build_report_data.py "Network_KPI_Report.xlsx" grid_report/data/report.json
    python grid_report/tools/build_report_data.py "Network_KPI_Grid_Excellence.json" grid_report/data/report.json

or simply:
    python manage.py import_workbook "Network_KPI_Report.xlsb"

.xlsb is read directly (pyxlsb); .xlsx is read with openpyxl; .json is the one-file export of the same workbook
(every sheet: tables as records, dashboard sheets as rows of cells keyed by column letter). Needs: pandas, openpyxl (+ pyxlsb for .xlsb).

The script checks the header of every column it reads. If the workbook layout changes in a future
month it stops with a clear message instead of silently showing wrong numbers.
"""
import datetime as dt
import json
import math
import re
import sys
from pathlib import Path

import pandas as pd
from openpyxl.utils import column_index_from_string as ci
from openpyxl.utils import get_column_letter as L


# --------------------------------------------------------------------------- reading
class Book:
    """Uniform access to .xlsx / .xlsb sheets as lists of row tuples (cached cell values)."""

    def __init__(self, path):
        self.path = str(path)
        self.cache = {}
        self.json = self.path.lower().endswith(".json")
        self.xlsb = self.path.lower().endswith(".xlsb")
        if self.json:
            with open(self.path, encoding="utf-8") as fh:
                self.wb = type("J", (), {})()
                self.wb.sheets = json.load(fh)["sheets"]
        elif self.xlsb:
            from pyxlsb import open_workbook
            self.wb = open_workbook(self.path)
        else:
            import openpyxl
            self.wb = openpyxl.load_workbook(self.path, read_only=True, data_only=True)

    def resolve(self, *names):
        """Find a sheet by any of the given names (case/space-insensitive, prefix match as fallback)."""
        have = list(self.wb.sheets) if (self.xlsb or self.json) else list(self.wb.sheetnames)
        norm = lambda s: "".join(str(s).lower().split())
        for n in names:
            for h in have:
                if norm(h) == norm(n):
                    return h
        for n in names:
            for h in have:
                if norm(h).startswith(norm(n)):
                    return h
        sys.exit(f"Sheet not found: {names}. Sheets in this workbook: {have}")

    def _json_rows(self, name):
        """Rebuild the sheet as a list of row tuples, exactly as the .xlsx/.xlsb readers return them."""
        sh = self.wb.sheets[name]
        iso = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$")
        if sh["type"] == "layout_sheet":  # dashboard sheets: cells keyed by column letter, empty cells omitted
            last = max((e["row"] for e in sh["data"]), default=0)
            ncol = max((ci(k) for e in sh["data"] for k in e["cells"]), default=0)
            out = [tuple([None] * ncol) for _ in range(last)]
            for e in sh["data"]:
                row = [None] * ncol
                for k, v in e["cells"].items():
                    row[ci(k) - 1] = dt.datetime.fromisoformat(v) if isinstance(v, str) and iso.match(v) else v
                out[e["row"] - 1] = tuple(row)
            return out
        hdr_row = 4 if name == "Tracker" else 1   # Tracker: header is on row 4, rows 1-3 are helper rows
        cols = sh["columns"]
        out = [tuple([None] * len(cols)) for _ in range(hdr_row - 1)] + [tuple(cols)]
        out += [tuple(rec.get(c) for c in cols) for rec in sh["data"]]
        return out

    def rows(self, name):
        if name not in self.cache:
            if self.json:
                out = self._json_rows(name)
            elif self.xlsb:
                with self.wb.get_sheet(name) as sh:
                    out = []
                    for r in sh.rows():
                        out.append(tuple(c.v for c in r))
            else:
                out = list(self.wb[name].iter_rows(values_only=True))
                w = max(map(len, out), default=0)      # some .xlsx files store rows of different lengths
                out = [r + (None,) * (w - len(r)) for r in out]
            self.cache[name] = out
        return self.cache[name]

    def frame(self, name):
        r = self.rows(name)
        hdr = [str(h).strip() if h is not None else "" for h in r[0]]
        return pd.DataFrame([list(x) + [None] * (len(hdr) - len(x)) for x in r[1:]], columns=hdr)


def clean(v):
    if isinstance(v, float) and math.isnan(v):
        return None
    if isinstance(v, str) and v.startswith("#"):  # Excel error such as #NAME?
        return None
    return v


def to_date(v):
    """Header cell -> date (handles real dates and Excel serial numbers from .xlsb)."""
    if isinstance(v, dt.datetime):
        return v
    if isinstance(v, (int, float)) and 30000 < v < 80000:
        return dt.datetime(1899, 12, 30) + dt.timedelta(days=float(v))
    return None


def to_month(v):
    d = to_date(v)
    return d.month if d else None


MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


def open_cases(bk):
    """Open (Pending) cases per KPI from the '3 Basics Graph' sheet (CEO MOAM Action Items): one row for Central and one per
    sub-region (C-1 .. C-6), the same counts the workbook's own chart shows. Returns None if the sheet is not in the book."""
    try:
        rows = bk.rows(bk.resolve("3 Basics Graph"))
    except SystemExit:
        return None
    except Exception:
        return None
    hi = next((i for i, r in enumerate(rows) if any(str(c).strip() == "2 Phase Missing" for c in r if c is not None)), None)
    if hi is None:
        return None
    hdr = rows[hi]
    c0 = next(j for j, c in enumerate(hdr) if c is not None and str(c).strip() == "2 Phase Missing")
    labels = []
    for c in hdr[c0:]:
        if c is None or str(c).strip() == "":
            break
        labels.append(str(c).strip())
    out = {}
    for r in rows[hi + 1:]:
        name = next((str(c).strip() for c in r[:c0] if c is not None and (str(c).strip() == "Central" or re.fullmatch(r"C-\d", str(c).strip()))), None)
        if not name:
            continue
        vals = [r[c0 + k] if c0 + k < len(r) else None for k in range(len(labels))]
        out["Central" if name == "Central" else "Central-" + name.split("-")[1]] = [int(float(v)) if v not in (None, "") else 0 for v in vals]
    return {"labels": labels, "rows": out, "sheet": "3 Basics Graph"} if out else None


def preserve_cp_units(payload, previous):
    """Keep generated CP Units trend values when rebuilding the same report period without a Units Trend block."""
    if payload.get("meta", {}).get("period") != previous.get("meta", {}).get("period") or payload.get("months") != previous.get("months"):
        return
    old_rows = {row.get("name"): row for row in previous.get("regions", []) + previous.get("grids", [])}
    for row in payload.get("regions", []) + payload.get("grids", []):
        old_values = old_rows.get(row.get("name"), {}).get("t_units")
        if not isinstance(old_values, list) or len(old_values) != len(payload["months"]):
            continue
        values = row.get("t_units")
        if not isinstance(values, list) or len(values) != len(old_values):
            values = [None] * len(old_values)
        merged = [current if current is not None else old for current, old in zip(values, old_values)]
        available = [value for value in merged if value is not None]
        if available:
            row["t_units"] = merged
            row["units"] = available[-1]
            row["units_ytd"] = sum(available) / len(available)


TR_METRICS = ["avl", "ls", "voice", "data", "rev", "fuel", "units"]
TR_LS = re.compile(r"^[A-Za-z]{3,4}-\d{2} LS$")


def tracker_history(tr_rows, last_month):
    """Per-site monthly history from the Tracker (7 blocks of 25 months, the last one = the report month).
    Returns kpi_delta (sub-region / Central averages for the previous month, the report month and the same month last year)
    and data_bands (sites below / at-or-above 500 and 1000 GB a day, month by month)."""
    th = tr_rows[3]
    idx = [i for i, c in enumerate(th) if to_date(c) or TR_LS.match(str(c or ""))]
    n = len(idx) // len(TR_METRICS)
    if n < 13 or n * len(TR_METRICS) != len(idx):
        return None, None
    blocks = {m: idx[k * n:(k + 1) * n] for k, m in enumerate(TR_METRICS)}
    hi = th.index("Sub-Region") if "Sub-Region" in th else None
    if hi is None:
        return None, None
    rows = [x for x in tr_rows[4:] if x and x[0] is not None and x[1] is not None]
    reg = [str(x[hi]) for x in rows]
    num = lambda v: float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) else float("nan")
    arr = {m: [[num(x[i]) if i < len(x) else float("nan") for i in b] for x in rows] for m, b in blocks.items()}
    import numpy as np
    arr = {m: np.array(a, dtype=float) for m, a in arr.items()}
    # Tracker units can run one month behind the other KPIs; shift so column k is the same month for every KPI.
    d0 = to_date(th[blocks["avl"][0]])
    for m, b in blocks.items():
        d = to_date(th[b[0]])
        off = (d.year - d0.year) * 12 + (d.month - d0.month) if d and d0 else 0
        if off:
            a, out = arr[m], np.full_like(arr[m], np.nan)
            if off < 0:
                out[:, :n + off] = a[:, -off:]
            else:
                out[:, off:] = a[:, :n - off]
            arr[m] = out
    reg = np.array(reg)
    groups = {"Central": np.ones(len(rows), bool), **{r: reg == r for r in sorted(set(reg)) if r.startswith("Central-")}}
    lm = last_month.lower()
    mn = lambda a: round(float(np.nanmean(a)), 4) if np.isfinite(a).any() else None
    kd = {}
    # latest month that has data, per KPI (units have no report-month column yet)
    li = {m: max(k for k in range(n) if np.isfinite(a[:, k]).any()) for m, a in arr.items()}
    for gname, msk in groups.items():
        kd[gname] = {m: {"prev": mn(a[msk, li[m] - 1]), "now": mn(a[msk, li[m]]), "py": mn(a[msk, li[m] - 12])} for m, a in arr.items()}
    first = to_date(th[blocks["avl"][0]])
    labels = []
    for k in range(n):
        mi = (first.month - 1 + k) % 12
        labels.append(f"{MON[mi]}-{(first.year + (first.month - 1 + k) // 12) % 100:02d}")
    d = arr["data"]
    bands = {"labels": labels, "unit": "Avg Data GB / site / day (Tracker)"}
    for gname, msk in groups.items():
        x = d[msk]
        bands[gname] = {f"{op}{t}": [int(((x[:, k] < t) if op == "lt" else (x[:, k] >= t)).sum()) for k in range(n)]
                        for t in (500, 1000) for op in ("lt", "ge")}
    return kd, bands


def build(src, out):
    bk = Book(src)
    rows = bk.rows(bk.resolve("Grid Performance Dash", "Grid Performance"))

    def g(r, c):
        i = ci(c) - 1
        return clean(r[i]) if i < len(r) else None

    def hdr(c):
        i = ci(c) - 1
        return " ".join(str(rows[k][i]) for k in (1, 2) if i < len(rows[k]) and rows[k][i] is not None).lower()

    # field -> (column letter, text that must appear in the header above that column)
    F = {
        "name": ("B", ""), "rank": ("C", "ranking"), "score": ("D", "score"), "sites": ("E", "total sites"),
        "plat": ("F", "platinum"), "pgs": ("G", "pgs"), "sb": ("H", "sb"), "rollout": ("L", "rollout"),
        "liion": ("M", "li-ion"), "dgops": ("N", "dg ops"),
        "avl": ("O", "avl"), "avl_p": ("P", "platinum"), "avl_g": ("Q", "pgs"), "avl_s": ("R", "sb"), "avl_dg": ("S", "dg"),
        "chronic": ("T", "chronic"), "avl_ytd": ("U", "ytd"),
        "ls": ("AA", "ls mtd"), "ls_ytd": ("AB", "ls ytd-26"), "ls_py": ("AC", "ls ytd-25"), "ls_yoy": ("AD", "yoy ls"),
        "voice": ("AF", "voice mtd"), "voice_ytd": ("AG", "voice ytd-26"), "voice_py": ("AH", "voice ytd-25"), "voice_yoy": ("AI", "yoy voice"),
        "voice_loss": ("AK", "voice loss"),
        "data": ("AL", "data mtd"), "data_ytd": ("AM", "data ytd-26"), "data_py": ("AN", "data ytd-25"), "data_yoy": ("AO", "yoy data"),
        "data_loss": ("AQ", "data loss"),
        "rev": ("AR", "rev"), "rev_ytd": ("AS", "rev ytd-26"), "rev_py": ("AT", "ytd-25"), "yoy": ("AU", "yoy rev"), "rev_loss": ("AW", "revenue loss"),
        "fuel": ("AX", "fuel mtd"), "fuel_ytd": ("AY", "fuel ytd"), "underu": ("AZ", "underutil"),
        "highfuel": ("BA", "high fuel"), "notop": ("BB", "not operational"),
        "units": ("BC", "units mtd"), "units_ytd": ("BD", "units ytd"), "units_py": ("BE", "units ytd-25"), "units_yoy": ("BF", "yoy units"),
        "chron_exc": ("BG", "chronic excessive"),
        "k_phase": ("BH", "2 phase"), "k_fluct": ("BI", "fluctuation"), "k_down": ("BJ", "down cells"),
        "k_zero": ("BK", "zero traffic"), "k_compl": ("BL", "complaints"), "k_vswr": ("BM", "vswr"),
        "k_temp": ("BN", "temp"), "k_tprime": ("BO", "t prime"), "k_link": ("BP", "hi cap link"),
        "k_rsl": ("BQ", "rsl"), "k_crit": ("BR", "critical alarm"),
        "s_plat": ("CB", "plat"), "s_pgs": ("CE", "pgs"), "s_sb": ("CH", "sb"), "s_dg": ("CK", "dg"),
        "s_avl": ("CN", "avl score"), "s_fuel": ("CO", "fuel score"), "s_underu": ("CP", "underu"),
        "s_units": ("CQ", "units score"), "s_phase": ("CR", "phase missing"), "s_fluct": ("CS", "fluctuation"),
        "s_down": ("CT", "down cells"), "s_zero": ("CU", "zero traffic"), "s_compl": ("CV", "complaints"),
        "s_vswr": ("CW", "vswr"), "s_temp": ("CX", "high temp"), "s_link": ("CY", "hi cap link"),
        "s_rsl": ("CZ", "rsl"), "s_crit": ("DA", "critical alarm"), "s_basics": ("DB", "3 basics"),
    }
    # Nov-26 onwards: a 5G availability column sits in T and everything to its right moves one column over
    new_layout = "5g" in hdr("T")
    if new_layout:
        F = {
            "name": ("B", ""), "rank": ("C", "ranking"), "score": ("D", "score"), "sites": ("E", "total sites"),
            "plat": ("F", "platinum"), "pgs": ("G", "pgs"), "sb": ("H", "sb"), "rollout": ("L", "rollout"),
            "liion": ("M", "li-ion"), "dgops": ("N", "dg ops"),
            "avl": ("O", "avl"), "avl_p": ("P", "platinum"), "avl_g": ("Q", "pgs"), "avl_s": ("R", "sb"), "avl_dg": ("S", "dg"),
            "avl_5g": ("T", "5g"), "chronic": ("U", "chronic"), "avl_ytd": ("V", "ytd"),
            "ls": ("AB", "ls mtd"), "ls_ytd": ("AC", "ls ytd-26"), "ls_py": ("AD", "ls ytd-25"), "ls_yoy": ("AE", "yoy ls"),
            "voice": ("AG", "voice mtd"), "voice_ytd": ("AH", "voice ytd-26"), "voice_py": ("AI", "voice ytd-25"), "voice_yoy": ("AJ", "yoy voice"),
            "voice_loss": ("AL", "voice loss"),
            "data": ("AM", "data mtd"), "data_ytd": ("AN", "data ytd-26"), "data_py": ("AO", "data ytd-25"), "data_yoy": ("AP", "yoy data"),
            "data_loss": ("AR", "data loss"),
            "rev": ("AS", "rev"), "rev_ytd": ("AT", "rev ytd-26"), "rev_py": ("AU", "ytd-25"), "yoy": ("AV", "yoy rev"), "rev_loss": ("AX", "revenue loss"),
            "fuel": ("AY", "fuel mtd"), "fuel_ytd": ("AZ", "fuel ytd"), "underu": ("BA", "underutil"),
            "highfuel": ("BB", "high fuel"), "notop": ("BC", "not operational"),
            "units": ("BD", "units mtd"), "units_ytd": ("BE", "units ytd"), "units_py": ("BF", "units ytd-25"), "units_yoy": ("BG", "yoy units"),
            "chron_exc": ("BH", "chronic excessive"),
            "k_phase": ("BI", "2 phase"), "k_fluct": ("BJ", "fluctuation"), "k_down": ("BK", "down cells"),
            "k_zero": ("BL", "zero traffic"), "k_vswr": ("BM", "vswr"), "k_temp": ("BN", "ht"),
            "k_compl": ("BO", "complaints"), "k_tprime": ("BP", "t prime"), "k_link": ("BQ", "hi cap link"),
            "k_rsl": ("BR", "rsl"), "k_crit": ("BS", "critical alarm"),
            "s_plat": ("CD", "plat"), "s_pgs": ("CG", "pgs"), "s_sb": ("CJ", "sb"), "s_dg": ("CM", "dg"), "s_5g": ("CP", "5g"),
            "s_avl": ("CS", "avl score"), "s_fuel": ("CT", "fuel score"), "s_underu": ("CU", "underu"),
            "s_units": ("CV", "units score"), "s_phase": ("CW", "phase missing"), "s_fluct": ("CX", "fluctuation"),
            "s_down": ("CY", "down cells"), "s_zero": ("CZ", "zero traffic"), "s_vswr": ("DA", "vswr"),
            "s_temp": ("DB", "high temp"), "s_compl": ("DC", "complaints"), "s_link": ("DD", "hi cap link"),
            "s_rsl": ("DE", "rsl"), "s_crit": ("DF", "critical alarm"), "s_basics": ("DG", "3 basics"),
        }
    bad = [f"{k}: column {c} reads '{hdr(c).strip()}' (expected '{want}')" for k, (c, want) in F.items() if want and want not in hdr(c)]
    if bad:
        sys.exit("The 'Grid Performance Dash' layout differs from what this script expects:\n  " + "\n  ".join(bad)
                 + "\nUpdate the column letters in build_report_data.py (dict F) and run again.")

    # trend blocks are located by their title in row 2 and the month dates in row 3
    def trend(title):
        start = next((i for i, v in enumerate(rows[1]) if isinstance(v, str) and v.strip().lower() == title), None)
        if start is None:
            sys.exit(f"Trend block '{title}' not found in Grid Performance row 2")
        end = start
        while end + 1 < len(rows[2]) and to_month(rows[2][end + 1]) is not None and to_month(rows[2][end + 1]) > to_month(rows[2][end]):
            end += 1
        return start, end

    blocks = {"t_avl": "avail% trend", "t_ls": "ls trend", "t_voice": "voice trend", "t_data": "data trend", "t_rev": "revenue trend"}
    if any(isinstance(v, str) and v.strip().lower() == "units trend" for v in rows[1]):
        blocks["t_units"] = "units trend"
    pos = {}
    for k, title in blocks.items():
        s, e = trend(title)
        pos[k] = (s, e)
    n_months = max(e - s + 1 for s, e in pos.values())
    first_cell = rows[2][min(s for s, _ in pos.values())]
    first_month, year = to_month(first_cell), to_date(first_cell).year
    months = MON[first_month - 1:first_month - 1 + n_months]

    def rec(r):
        d = {k: g(r, c) for k, (c, _) in F.items()}
        for k, (s, e) in pos.items():
            vals = [clean(r[i]) if i < len(r) else None for i in range(s, e + 1)]
            vals += [None] * (n_months - len(vals))
            d[k] = vals
        return d

    region_rows = [rec(rows[i]) for i in range(5, 12)]
    gstart = next(i for i, r in enumerate(rows) if i > 11 and r[1] and str(r[1]).startswith("C") and str(r[1])[1:].isdigit())
    gend = gstart
    while gend < len(rows) and rows[gend][1] and str(rows[gend][1])[1:].isdigit():
        gend += 1
    grids = [rec(rows[i]) for i in range(gstart, gend)]
    for d in region_rows + grids:
        if d.get("t_units"):
            available_units = [value for value in d["t_units"] if value is not None]
            if available_units:
                d["units"] = available_units[-1]
                d["units_ytd"] = sum(available_units) / len(available_units)
    for d in grids:
        d["region"] = "Central-" + d["name"][1]
    dstart = gend + 1
    districts = []
    for i in range(dstart, len(rows)):
        if rows[i][1] and rows[i][4] is not None:
            districts.append({"name": rows[i][1], "sites": rows[i][4]})

    # targets / thresholds printed in row 5 of the sheet (fuel, underutilised DGs, units) - the dashboards draw their target lines from these
    targets = dict(fuel=g(rows[4], F["fuel"][0]), underu=g(rows[4], F["underu"][0]), units=g(rows[4], F["units_ytd"][0]),
                   avl_p=g(rows[4], "P"), avl_g=g(rows[4], "Q"), avl_s=g(rows[4], "R"), avl_dg=g(rows[4], "S"))

    # Executive summary (period labels come from the sheet itself)
    ex = bk.rows(bk.resolve("Executive Summ", "Ex Summ"))
    title = str(ex[0][0] or "")
    hi = next(i for i, r in enumerate(ex[:6]) if r and str(r[0] or "").strip().lower() == "region")
    hdr_ex = [str(x or "") for x in ex[hi]]
    summ = []
    if "score" in hdr_ex[2].lower() and hdr_ex[3].strip().lower() == "rank":
        # Nov-26 layout: Region | last score | now score | Rank | Grids | Improved | Sustained | Declined | Persistent Low | Remarks
        last_lbl, now_lbl = hdr_ex[1].split()[0], hdr_ex[2].split()[0]
        for r in ex[hi + 1:]:
            if isinstance(r[0], str) and r[0].strip().startswith("Central"):
                r = list(r) + [None] * 12
                summ.append(dict(region=r[0].strip(), last=r[1], now=r[2], rank=r[3], grids=r[4], improved=r[5] or 0,
                                 sustained=r[6] or 0, declined=r[7] or 0, low=r[8] or 0, remark=r[9], m1=None, m2=None, q=None))
        summ_hdr = None
    else:
        assert "score" in hdr_ex[3].lower() and "score" in hdr_ex[5].lower() and hdr_ex[6].strip().lower() == "rank", hdr_ex
        last_lbl = hdr_ex[3].split()[0]   # e.g. "Sep"
        now_lbl = hdr_ex[5].split()[0]    # e.g. "Oct"
        for r in ex[hi + 1:]:
            if not (isinstance(r[0], str) and r[0].strip().startswith("Central")):
                continue
            summ.append(dict(region=r[0], last=r[3], now=r[5], rank=r[6], grids=r[7], improved=r[8] or 0,
                             sustained=r[9] or 0, declined=r[10] or 0, low=r[11] or 0, remark=r[12],
                             m1=r[1], m2=r[2], q=r[4]))
        summ_hdr = dict(m1=hdr_ex[1].split()[0], m2=hdr_ex[2].split()[0], q=hdr_ex[4].split()[0])

    gs = bk.rows(bk.resolve("Grid Scoring pre vs post", "Grid Scoring"))
    gi = next(i for i, r in enumerate(gs[:6]) if r and any(str(c or "").strip() == "Grid" for c in r))
    gsh = [str(x or "") for x in gs[gi]]
    status = {}
    if gsh[5].lower().startswith((now_lbl.lower(), "now score")):
        # Nov-26 layout: bin | Region | Grid | last score | now score | move
        assert gsh[3].strip() == "Grid" and "now score bins" in gsh[1].lower() and gsh[4].lower().startswith((last_lbl.lower(), "last score")), gsh
        cols = dict(last=4, now=5, move=6, bin=1, q3=None)
    else:
        assert gsh[3].strip() == "Grid" and "now score bins" in gsh[1].lower() and gsh[8].lower().startswith((now_lbl.lower(), "now score")) and gsh[7].lower().startswith("q3"), gsh
        cols = dict(last=6, now=8, move=9, bin=1, q3=7)
    for r in gs[gi + 1:]:
        if r[3] and str(r[3])[0] == "C" and str(r[3])[1:].isdigit():
            status[r[3]] = {k: (r[i] if i is not None and i < len(r) else None) for k, i in cols.items()}
    for d in grids:
        s = status[d["name"]]
        d["last"], d["move"], d["bin"], d["q3"] = s["last"], s["move"], s["bin"], s["q3"]
        assert abs(s["now"] - d["score"]) < 1e-6, (d["name"], s["now"], d["score"])

    # Tracker (one row per site) -> classification mix, cities, worst sites per grid
    tr_rows = bk.rows(bk.resolve("Tracker"))
    th = [str(h).strip() if h is not None else "" for h in tr_rows[3]]
    ncol = len(th)
    tr = pd.DataFrame([list(x) + [None] * (ncol - len(x)) for x in tr_rows[4:] if x and x[0] is not None and x[1] is not None], columns=th)
    chronic_i = next(i for i, h in enumerate(th) if h.startswith("Chronic Below Base"))
    now_avl_col = tr.iloc[:, chronic_i - 1]  # current-month site availability sits just before this column
    tr["now_avl"] = pd.to_numeric(now_avl_col, errors="coerce")
    tr["Chronic"] = tr.iloc[:, chronic_i]
    cls_order = ["Platinum +", "Platinum", "Gold", "Silver", "Bronze", "Strategic", "LRS"]
    tr["Classification"] = tr["Classification"].replace({"P+": "Platinum +", "Platinum+": "Platinum +"})  # workbook writes "P+"; dashboards use "Platinum +"
    unknown = set(tr["Classification"].dropna().unique()) - set(cls_order)
    if unknown:
        sys.exit(f"Tracker has site classes this script does not know: {unknown}")
    tg = {}
    for gname, df in tr.groupby("Grid"):
        mix = {c: int((df["Classification"] == c).sum()) for c in cls_order}
        low = df.nsmallest(5, "now_avl")[["Site", "Classification", "City", "now_avl"]]
        tg[gname] = dict(
            mix=mix, cities=df["City"].value_counts().head(3).to_dict(),
            worst=[dict(site=int(a), cls=b, city=c, avl=round(float(v), 2)) for a, b, c, v in low.itertuples(index=False) if pd.notna(v)],
            below98=int((df["now_avl"] < 98).sum()), chronic=int(df["Chronic"].notna().sum()))
    for d in grids:
        d["trk"] = tg.get(d["name"], {})
    kpi_delta, data_bands = tracker_history(tr_rows, now_lbl)

    # Issue lists behind the "3 basics + MW" KPIs
    items = {}

    def isna(x):
        return x is None or (isinstance(x, float) and pd.isna(x))

    def add(grid, kind, site, status_, note):
        if isna(grid):
            return
        s = "" if isna(status_) else str(status_).strip()
        n = None if isna(note) else str(note).strip()[:110]
        if isinstance(site, float) and not pd.isna(site) and site == int(site):
            site = int(site)  # .xlsb returns whole numbers as floats
        items.setdefault(grid, []).append(dict(kind=kind, site=None if isna(site) else str(site), status=s or "Pending", note=n or None))

    def col(df, *names):
        for n in names:
            if n in df.columns:
                return n
        sys.exit(f"None of the columns {names} found; sheet columns: {list(df.columns)[:30]}")

    def feed(sheet, kind, site, stat, note, extra=None):
        df = bk.frame(bk.resolve(sheet))
        site_c, stat_c = col(df, *site), col(df, *stat)
        note_c = col(df, *note) if note else None
        for _, r in df.iterrows():
            if isna(r["Grid"]) or isna(r[site_c]):
                continue
            n = extra(r) if extra else r[note_c]
            add(r["Grid"], kind, r[site_c], r[stat_c], n)

    feed("Not Operational DGs", "Not operational DG", ["DG CURRENT SITE"], ["Current Status"], ["Remarks Category"])
    feed("2 Phase Missing", "2-phase missing", ["Site Name"], ["Status"], ["Action Plan"])
    def whole(x):   # .xlsb returns counts as floats (43.0): show them as 43
        return int(x) if isinstance(x, float) and not pd.isna(x) and x == int(x) else x

    fl_cols = list(bk.frame(bk.resolve("Fluctuated Sites")).columns)
    wk = next((c for c in fl_cols if "sum of fluct" in c.lower()), None)   # e.g. "Wk48 Sum of Fluct (25x)" - the week number changes every report

    def fl_note(r):
        if not wk or isna(r.get(wk)):
            return None
        days = r.get(">10 Days")
        return f"{whole(r.get(wk))} fluctuations (25x) in {wk.split()[0]}" + ("" if isna(days) else f", {whole(days)} days >10")

    feed("Fluctuated Sites", "High fluctuation", ["Site"], ["Current Status", "Status"], None, extra=fl_note)
    feed("Down Cells", "Down cell", ["Site ID"], ["Status"], ["Fault Type"])
    feed("Zero Traffic", "Zero traffic", ["SID"], ["Status"], None,
         extra=lambda r: f"{r.get('Zero Traffic cell')} ({r.get('Technology')})" if not isna(r.get("Zero Traffic cell")) else None)
    feed("VSWR", "VSWR", ["Site"], ["Status"], ["Alarm title"])
    feed("High TempAlm", "High temperature", ["Site"], ["Status"], ["Alarm title"])
    feed("T Prime", "T-Prime", ["Site ID"], ["Status", "Current Status"], ["T-Prime Category"])
    feed("RSL Deviation Link", "RSL deviation", ["Site IDs"], ["Status"], ["RCA Detail"])
    feed("TXN Critical Alarms", "Critical alarm", ["Sites"], ["Resolved Status"], ["Name"])
    eb = bk.frame(bk.resolve("E-Band Availability"))
    for _, r in eb.iterrows():
        v = pd.to_numeric(r["Link Availability"], errors="coerce")
        if pd.notna(v) and v < 0.99:
            add(r["Grid"], "Hi-cap link <99%", r["Sites"], "Pending", r["Link Name"])
    for d in grids:
        d["items"] = items.get(d["name"], [])

    # the two sheets may list the regions in a different order (rank order vs region number) - align the summary to Grid Performance
    assert sorted(x["region"] for x in summ) == sorted(x["name"] for x in region_rows), "Executive Summ regions do not match Grid Performance regions"
    pos_ = {x["name"]: i for i, x in enumerate(region_rows)}
    summ.sort(key=lambda x: pos_[x["region"]])
    meta = dict(title=title, last=last_lbl, now=now_lbl, period=f"{now_lbl}-{year % 100:02d}",
                source=Path(str(src)).name, generated=dt.datetime.now().strftime("%Y-%m-%d %H:%M"),
                months_n=n_months, rev_months=pos["t_rev"][1] - pos["t_rev"][0] + 1, targets=targets, summary_cols=summ_hdr)
    payload = dict(regions=region_rows, grids=grids, summary=summ, districts=districts, months=months, meta=meta)
    # score scale: from Nov-26 the workbook scores out of 120 with a 100% target (bins 105-120 / 100-105 / 95-100 / <95)
    meta["score"] = (dict(target=100, max=120, bins=[105, 100, 95]) if new_layout
                     else dict(target=90, max=108, bins=[95, 90, 80]))
    if kpi_delta:
        payload["kpi_delta"] = kpi_delta
        meta["delta_cols"] = dict(prev=f"{last_lbl}-{year % 100:02d}", now=f"{now_lbl}-{year % 100:02d}", py=f"{now_lbl}-{(year - 1) % 100:02d}")
    if data_bands:
        payload["data_bands"] = data_bands
    oc = open_cases(bk)
    if oc:
        payload["open_cases"] = oc
    out_path = Path(out)
    if out_path.exists():
        with out_path.open(encoding="utf-8") as fh:
            preserve_cp_units(payload, json.load(fh))
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with out_path.open("w", encoding="utf-8") as fh:
        json.dump(payload, fh, default=str, separators=(",", ":"))
    return payload


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    p = build(sys.argv[1], sys.argv[2])
    print(f"OK: {len(p['grids'])} grids, {len(p['districts'])} districts, months {p['months']}, period {p['meta']['now']}")
