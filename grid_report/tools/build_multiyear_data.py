"""Build data/multiyear.json (25 months ending in the report month, e.g. Nov-2024 .. Nov-2026) for the "YoY Impact" tab
of the Analysis page.

Source: the monthly workbook "Network KPI Reports - Grid Excellence" (.xlsb / .xlsx, or its JSON export)
(sheet "Tracker" = one row per site, with a 25-month history for every KPI).
Nothing is typed in by hand - every number is an average / count of the Tracker rows.

Usage (from the folder that holds manage.py):
    python grid_report/tools/build_multiyear_data.py Network_KPI_Grid_Excellence.json grid_report/data/multiyear.json
or:
    python manage.py import_json Network_KPI_Grid_Excellence.json
"""
import json
import re
import sys
from pathlib import Path

import numpy as np
import pandas as pd

MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
N = 25
MIN_GRID_SITES = 5
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T")
LS_RE = re.compile(r"^[A-Za-z]{3,4}-\d{2} LS$")
CLS_ORDER = ["Platinum +", "Platinum", "Gold", "Silver", "Bronze", "Strategic", "LRS"]
# metric key -> block order inside the Tracker sheet (avail, load shedding, voice, data, revenue, fuel, unit consumption)
METRICS = ["avl", "ls", "voice", "data", "rev", "fuel", "units"]
REGION_COLS = ("Sub Region", "SubRegion", "Sub-Region", "Subregion", "Sub region", "Region")



def windows(first_month, first_year):
    """Labels and comparison windows for 25 months starting at first_month/first_year (1-based month).
    Keys use the report month name, e.g. nov24 / nov25 / nov26, jan_nov25 / jan_nov26."""
    lab = [f"{MON[(first_month - 1 + i) % 12]}-{(first_year + (first_month - 1 + i) // 12) % 100:02d}" for i in range(N)]
    ix = {l: i for i, l in enumerate(lab)}
    end = lab[-1]
    mo, yy = end.split("-")[0], int(end.split("-")[1])
    k = mo.lower()
    at = lambda m, y: ix.get(f"{m}-{y:02d}")
    clamp = lambda a, b: (a if a is not None else 0, b)
    w = {
        f"{k}{yy - 2}": (0, 0),
        f"q4_{yy - 2}": clamp(at("Oct", yy - 2), at("Dec", yy - 2)),
        f"y{yy - 1}": (at("Jan", yy - 1), at("Dec", yy - 1)),
        f"jan_{k}{yy - 1}": (at("Jan", yy - 1), at(mo, yy - 1)),
        f"{k}{yy - 1}": (at(mo, yy - 1), at(mo, yy - 1)),
        f"q4_{yy - 1}": (at("Oct", yy - 1), at("Dec", yy - 1)),
        f"jan_{k}{yy}": (at("Jan", yy), N - 1),
        f"{k}{yy}": (N - 1, N - 1),
        f"last3_{yy}": (N - 3, N - 1),
        f"q3_{yy - 1}": (at("Jul", yy - 1), at("Sep", yy - 1)),
        f"q3_{yy}": (at("Jul", yy), at("Sep", yy)),
    }
    return lab, {a: b for a, b in w.items() if b[0] is not None and b[1] is not None}


def _is_month(c):
    if DATE_RE.match(str(c)) or LS_RE.match(str(c)):
        return True
    return isinstance(c, (int, float)) and not isinstance(c, bool) and 30000 < c < 80000   # .xlsb: dates are Excel serials


def _first_month(c):
    import datetime as dt
    if isinstance(c, (int, float)):
        d = dt.datetime(1899, 12, 30) + dt.timedelta(days=float(c))
    else:
        d = dt.datetime.fromisoformat(str(c)[:19])
    return d.month, d.year


def month_blocks(columns):
    """Positions of the seven 25-month blocks (avail, LS, voice, data, revenue, fuel, units)."""
    idx = [i for i, c in enumerate(columns) if _is_month(c)]
    if len(idx) != N * len(METRICS):
        sys.exit(f"Expected {N * len(METRICS)} monthly columns in Tracker ({len(METRICS)} KPIs x {N} months), found {len(idx)}")
    blocks = [idx[k * N:(k + 1) * N] for k in range(len(METRICS))]
    # sanity: the LS block is the one whose headers say "LS"
    if not all(LS_RE.match(str(columns[i])) for i in blocks[1]):
        sys.exit("Tracker column order changed: the second monthly block is no longer the load-shedding block")
    return dict(zip(METRICS, blocks))


