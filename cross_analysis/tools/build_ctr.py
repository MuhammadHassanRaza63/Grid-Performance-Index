"""Builds cross_analysis/data/ctr.json for the CTR Savings tab of /cross/ from
"CTR Saving Activities Aug25 to Y2026_Final.xlsx" (sheet "CTR Master", one row per activity, V11.7 logic).

Every number on the page is a sum / count / ratio of these rows, worked out in the browser for the chosen filters.
Nothing is typed in by hand.

usage (from the folder that holds manage.py):
    python cross_analysis/tools/build_ctr.py ["path/to/CTR Saving Activities ....xlsx"]
"""
import datetime as dt
import glob
import json
import sys
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "cross_analysis" / "data" / "ctr.json"
UNITS_RATE, FUEL_RATE = 60.0, 360.0          # PKR per kWh / per litre (CTR Settings: UnitsRate, FuelRate)
FIRST_ROW = 5                                # CTR Master: 4 header rows

# CTR Master column index (0-based) -> field
C = {
    "site": 0, "reg": 1, "main": 2, "init": 3, "act": 4, "status": 5, "ten": 6,
    "kpi": 297, "chg": 298, "perf": 299, "counted": 304, "rated": 571, "uniq": 782, "bar": 325,
    "rg": 64, "rn": 65, "fg": 75, "fn": 76, "ug": 86, "un": 87, "tg": 88, "tn": 89,
    "sg": 793, "sn": 794,
    "cp": 34, "cr": 37, "dp": 40, "dr": 44, "vp": 48, "vr": 52, "rp": 56, "rr": 60,
    "fp": 66, "fr": 70, "up": 77, "ur": 81, "ud": 82, "fd": 71,
    "c97b": 591, "c97r": 592,
    "rly": 593, "rpm": 594, "rlm": 595, "uly": 596, "upm": 597, "ulm": 598, "fly": 599, "fpm": 600, "flm": 601,
    "ucnt": 546, "fcnt": 547, "rcnt": 548, "ccnt": 549, "siteb": 317, "kp": 536, "kr": 537,
    # post-fix averages (Pre / Post / Recent views)
    "cpo": 35, "dpo": 41, "vpo": 49, "rpo": 57, "fpo": 67, "upo": 78,
    # fix month of each KPI (1 = Oct-24) and "site used in KPI views" flags (each site once)
    "xc": 345, "xd": 380, "xv": 415, "xr": 450, "xf": 485, "xu": 520,
    "kc": 609, "kd": 612, "kv": 615, "kr2": 618, "kf": 621, "ku": 624,
    # quadrant (revenue change x, cell availability recent y): A&R pair, other pair
    "qxa": 649, "qya": 650, "qxo": 651, "qyo": 652, "cac": 653,
    # revenue category before / now, site counted once
    "rcb": 822, "rcn": 823, "rc1": 824,
}
N_MONTHS = 25                                # Oct-24 .. Oct-26 (Dash Calc month index 1..25)
REAL_UNITS, REAL_FUEL, REAL_REV = 672, 697, 722      # "... realised – month 1 (rule C)"
SER_CELL, SER_DATA, SER_VOICE, SER_REV, SER_FUEL, SER_UNITS = 95, 124, 153, 182, 211, 240   # monthly KPI history from Oct-24 (Jun-24 + 4)


def num(v):
    if isinstance(v, bool):
        return 1.0 if v else 0.0
    if isinstance(v, (int, float)):
        return float(v)
    try:
        return float(str(v).replace(",", ""))
    except (TypeError, ValueError):
        return None


def r(v, d=2):
    v = num(v)
    return None if v is None else round(v, d)


def text(v):
    return "" if v is None else str(v).strip()


def series(row, start, d=1):
    out = [r(row[start + i], d) if start + i < len(row) else None for i in range(N_MONTHS)]
    return out if any(x not in (None, 0) for x in out) else None


def month_idx(v):
    """date (or Excel serial day number) -> 0..24 index from Oct-24"""
    if isinstance(v, (int, float)) and not isinstance(v, bool) and v > 30000:
        v = dt.date(1899, 12, 30) + dt.timedelta(days=int(v))
    if isinstance(v, (dt.date, dt.datetime)):
        i = (v.year - 2024) * 12 + v.month - 10
        return i if 0 <= i < N_MONTHS else None
    return None


