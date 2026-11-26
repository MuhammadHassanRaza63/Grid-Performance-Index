"""Builds data/complaints_map.json (district map of Oct complaints) from the Tracker sheet.

Run:  python grid_report/tools/build_complaints_map.py
"""
import json
import os
import re

import numpy as np
import pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "..", "data")
SRC = os.path.join(DATA, "Network_KPI_Grid_Excellence.json")
OUT = os.path.join(DATA, "complaints_map.json")
OCT = "Complaints (CPM) Oct-26"
OFC_FILE = os.path.join(DATA, "OFC_Breaks_Detail_2025_2026_Merged.xlsx")   # fiber cut log (Year, Month, OFC Sections, OFC / Non OFC ...)
OFC_YEAR, OFC_MONTH = 2026, "October"
OFC_REPEAT_MIN = 2          # an OFC section cut this many times (or more) in the month = repeat cuts


def oct_fiber_cuts(df):
    """OFC cuts of Oct-26 per (district, sub-region).
    The log has no district column: every cut has an 'OFC Sections' text such as '7908 --- 42450' (two site IDs), so each
    site ID found in it is looked up in the Tracker (Site -> District / Sub-Region). A cut that touches two districts counts
    once in each. Returns ({(district, sub-region): cuts}, total OFC cuts of the month, cuts matched to a Tracker site)."""
    if not os.path.exists(OFC_FILE):
        return {}, 0, 0
    o = pd.read_excel(OFC_FILE)
    flag = next((c for c in ("OFC / Non OFC Corrected", "OFC / Non OFC") if c in o.columns), None)
    o = o[(pd.to_numeric(o["Year"], errors="coerce") == OFC_YEAR) & (o["Month"].astype(str).str.strip().str.lower() == OFC_MONTH.lower())]
    if flag:
        o = o[o[flag].astype(str).str.strip().str.upper() == "OFC"]          # real fiber cuts only (same as the RCTO dashboards)
    site = {int(r.Site): (str(r.District), str(r["Sub-Region"])) for _, r in df.iterrows()}
    norm = lambda t: tuple(sorted(x.strip().lower() for x in re.split(r"-{2,}", t)))      # 'A --- B' and 'B --- A' = same section
    secs = o["OFC Sections"].astype(str)
    times = secs.map(norm).value_counts()
    out, hit = {}, 0
    for sec in secs:
        keys = {site[int(n)] for n in re.findall(r"(?<!\d)(\d{4,5})(?!\d)", sec) if int(n) in site}
        hit += bool(keys)
        rep = times[norm(sec)] >= OFC_REPEAT_MIN
        for k in keys:
            a = out.setdefault(k, [0, 0])
            a[0] += 1
            a[1] += int(rep)
    return out, int(len(o)), int(hit)


def main():
    sh = json.load(open(SRC, encoding="utf-8"))["sheets"]["Tracker"]
    cols = [str(c) for c in sh["columns"]]
    df = pd.DataFrame(sh["data"], columns=cols)
    df = df[df["Site"].notna() & df["Classification"].notna()].copy()
    df["lat"] = pd.to_numeric(df["Latitude"], errors="coerce")
    df["lon"] = pd.to_numeric(df["Longitude"], errors="coerce")
    df["c"] = pd.to_numeric(df[OCT], errors="coerce").fillna(0)
    df = df[df["lat"].notna() & df["lon"].notna() & df["District"].notna()]
    df["rep"] = (df["c"] > 5).astype(int)          # same rule as the report's "Complaints CPM (>5x)"
    df["has"] = (df["c"] > 0).astype(int)
    df["Site"] = pd.to_numeric(df["Site"], errors="coerce")
    fc, fc_total, fc_hit = oct_fiber_cuts(df.dropna(subset=["Site"]))
    rows = []
    for (d, r), g in df.groupby(["District", "Sub-Region"]):
        rows.append({
            "d": str(d), "r": str(r), "lat": round(float(g["lat"].mean()), 4), "lon": round(float(g["lon"].mean()), 4),
            "sites": int(len(g)), "oct": int(g["c"].sum()), "has": int(g["has"].sum()), "rep": int(g["rep"].sum()),
            "fc": int(fc.get((str(d), str(r)), [0, 0])[0]), "fr": int(fc.get((str(d), str(r)), [0, 0])[1]),
            "repc": int(g.loc[g["rep"] == 1, "c"].sum()),            # complaints that came from the repeat sites
        })
    pts = sorted({(round(a, 2), round(b, 2)) for a, b in zip(df["lat"], df["lon"])})
    json.dump({"month": "Oct-26", "rows": rows, "pts": [list(p) for p in pts], "fc_total": fc_total, "fc_mapped": fc_hit}, open(OUT, "w"), separators=(",", ":"))
    print("fiber cuts:", fc_total, "OFC cuts in Oct-26,", fc_hit, "matched to a district")
    print(len(rows), "district rows,", len(pts), "points,", int(df["c"].sum()), "complaints,", int(df["rep"].sum()), "repeat sites")


if __name__ == "__main__":
    main()