def rnd(x, d=4):
    return None if x is None or (isinstance(x, float) and np.isnan(x)) else round(float(x), d)


def win_mean(arr2d, a, b):
    """Mean over sites and months a..b (site-month cells that are empty are ignored)."""
    v = arr2d[:, a:b + 1]
    return rnd(np.nanmean(v)) if np.isfinite(v).any() else None


def series(arr2d):
    return [rnd(np.nanmean(arr2d[:, i])) if np.isfinite(arr2d[:, i]).any() else None for i in range(N)]


W = {}


def aggregate(sub):
    """sub: dict metric -> (sites x 25) array. Returns windows + 25-month series for each metric."""
    out = {}
    for m, a in sub.items():
        out[m] = dict(series=series(a), **{k: win_mean(a, *rng) for k, rng in W.items()})
    return out


def _load(src):
    """-> (Tracker columns, Tracker records as lists, {sheet: (columns, records)} for the other table sheets)."""
    if str(src).lower().endswith(".json"):
        data = json.load(open(src, encoding="utf-8"))["sheets"]
        tr = data["Tracker"]
        others = {n: (sh["columns"], [[r.get(c) for c in sh["columns"]] for r in sh["data"]])
                  for n, sh in data.items() if sh.get("type") == "table" and n != "Tracker"}
        return tr["columns"], [[r.get(c) for c in tr["columns"]] for r in tr["data"]], others
    try:
        from grid_report.tools.build_report_data import Book
    except ImportError:   # run as a script from the project folder
        sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
        from grid_report.tools.build_report_data import Book
    bk = Book(src)
    rows = bk.rows(bk.resolve("Tracker"))
    cols = list(rows[3])
    recs = [list(r) + [None] * (len(cols) - len(r)) for r in rows[4:] if r]
    others = {}
    for n in FAULT_SHEETS:
        try:
            df = bk.frame(bk.resolve(n))
        except SystemExit:
            continue
        df = df.loc[:, [c for c in df.columns if c]]
        recs_ = [[None if (isinstance(v, float) and np.isnan(v)) else v for v in r] for r in df.itertuples(index=False)]
        recs_ = [r for r in recs_ if any(v not in (None, "") for v in r)]
        others[n] = (list(df.columns), recs_)
    return cols, recs, others


FAULT_SHEETS = ["Not Operational DGs", "2 Phase Missing", "Fluctuated Sites", "Down Cells", "Zero Traffic", "VSWR",
                "High TempAlm", "T Prime", "E-Band Availability", "RSL Deviation Link", "TXN Critical Alarms"]


