"""Builds data/complaints_map.json (district map of the report month's complaints) from the Tracker sheet.
Repeat sites = sites with complaints in both the report month and the month before (Oct-26 and Nov-26).

Tracker source: the workbook report.json was built from (xlsb), else the older JSON export.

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
OFC_FILE = next((f for f in (os.path.join(HERE, "..", "..", "chat_agent", "data", "OFC_Breaks_Detail_2025_2026_Merged_Updated_Nov2026.xlsx"),
                             os.path.join(DATA, "OFC_Breaks_Detail_2025_2026_Merged.xlsx")) if os.path.exists(f)), "")   # fiber cut log (Year, Month, OFC Sections, OFC / Non OFC ...)
MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
OFC_REPEAT_MIN = 2          # an OFC section cut this many times (or more) in the month = repeat cuts


def oct_fiber_cuts(df, year, month):
    """OFC cuts of the month per (district, sub-region).
    The log has no district column: every cut has an 'OFC Sections' text such as '7908 --- 42450' (two site IDs), so each
    site ID found in it is looked up in the Tracker (Site -> District / Sub-Region). A cut that touches two districts counts
    once in each. Returns ({(district, sub-region): cuts}, total OFC cuts of the month, cuts matched to a Tracker site)."""
    if not os.path.exists(OFC_FILE):
        return {}, 0, 0
    o = pd.read_excel(OFC_FILE)
    flag = next((c for c in ("OFC / Non OFC Corrected", "OFC / Non OFC") if c in o.columns), None)
    o = o[(pd.to_numeric(o["Year"], errors="coerce") == year) & (o["Month"].astype(str).str.strip().str.lower() == month.lower())]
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
    import sys
    sys.path.insert(0, os.path.join(HERE, "..", ".."))
    from grid_report.tracker import _workbook, _load_tracker_only
    wb = str(_workbook())
    if wb.lower().endswith(".json"):
        sh = json.load(open(wb, encoding="utf-8"))["sheets"]["Tracker"]
        cols, recs = [str(c) for c in sh["columns"]], [[r.get(c) for c in sh["columns"]] for r in sh["data"]]
    else:
        cols, recs, _ = _load_tracker_only(wb)
        cols = [str(c) for c in cols]
    # latest complaints column: 'Complaints (CPM) Oct-26' (old layout) or 'Nov-26 Complaints (CPM)'
    cc = [c for c in cols if "complaints (cpm)" in c.lower() and re.search(r"[A-Z][a-z]{2}-\d{2}", c)]
    when = lambda c: pd.to_datetime("01-" + re.search(r"([A-Z][a-z]{2}-\d{2})", c).group(1), format="%d-%b-%y")
    OCT = max(cc, key=when)
    mon = when(OCT)
    label = mon.strftime("%b-%y")
    older = [c for c in cc if when(c) < mon]
    PREV = max(older, key=when) if older else None                  # month before (Oct-26 when the report month is Nov-26)
    df = pd.DataFrame(recs)
    df.columns = cols
    df = df.loc[:, ~df.columns.duplicated()]
    df = df[df["Site"].notna() & df["Classification"].notna()].copy()
    df["lat"] = pd.to_numeric(df["Latitude"], errors="coerce")
    df["lon"] = pd.to_numeric(df["Longitude"], errors="coerce")
    df["c"] = pd.to_numeric(df[OCT], errors="coerce").fillna(0)
    df = df[df["lat"].notna() & df["lon"].notna() & df["District"].notna()]
    df["p"] = pd.to_numeric(df[PREV], errors="coerce").fillna(0) if PREV else 0
    # repeat site = complaints in both months (the workbook's own "Repeated Complaints" column, else worked out the same way)
    if "Repeated Complaints" in df.columns:
        df["rep"] = (df["Repeated Complaints"].astype(str).str.strip().str.lower() == "repeated").astype(int)
    else:
        df["rep"] = ((df["p"] > 0) & (df["c"] > 0)).astype(int)
    df["has"] = (df["c"] > 0).astype(int)
    df["Site"] = pd.to_numeric(df["Site"], errors="coerce")
    fc, fc_total, fc_hit = oct_fiber_cuts(df.dropna(subset=["Site"]), mon.year, MONTHS[mon.month - 1])
    rows = []
    for (d, r), g in df.groupby(["District", "Sub-Region"]):
        rows.append({
            "d": str(d), "r": str(r), "lat": round(float(g["lat"].mean()), 4), "lon": round(float(g["lon"].mean()), 4),
            "sites": int(len(g)), "oct": int(g["c"].sum()), "has": int(g["has"].sum()), "rep": int(g["rep"].sum()),
            "fc": int(fc.get((str(d), str(r)), [0, 0])[0]), "fr": int(fc.get((str(d), str(r)), [0, 0])[1]),
            "repc": int(g.loc[g["rep"] == 1, "c"].sum()),            # report-month complaints that came from the repeat sites
        })
    pts = sorted({(round(a, 2), round(b, 2)) for a, b in zip(df["lat"], df["lon"])})
    rs = df[df["rep"] == 1].assign(t=lambda x: x["p"] + x["c"]).sort_values(["t", "c"], ascending=False)
    sites = [[int(r.Site) if pd.notna(r.Site) else str(r.Site), str(r.District), str(r["Sub-Region"]), int(r.p), int(r.c)] for _, r in rs.iterrows()]
    prev = when(PREV).strftime("%b-%y") if PREV else ""
    json.dump({"month": label, "prev": prev, "rep_sites": sites, "rows": rows, "pts": [list(p) for p in pts], "fc_total": fc_total, "fc_mapped": fc_hit}, open(OUT, "w"), separators=(",", ":"))
    print("fiber cuts:", fc_total, "OFC cuts in", label + ",", OCT, ";", fc_hit, "matched to a district")
    print(len(rows), "district rows,", len(pts), "points,", int(df["c"].sum()), "complaints,", int(df["rep"].sum()), "repeat sites (complaints in", prev, "and", label + ")")


if __name__ == "__main__":
    main()