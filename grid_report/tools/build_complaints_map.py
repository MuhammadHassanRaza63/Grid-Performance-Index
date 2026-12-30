"""Builds data/complaints_map.json (district map of the report month's complaints) from the Tracker sheet.
Repeat sites = sites with complaints in both the report month and the month before (Oct-26 and Nov-26).

Tracker source: the workbook report.json was built from (xlsb), else the older JSON export.

Run:  python grid_report/tools/build_complaints_map.py
"""
import json
import os
import re
import sys

import numpy as np
import pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "..", "data")
SRC = os.path.join(DATA, "Network_KPI_Grid_Excellence.json")
OUT = os.path.join(DATA, "complaints_map.json")
sys.path.insert(0, os.path.abspath(os.path.join(HERE, "..", "..")))
from monthly_update import sources  # noqa: E402

OFC_FILE = str(sources.path("ofc", newest=True))   # the map is on the Grid workbook's month, also when a test shows an older one; fiber cut log (Year, Month, OFC Sections, OFC / Non OFC ...)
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


ROMAN = {"I": "1", "II": "2", "III": "3", "IV": "4", "V": "5", "VI": "6"}


def tickets(months):
    """Complaint tickets of these months (month, site_id, city, sub_region), from the database; None when there is no database."""
    try:
        import django
        os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
        django.setup()
        from dashboard.models import Complaint
        if sources.testing() and sources.months()["complaints"] != sources.latest()["months"]["complaints"]:      # a test on another month: the database does not have this one
            from dashboard.ingest import COMPLAINT_TAB
            t = pd.read_excel(sources.path("complaints", newest=True), sheet_name=COMPLAINT_TAB, usecols=["Month#", "Site ID", "City", "Sub Region"])
            t = t[t["Month#"].isin(months)].rename(columns={"Month#": "month", "Site ID": "site_id", "City": "city", "Sub Region": "sub_region"})
            t["site_id"] = pd.to_numeric(t["site_id"], errors="coerce")
            return t
        return pd.DataFrame.from_records(Complaint.objects.filter(month__in=months).values("month", "site_id", "city", "sub_region"))
    except Exception as e:                       # no database here: keep the Tracker count alone
        print("ticket extras skipped:", e)
        return None


def ticket_extras(df, t):
    """Report-month complaint tickets the Tracker's per-site column leaves out, so the map total equals the dashboards'
    ticket count: tickets with no site ID, and tickets on a site beyond what the Tracker shows for it.
    Each is put on its ticket's city as the district, in its sub-region. Returns ({(district, sub-region): [complaints, new sites]}, n)."""
    if t is None or t.empty:
        return {}, 0
    have = dict(zip(df["Site"].dropna().astype(int), df.loc[df["Site"].notna(), "c"]))
    dist = {str(d).strip().lower(): str(d) for d in df["District"].dropna().unique()}
    sub = lambda r: "Central-" + ROMAN.get(str(r).replace("Central", "").strip(), "?")
    out, n = {}, 0
    for (site, city, reg), g in t.groupby([t["site_id"].fillna(-1).astype(int), "city", "sub_region"]):
        k = len(g) if site < 0 else max(0, len(g) - int(have.get(site, 0)))
        if not k:
            continue
        key = (dist.get(str(city).strip().lower(), str(city).strip()), sub(reg))
        a = out.setdefault(key, [0, 0])
        a[0] += k
        a[1] += int(site >= 0 and not have.get(site, 0))
        n += k
    return out, n


def main():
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
    df["Site"] = pd.to_numeric(df["Site"], errors="coerce")
    tk = tickets([mon.month - 1, mon.month])
    now_ = None if tk is None or tk.empty else tk[tk["month"] == mon.month]
    prev = when(PREV).strftime("%b-%y") if PREV else ""
    if now_ is not None and len(now_) and df["c"].sum() > 1.5 * len(now_):
        # the Oct-26 workbook: its 'Oct-26' column adds up to 4,385 complaints, the complaints file has 528 for the month. The tickets are counted instead
        print("Tracker column", OCT, "holds", int(df["c"].sum()), "complaints, the month has", len(now_), "tickets: tickets used")
        per = lambda m: df["Site"].map(tk[tk["month"] == m].groupby("site_id").size()).fillna(0)  # noqa: E731
        df["c"], df["p"], prev = per(mon.month), per(mon.month - 1), (mon - pd.DateOffset(months=1)).strftime("%b-%y")
    # repeat site = complaints in both months (the workbook's own "Repeated Complaints" column, else worked out the same way)
    if "Repeated Complaints" in df.columns:
        df["rep"] = (df["Repeated Complaints"].astype(str).str.strip().str.lower() == "repeated").astype(int)
    else:
        df["rep"] = ((df["p"] > 0) & (df["c"] > 0)).astype(int)
    df["has"] = (df["c"] > 0).astype(int)
    xt, xn = ticket_extras(df, now_)
    fc, fc_total, fc_hit = oct_fiber_cuts(df.dropna(subset=["Site"]), mon.year, MONTHS[mon.month - 1])
    rows = []
    for (d, r), g in df.groupby(["District", "Sub-Region"]):
        rows.append({
            "d": str(d), "r": str(r), "lat": round(float(g["lat"].mean()), 4), "lon": round(float(g["lon"].mean()), 4),
            "sites": int(len(g)), "oct": int(g["c"].sum()), "has": int(g["has"].sum()), "rep": int(g["rep"].sum()),
            "fc": int(fc.get((str(d), str(r)), [0, 0])[0]), "fr": int(fc.get((str(d), str(r)), [0, 0])[1]),
            "repc": int(g.loc[g["rep"] == 1, "c"].sum()),            # report-month complaints that came from the repeat sites
        })
        x = xt.pop((str(d), str(r)), None)
        if x:
            rows[-1]["oct"] += x[0]
            rows[-1]["has"] += x[1]
    for (d, r), x in xt.items():                                     # ticket district/sub-region the Tracker has no row for
        print("ticket extras with no map row:", d, r, x)
    pts = sorted({(round(a, 2), round(b, 2)) for a, b in zip(df["lat"], df["lon"])})
    rs = df[df["rep"] == 1].assign(t=lambda x: x["p"] + x["c"]).sort_values(["t", "c"], ascending=False)
    sites = [[int(r.Site) if pd.notna(r.Site) else str(r.Site), str(r.District), str(r["Sub-Region"]), int(r.p), int(r.c)] for _, r in rs.iterrows()]
    json.dump({"month": label, "prev": prev, "rep_sites": sites, "rows": rows, "pts": [list(p) for p in pts], "fc_total": fc_total, "fc_mapped": fc_hit}, open(OUT, "w"), separators=(",", ":"))
    print("fiber cuts:", fc_total, "OFC cuts in", label + ",", OCT, ";", fc_hit, "matched to a district")
    print(len(rows), "district rows,", len(pts), "points,", int(df["c"].sum()), "+", xn, "ticket-only =", sum(r["oct"] for r in rows), "complaints,", int(df["rep"].sum()), "repeat sites (complaints in", prev, "and", label + ")")


if __name__ == "__main__":
    main()