"""OFC cut operations view for the KPI Impact Chain tab: link type by month, sub-region table, root cause,
vendor restoration and focus grids. Input = the 2026 OFC frame from analysis.load_ofc (Jan-Nov, OFC only).

Definitions
- restoration hours = register 'Duration' (minutes) / 60; mean is used everywhere (not median)
- SLA breached = restoration above SLA_H hours
- outage sites = sites taken down by a cut, read from the 'Impact' text (largest of the BTS / NodeB / eNodeB / "N sites" counts);
  'No Service Impact' = 0. outage site-hours = outage sites x restoration hours
- FTTS sites 10+ cuts = sites named in FTTS sections that had 10 or more FTTS cuts
"""
import re

import pandas as pd

SLA_H = 3.0
TYPES = ["FTTS", "Metro", "LH"]
TYPE_COL = "Network Type (LH/Metro/FTTS)"

# first match wins (order matters: 'unknown person' is malicious, not 'unknown')
CAUSES = [
    ("Rodents / animals", r"rodent|porcupine|\brat\b|rats\b|squirrel|animal|monkey"),
    ("Fire / short circuit", r"short ?circuit|burn|fire|spark|electric|transformer|high voltage"),
    ("Malicious / theft", r"malicious|intention|theft|stolen|steal|drug|addict|miscreant|unknown person|cut by unknown|deliberate|vandal"),
    ("Civil works", r"wasa|wapda|sngpl|lesco|fesco|gepco|mepco|iesco|excavat|construct|road|sewer|drain|digg|pipe|civil|\blda\b|\bnha\b|safe city|project|development|third party|3rd party|work|laying|installation|tractor|machine|crane|\btma\b|\bfwo\b|tree cutting|activity"),
    ("Aerial / traffic", r"aerial|ariel|traffic|vehicle|truck|\bhtv\b|highway|pole|bus\b|loader|hanging|sag|steel wire|kite"),
    ("Joint / patch / equipment", r"joint|patch|splic|pigtail|tray|odf|connector|bend|cassette|attenuat|loss|sfp|card|equipment|pressure"),
    ("Landlord / site", r"landlord|owner|site access|access"),
    ("Weather", r"rain|storm|wind|flood|weather|lightning"),
]


def cause_of(txt):
    t = str(txt or "").lower()
    for name, rx in CAUSES:
        if re.search(rx, t):
            return name
    return "Other"   # blank RCA, only the place of the break, or a cause outside the list


def outage_sites(txt):
    t = str(txt or "")
    if not t.strip() or "no service" in t.lower():
        return 0
    t = re.sub(r"\d+\s*(?:sites?\s*)?monitoring", " ", t, flags=re.I)   # monitoring-only counts are not outages
    n = [int(x) for x in re.findall(r"(\d+)\s*(?:BTS|NodeB|eNodeB|sites?)\b", t, flags=re.I)]
    return max(n) if n else 0


def vendor_of(v):
    s = str(v or "").strip()
    l = s.lower()
    if "aqil" in l or "(akc)" in l:
        return "AKC"
    if "aman" in l or "(akl)" in l:
        return "AKL"
    if "self" in l or "in house" in l:
        return "In-house O&M"
    return s or "Not stated"


def _block(d):
    h = d["hrs"]
    ok = h.notna()
    return {
        "cuts": int(len(d)),
        **{t.lower(): int((d[TYPE_COL] == t).sum()) for t in TYPES},
        "sla": int((h > SLA_H).sum()), "sla_pct": round(float((h[ok] > SLA_H).mean() * 100), 1) if ok.any() else None,
        "mean_h": round(float(h[ok].mean()), 2) if ok.any() else None,
        "out_sites": int(d["_os"].sum()), "out_site_h": round(float((d["_os"] * h.fillna(0)).sum()), 1),
    }