def build(src):
    wb = openpyxl.load_workbook(src, read_only=True, data_only=True)
    ws = wb["CTR Master"]
    rows = []
    for row in ws.iter_rows(min_row=FIRST_ROW, values_only=True):
        if not row or row[0] is None or text(row[C["status"]]) != "Closed" or num(row[C["siteb"]]):
            continue          # DNR Site B rows are counted inside their Site A row (as on the CTR Dashboard)
        a = {
            "site": text(row[C["site"]]).removesuffix(".0"), "reg": text(row[C["reg"]]), "main": text(row[C["main"]]),
            "init": text(row[C["init"]]), "act": text(row[C["act"]]), "ten": text(row[C["ten"]]).removesuffix(".0"),
            "kpi": text(row[C["kpi"]]), "perf": text(row[C["perf"]]), "m": month_idx(row[C["bar"]]),
            "cnt": 1 if num(row[C["counted"]]) or text(row[C["counted"]]).lower() in ("yes", "true") else 0,
            "rated": 1 if num(row[C["rated"]]) else 0, "uq": 1 if num(row[C["uniq"]]) else 0,
            "chg": r(row[C["chg"]], 5),
        }
        for k in ("rg", "rn", "fg", "fn", "ug", "un", "tg", "tn", "sg", "sn", "rp", "rr", "rly", "rpm", "rlm"):
            a[k] = r(row[C[k]], 0)
        for k in ("cp", "cr", "dp", "dr", "vp", "vr", "fp", "fr", "up", "ur", "ud", "fd", "kp", "kr", "uly", "upm", "ulm", "fly", "fpm", "flm"):
            a[k] = r(row[C[k]], 2)
        for k in ("c97b", "c97r", "ucnt", "fcnt", "rcnt", "ccnt"):
            a[k] = 1 if num(row[C[k]]) else 0
        # PKR realised each month by type: units x rate, fuel x rate, revenue (Dash Calc rows 5-8)
        for key, start, rate in (("pu", REAL_UNITS, UNITS_RATE), ("pf", REAL_FUEL, FUEL_RATE), ("pr", REAL_REV, 1.0)):
            sr_ = series(row, start, 2)
            if sr_:
                a[key] = [round((v or 0) * rate) for v in sr_]
        for k in ("cpo", "dpo", "vpo", "fpo", "upo", "cac"):
            a[k] = r(row[C[k]], 2)
        a["rpo"] = r(row[C["rpo"]], 0)
        for k in ("xc", "xd", "xv", "xr", "xf", "xu"):
            v = num(row[C[k]])
            if v:
                a[k] = int(v)
        for k in ("kc", "kd", "kv", "kr2", "kf", "ku", "rc1"):
            if num(row[C[k]]):
                a[k] = 1
        qa = num(row[C["qxa"]]) is not None
        qx, qy = (row[C["qxa"]], row[C["qya"]]) if qa else (row[C["qxo"]], row[C["qyo"]])
        if num(qx) is not None and num(qy) is not None:
            a["qx"], a["qy"], a["qa"] = r(qx, 4), r(qy, 4), 1 if qa else 0
        a["rcb"], a["rcn"] = text(row[C["rcb"]]), text(row[C["rcn"]])
        for key, start, d in (("sc", SER_CELL, 2), ("sd", SER_DATA, 1), ("sv", SER_VOICE, 1), ("sr", SER_REV, 0), ("sf", SER_FUEL, 1), ("su", SER_UNITS, 0)):
            s = series(row, start, d)
            if s:
                a[key] = s
        rows.append({k: v for k, v in a.items() if v not in (None, "")})
    months = [(dt.date(2024, 10, 1) + dt.timedelta(days=32 * i)).replace(day=1).strftime("%b-%y") for i in range(N_MONTHS)]
    out = {"months": months, "rates": {"units": UNITS_RATE, "fuel": FUEL_RATE}, "rows": rows,
           "source": Path(src).name}
    OUT.write_text(json.dumps(out, separators=(",", ":")), encoding="utf-8")
    return out


if __name__ == "__main__":
    src = sys.argv[1] if len(sys.argv) > 1 else next(p for p in glob.glob(str(ROOT / "chat_agent" / "data" / "CTR Saving*.xlsx"))
                                                       if not Path(p).name.startswith("~$"))
    d = build(src)
    print(f"{len(d['rows'])} closed activities -> {OUT} ({OUT.stat().st_size / 1e6:.2f} MB)")
