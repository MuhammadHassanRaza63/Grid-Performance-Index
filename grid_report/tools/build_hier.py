"""Builds grid_report/data/hier_sites.json: one row per tracker site for the "Hierarchy 2024-26" tab of /grid/analysis/.

Source: cross_analysis/data/tracker.json (the Grid Excellence "Tracker" sheet, one row per site). Only tracker values,
no other data set. Central / sub-region / grid figures on the tab come from multiyear.json (same Tracker sheet);
the site rows below average to exactly those figures.

Per site and KPI (avl, ls, voice, data, rev):
  Oct-24, Oct-25, Oct-26 value, and sum + count of Jan-Oct 2025 and Jan-Oct 2026 months, so any group of sites
  can be averaged the same way as multiyear.json (mean over site-month cells).

Run from the project root:  venv/Scripts/python.exe -m grid_report.tools.build_hier
"""
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "cross_analysis" / "data" / "tracker.json"
OUT = ROOT / "grid_report" / "data" / "hier_sites.json"

MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct"]


def ls_cols(yy):
    names = {"25": {"Jun": "June", "Jul": "July"}, "26": {"Jun": "June", "Jul": "Jul"}}[yy]
    return [f"{names.get(m, m)}-{yy} LS" for m in MON]


KPI = {
    "avl": lambda m, yy: f"CellA {m}-{yy}",
    "ls": None,
    "voice": lambda m, yy: f"Avg Voice(Erl) {m}-{yy}",
    "data": lambda m, yy: f"Avg Data(GB) {m}-{yy}",
    "rev": lambda m, yy: f"Rev Normalized*30 {m}-{yy}",
}
ORDER = ["avl", "ls", "voice", "data", "rev"]
DIG = {"avl": 3, "ls": 3, "voice": 2, "data": 2, "rev": 0}


def num(v):
    try:
        x = float(v)
        return x if math.isfinite(x) else None
    except (TypeError, ValueError):
        return None


def cols(k, yy):
    return ls_cols(yy) if k == "ls" else [KPI[k](m, yy) for m in MON]


def oct_col(k, yy):
    return f"Oct-{yy} LS" if k == "ls" else KPI[k]("Oct", yy)


def main():
    rows = json.loads(SRC.read_text(encoding="utf-8"))
    for yy in ("25", "26"):                       # every column must exist, or the averages would be wrong
        for k in ORDER:
            miss = [c for c in cols(k, yy) + [oct_col(k, yy)] if c not in rows[0]]
            if miss:
                raise SystemExit(f"tracker.json is missing columns: {miss}")
    sites = []
    for r in rows:
        row = [str(r.get("Site") or ""), r.get("Grid") or "", r.get("Sub-Region") or "", r.get("Classification") or "",
               r.get("Terrain") or "", r.get("City") or ""]
        for k in ORDER:
            d = DIG[k]
            o = [num(r.get(oct_col(k, yy))) for yy in ("24", "25", "26")]
            row += [round(x, d) if x is not None else None for x in o]
            for yy in ("25", "26"):
                v = [x for x in (num(r.get(c)) for c in cols(k, yy)) if x is not None]
                row += [round(sum(v), d) if v else None, len(v)]
        sites.append(row)
    out = {"fields": ["site", "grid", "sub", "class", "terrain", "city"]
           + [f"{k}_{w}" for k in ORDER for w in ("o24", "o25", "o26", "s25", "c25", "s26", "c26")],
           "kpis": ORDER, "rows": sites}
    OUT.write_text(json.dumps(out, separators=(",", ":")), encoding="utf-8")
    print(f"Written {OUT} · {len(sites):,} sites · {OUT.stat().st_size / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