def build(src, out):
    cols, recs, others = _load(src)
    blocks = month_blocks(cols)
    labels, w = windows(*_first_month(cols[blocks["avl"][0]]))
    W.clear(); W.update(w)
    uniq = [f"{c}__{i}" for i, c in enumerate(cols)]
    df = pd.DataFrame(recs, columns=uniq)
    df.columns = cols
    df = df[df["Site"].notna() & df["Classification"].notna()].copy()
    df["Classification"] = df["Classification"].replace({"P+": "Platinum +", "Platinum+": "Platinum +"})
    unknown = set(df["Classification"].unique()) - set(CLS_ORDER)
    if unknown:
        sys.exit(f"Tracker has site classes this script does not know: {unknown}")

    arr = {m: df.iloc[:, blocks[m]].apply(pd.to_numeric, errors="coerce").to_numpy(dtype=float) for m in METRICS}
    # a block can start on another month than availability (units run one month behind: Oct-24 .. Oct-26);
    # shift it so column i is the same calendar month for every KPI, months not in the sheet stay empty
    fm, fy = _first_month(cols[blocks["avl"][0]])
    for m in METRICS:
        c0 = cols[blocks[m][0]]
        if not isinstance(c0, (int, float)):
            continue
        bm, by = _first_month(c0)
        off = (by - fy) * 12 + (bm - fm)          # -1 = block starts one month earlier
        if off:
            a, sh = arr[m], np.full_like(arr[m], np.nan)
            if off < 0:
                sh[:, :N + off] = a[:, -off:]
            else:
                sh[:, off:] = a[:, :N - off]
            arr[m] = sh
    # zero availability / revenue with no traffic are real zeros in the sheet; keep as is.
    region = df["Sub-Region"].astype(str).to_numpy()
    grid = df["Grid"].astype(str).to_numpy()
    cls = df["Classification"].to_numpy()

    res = dict(
        source=Path(str(src)).name, total_sites=int(len(df)), labels=labels, now=labels[-1],
        windows={k: [labels[a], labels[b]] for k, (a, b) in W.items()},
        network=aggregate(arr),
    )

    # ---- sub-regions
    regs = []
    for r in sorted(set(region)):
        m = region == r
        regs.append(dict(name=r, sites=int(m.sum()), **{"kpi": aggregate({k: v[m] for k, v in arr.items()})}))
    res["regions"] = regs

    # ---- grids (league table)
    grids = []
    for g in sorted(set(grid)):
        m = grid == g
        if m.sum() < MIN_GRID_SITES:   # stray 1-site grid codes in the Tracker are not reported as grids
            continue
        reg = pd.Series(region[m]).mode().iloc[0]
        grids.append(dict(name=g, region=reg, sites=int(m.sum()), kpi=aggregate({k: v[m] for k, v in arr.items()})))
    res["grids"] = grids

    # ---- classification
    cl = []
    for c in CLS_ORDER:
        m = cls == c
        if m.sum():
            cl.append(dict(name=c, sites=int(m.sum()), kpi=aggregate({k: v[m] for k, v in arr.items()})))
    res["classes"] = cl

    # ---- load-shedding bands (sites grouped by their report-month LS hours), then followed back through the same month of each year
    ls_now = arr["ls"][:, 24]
    bands = [("<=2.0h LS", -np.inf, 2.0), ("2.0-3.5h LS", 2.0, 3.5), ("3.5-5.0h LS", 3.5, 5.0), (">5.0h LS", 5.0, np.inf)]
    bl = []
    for name, lo, hi in bands:
        m = (ls_now > lo) & (ls_now <= hi) if lo != -np.inf else (ls_now <= hi)
        bl.append(dict(name=name, sites=int(m.sum()), kpi=aggregate({k: v[m] for k, v in arr.items()})))
    res["ls_bands"] = bl

    # ---- how closely the monthly network curves move together (25 months)
    net = {m: np.array([np.nan if v is None else v for v in res["network"][m]["series"]], dtype=float) for m in METRICS}
    pairs = [("ls", "avl"), ("avl", "rev"), ("voice", "rev"), ("data", "rev"), ("ls", "rev"), ("fuel", "ls")]
    res["monthly_corr"] = [dict(a=a, b=b, r=rnd(np.corrcoef(net[a], net[b])[0, 1], 3)) for a, b in pairs]

    # ---- fault / operational sheets
    fs = []
    for name, (scols, srecs) in others.items():
        rc = next((c for c in REGION_COLS if c in scols), None)
        by = {}
        if rc:
            j = scols.index(rc)
            for rec in srecs:
                k = rec[j]
                if k not in (None, ""):
                    by[str(k)] = by.get(str(k), 0) + 1
        recs_ = [{c: v for c, v in zip(scols, r) if v not in (None, "")} for r in srecs[:25]]
        fs.append(dict(sheet=name, row_count=len(srecs), columns=scols, region_col=rc, by_region=by, sample_records=recs_))
    res["fault_sheets"] = fs

    Path(out).parent.mkdir(parents=True, exist_ok=True)
    with open(out, "w", encoding="utf-8") as fh:
        json.dump(res, fh, ensure_ascii=False, separators=(",", ":"), default=str)
    return res


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    r = build(sys.argv[1], sys.argv[2])
    print(f"OK: {r['total_sites']} sites, {len(r['grids'])} grids, {len(r['regions'])} regions, {len(r['fault_sheets'])} fault sheets, months {r['labels'][0]}..{r['labels'][-1]}")