def build_ofc_ops(o, site_grid):
    d = o.copy()
    d[TYPE_COL] = d[TYPE_COL].astype(str).str.strip()
    d["_os"] = d["Impact"].map(outage_sites)
    d["_cause"] = d["RCA"].map(cause_of)
    d["_vendor"] = d["OFC Vendor"].map(vendor_of)
    d["_sub"] = d["Sub-Region"].astype(str).str.extract(r"(\d)")[0].map(lambda x: f"Central-{x}" if pd.notna(x) else None)

    M = range(1, int(d.m.max()) + 1)   # Jan .. last month in the register (Nov)
    by_type = {t: [int(((d.m == i) & (d[TYPE_COL] == t)).sum()) for i in M] for t in TYPES}
    out_mon = [int(d.loc[d.m == i, "_os"].sum()) for i in M]
    # total cut outage minutes; the last month (Nov-26: 149,227) cut off, not rounded, like the Customer Complaints cards
    out_min_mon = [int(float((d.loc[d.m == i, "hrs"] * 60).sum())) if i == M[-1] else int(round(float((d.loc[d.m == i, "hrs"] * 60).sum()))) for i in M]
    out_cuts_mon = [int(((d.m == i) & (d["_os"] > 0)).sum()) for i in M]
    # outage minutes (register Duration) per month by link type, and cuts with a Duration (for the mean per cut)
    out_min_type = {t: [int(round(float((d.loc[(d.m == i) & (d[TYPE_COL] == t), "hrs"] * 60).sum()))) for i in M] for t in TYPES}
    # time of day: 'Fiber Break Time' -> weekday (Mon..Sun) x hour (0..23), per month
    bt = pd.to_datetime(d["Fiber Break Time"], errors="coerce") if "Fiber Break Time" in d else pd.Series(pd.NaT, index=d.index)
    tod = []
    for i in M:
        x = bt[(d.m == i) & bt.notna()]
        mtx = [[0] * 24 for _ in range(7)]
        for wd, hr in zip(x.dt.weekday, x.dt.hour):
            mtx[int(wd)][int(hr)] += 1
        tod.append(mtx)
    # outage minutes and cuts per sub-region x link type x month
    ds = d.dropna(subset=["_sub"])
    sub_type = {sb: {t: {"min": [int(round(float((g.loc[(g.m == i) & (g[TYPE_COL] == t), "hrs"] * 60).sum()))) for i in M],
                         "cuts": [int(((g.m == i) & (g[TYPE_COL] == t)).sum()) for i in M]} for t in TYPES}
                for sb, g in ds.groupby("_sub")}
    timed_type = {t: [int(((d.m == i) & (d[TYPE_COL] == t) & d["hrs"].notna()).sum()) for i in M] for t in TYPES}
    subs = [{"sub": s, **_block(g)} for s, g in d.dropna(subset=["_sub"]).groupby("_sub")]
    total = {"sub": "Central", **_block(d)}

    n = len(d)
    causes = []
    for c, g in d.groupby("_cause"):
        h = g["hrs"].dropna()
        causes.append({"cause": c, "n": int(len(g)), "pct": round(len(g) / n * 100, 1), "mean_h": round(float(h.mean()), 2) if len(h) else None})
    causes.sort(key=lambda x: -x["n"])

    vendors = []
    for v, g in d.groupby("_vendor"):
        vendors.append({"vendor": v, **_block(g)})
    vendors.sort(key=lambda x: -x["cuts"])
    big = [v for v in vendors if v["cuts"] >= 20]
    small = d[~d["_vendor"].isin([v["vendor"] for v in big])]
    if len(small):
        big.append({"vendor": "Others", **_block(small)})

    # FTTS sites with 10+ cuts, per grid
    ft = d[d[TYPE_COL] == "FTTS"]
    site_cuts = {}
    for sec in ft["sec"]:
        for k in set(re.findall(r"\d{4,5}", str(sec))):
            if k in site_grid:
                site_cuts[k] = site_cuts.get(k, 0) + 1
    ftts10 = {}
    for k, c in site_cuts.items():
        if c >= 10:
            ftts10[site_grid[k]] = ftts10.get(site_grid[k], 0) + 1

    grids = []
    for gname, g in d.dropna(subset=["grid"]).groupby("grid"):
        b = _block(g)
        grids.append({"grid": gname, "ftts10": int(ftts10.get(gname, 0)), **b})
    grids.sort(key=lambda x: -x["cuts"])

    return {"sla_h": SLA_H, "types": TYPES, "by_type": by_type, "out_mon": out_mon, "out_min_mon": out_min_mon, "out_cuts_mon": out_cuts_mon, "out_min_type": out_min_type, "sub_type": sub_type, "tod": tod, "timed_type": timed_type, "subs": subs, "total": total,
            "causes": causes, "vendors": big, "grids": grids, "ftts_sites10": int(sum(ftts10.values()))}
