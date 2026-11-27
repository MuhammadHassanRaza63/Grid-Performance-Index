"""Build data/multiyear.json (Oct-2024 .. Oct-2026, 25 months) for the "3-Year" tab of the Analysis page.

Source: the JSON export of the monthly workbook "Network KPI Reports - Grid Excellence"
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
LABELS = [f"{MON[(9 + i) % 12]}-{(24 + (9 + i) // 12):02d}" for i in range(N)]   # Oct-24 .. Oct-26
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T")
LS_RE = re.compile(r"^[A-Za-z]{3,4}-\d{2} LS$")
CLS_ORDER = ["Platinum +", "Platinum", "Gold", "Silver", "Bronze", "Strategic", "LRS"]
# metric key -> block order inside the Tracker sheet (avail, load shedding, voice, data, revenue, fuel, unit consumption)
METRICS = ["avl", "ls", "voice", "data", "rev", "fuel", "units"]
REGION_COLS = ("Sub Region", "SubRegion", "Sub-Region", "Subregion", "Sub region", "Region")

# windows (indices into the 25 months)
W = dict(
    oct24=(0, 0), q4_24=(0, 2), y25=(3, 14), jan_oct25=(3, 12), oct25=(12, 12), q4_25=(12, 14),
    jan_oct26=(15, 24), oct26=(24, 24), last3_26=(22, 24), q3_25=(9, 11), q3_26=(21, 23),
)


def month_blocks(columns):
    """Positions of the six 25-month blocks (avail, LS, voice, data, revenue, fuel)."""
    idx = [i for i, c in enumerate(columns) if DATE_RE.match(str(c)) or LS_RE.match(str(c))]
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


def aggregate(sub):
    """sub: dict metric -> (sites x 25) array. Returns windows + 25-month series for each metric."""
    out = {}
    for m, a in sub.items():
        out[m] = dict(series=series(a), **{k: win_mean(a, *rng) for k, rng in W.items()})
    return out


def build(src, out):
    data = json.load(open(src, encoding="utf-8"))["sheets"]
    tr = data["Tracker"]
    cols = tr["columns"]
    blocks = month_blocks(cols)
    df = pd.DataFrame(tr["data"], columns=cols)
    df = df[df["Site"].notna() & df["Classification"].notna()].copy()
    df["Classification"] = df["Classification"].replace({"P+": "Platinum +", "Platinum+": "Platinum +"})
    unknown = set(df["Classification"].unique()) - set(CLS_ORDER)
    if unknown:
        sys.exit(f"Tracker has site classes this script does not know: {unknown}")

    arr = {m: df.iloc[:, blocks[m]].apply(pd.to_numeric, errors="coerce").to_numpy(dtype=float) for m in METRICS}
    # zero availability / revenue with no traffic are real zeros in the sheet; keep as is.
    region = df["Sub-Region"].astype(str).to_numpy()
    grid = df["Grid"].astype(str).to_numpy()
    cls = df["Classification"].to_numpy()

    res = dict(
        source=Path(str(src)).name, total_sites=int(len(df)), labels=LABELS,
        windows={k: [LABELS[a], LABELS[b]] for k, (a, b) in W.items()},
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

    # ---- load-shedding bands (sites grouped by their Oct-26 LS hours), then followed back through the 3 Octobers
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
    for name, sh in data.items():
        if sh.get("type") != "table" or name == "Tracker":
            continue
        rc = next((c for c in REGION_COLS if c in sh["columns"]), None)
        by = {}
        if rc:
            for rec in sh["data"]:
                k = rec.get(rc)
                if k not in (None, ""):
                    by[str(k)] = by.get(str(k), 0) + 1
        recs = [{k: v for k, v in r.items() if v not in (None, "")} for r in sh["data"][:25]]
        fs.append(dict(sheet=name, row_count=sh["row_count"], columns=sh["columns"], region_col=rc, by_region=by, sample_records=recs))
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
