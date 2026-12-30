"""Builds data/js/geo3d_data.js for the 3D Network Map tab.

Site coordinates come from spatial_dashboard_data.js (site, lat, lon). Monthly values (January to the report month; availability and LS after Oct-26 come from the Grid Tracker):
  complaints per site       <- Central-RCTO.xlsx (CRR - NOMC), same loader as the Cross page
  availability / LS per site <- Network_Availability_with_LS_..._LABELED.xlsx
  fiber cut arcs             <- OFC register: each 'A --- B' section joined to the first known site id on each side
                                (cuts = rows, hours = Duration / 60 = restore time; MTR = hours / cuts)

Run from the project root:  venv/Scripts/python.exe -m cross_analysis.tools.build_geo3d
"""
import json
import re
from pathlib import Path

import pandas as pd

from cross_analysis import analysis as A
from monthly_update import sources

ROOT = Path(__file__).resolve().parents[2]
JS = ROOT / "cross_analysis" / "data" / "js"   # served to signed-in users only (views.data_js)
MON = A.MON                                    # jan .. report month
N = len(MON)


def coords():
    txt = (JS / "spatial_dashboard_data.js").read_text(encoding="utf-8")
    d = json.loads(txt[txt.index("{"): txt.rindex("}") + 1])
    return {str(s["site"]): s for s in d["sites"] if s.get("lat") and s.get("lon")}


def r1(v):
    return None if v is None or pd.isna(v) else round(float(v), 2)


def dismantled_locked():
    from grid_report import tracker as T
    t = T._tracker()[0]
    return sorted(set(t.loc[t["DG Status"].astype(str).str.strip() == "Dismantled/Locked", "Site"].map(T._sid)))


def main():
    S = coords()
    av = pd.read_excel(sources.path("availability"),
                       usecols=lambda c: c in ("site_id", "sub_region", "grid", "district") or c.endswith("_2026"))
    # Aug-26 load shedding from the Grid Excellence Tracker, the same data as the Grid dashboard
    from grid_report.tracker import apply_grid_ls
    apply_grid_ls(av)
    sources.add_tracker_months(av)                 # months after the availability file
    av["sid"] = av.site_id.map(A._sid)
    av = av.drop_duplicates("sid").set_index("sid")
    site_grid = av["grid"].to_dict()

    c = A.load_complaints(sources.path("complaints"), "CRR - NOMC", site_grid)
    cp = c.groupby(["sid", "m"]).size()
    CM = A.LC             # last month of the complaints file

    # the 3D map counts each cut by analysis.ofc_month, the same months as every other page (Apr 554 ... Nov 510)
    o = A.load_ofc(sources.path("ofc"), site_grid)

    ids = [s for s in S if s in av.index]
    sites = []
    for sid in ids:
        s, a = S[sid], av.loc[sid]
        sites.append([sid, round(s["lat"], 5), round(s["lon"], 5), str(a.get("grid") or s.get("grid") or ""),
                      str(a.get("sub_region") or s.get("subregion") or ""), str(s.get("district") or ""),
                      [int(cp.get((sid, m), 0)) if m <= CM else None for m in range(1, N + 1)],
                      [r1(a.get(f"avail_{m}_2026")) for m in MON],
                      [r1(a.get(f"ls_{m}_2026")) for m in MON]])

    # fiber sections -> arcs between the two end sites
    def end(part):
        for k in re.findall(r"\d{4,5}", part):
            if k in S:
                return k
        return None

    # every register section (drawn or not) by type and sub-region: summary cuts, repeated cuts, sections and MTTR match the register
    register_secs = []
    for sec, g in o.groupby("sec"):
        ts = {}
        for (tp, sr, m), gt in g.groupby([g["Network Type (LH/Metro/FTTS)"].astype(str).str.strip(), g["Sub-Region"].astype(str).str.strip(), "m"]):
            y = ts.setdefault(tp, {}).setdefault(sr, [[0] * N, [0.0] * N, [0] * N])
            y[0][m - 1] += len(gt)
            y[1][m - 1] = round(y[1][m - 1] + float(gt["hrs"].fillna(0).sum()), 2)
            y[2][m - 1] += int(gt["hrs"].notna().sum())
        register_secs.append([sec[:80], ts])

    # a section with both end sites known is drawn as an arc; with one end known it still counts for that site (b = "")
    arcs, miss = {}, 0
    for sec, g in o.groupby("sec"):
        parts = [p for p in re.split(r"\s*-{3,}\s*", sec) if p.strip()]
        a_ = end(parts[0]) if parts else None
        b_ = end(parts[-1]) if len(parts) > 1 else None
        if a_ == b_:
            b_ = None
        if not a_ and not b_:
            miss += len(g)
            continue
        key = tuple(sorted(x for x in (a_, b_) if x)) + (("",) if not (a_ and b_) else ())
        x = arcs.setdefault(key, {"n": [0] * N, "h": [0.0] * N, "k": [0] * N, "t": {}, "sec": sec, "s": {}, "ts": {}})
        for m, gg in g.groupby("m"):
            x["n"][m - 1] += len(gg)
            x["h"][m - 1] += float(gg["hrs"].fillna(0).sum())
            x["k"][m - 1] += int(gg["hrs"].notna().sum())   # cuts with a Duration: MTR = h / k
            # the register's own Sub-Region per cut, so a sub-region view counts each cut exactly once
            for sr, gs in gg.groupby(gg["Sub-Region"].astype(str).str.strip()):
                y = x["s"].setdefault(sr, [[0] * N, [0.0] * N, [0] * N])
                y[0][m - 1] += len(gs)
                y[1][m - 1] += float(gs["hrs"].fillna(0).sum())
                y[2][m - 1] += int(gs["hrs"].notna().sum())
            # every cut by its own network type (FTTS / Metro / LH) and sub-region, so type totals and the type filter are exact
            for (tp, sr), gt in gg.groupby([gg["Network Type (LH/Metro/FTTS)"].astype(str).str.strip(), gg["Sub-Region"].astype(str).str.strip()]):
                y = x["ts"].setdefault(tp, {}).setdefault(sr, [[0] * N, [0.0] * N, [0] * N])
                y[0][m - 1] += len(gt)
                y[1][m - 1] += float(gt["hrs"].fillna(0).sum())
                y[2][m - 1] += int(gt["hrs"].notna().sum())
        for t, n in g["Network Type (LH/Metro/FTTS)"].astype(str).str.strip().value_counts().items():
            x["t"][t] = x["t"].get(t, 0) + int(n)
    arc_rows = [[k[0], k[1], max(v["t"], key=v["t"].get) if v["t"] else "", v["n"], [round(h, 2) for h in v["h"]], v["sec"][:80], v["k"],
                 {sr: [y[0], [round(h, 2) for h in y[1]], y[2]] for sr, y in v["s"].items()},
                 {tp: {sr: [y[0], [round(h, 2) for h in y[1]], y[2]] for sr, y in by.items()} for tp, by in v["ts"].items()}]
                for k, v in arcs.items()]

    out = {"months": [m.capitalize() for m in MON],
           "fields": {"site": ["id", "lat", "lon", "grid", "sub", "district", "cp", "avl", "ls"], "arc": ["a", "b", "type", "cuts", "hours", "section", "cuts_with_duration", "by_sub_region", "by_type_sub_region"]},
           "sites": sites, "arcs": arc_rows, "secs": register_secs,
           "register": {"cuts": [int((o.m == m).sum()) for m in range(1, N + 1)],
                        "cuts_type": {tp: [int(((o.m == m) & (o["Network Type (LH/Metro/FTTS)"].astype(str).str.strip() == tp)).sum()) for m in range(1, N + 1)]
                                      for tp in sorted(o["Network Type (LH/Metro/FTTS)"].astype(str).str.strip().unique())},
                        # every cut by sub-region and type, placed on the map or not, so the summary matches the register
                        "cuts_sub": {sr: {tp: [[int(((g.m == m) & (g.t == tp)).sum()) for m in range(1, N + 1)],
                                               [round(float(g.hrs[(g.m == m) & (g.t == tp)].fillna(0).sum()), 2) for m in range(1, N + 1)],
                                               [int(g.hrs[(g.m == m) & (g.t == tp)].notna().sum()) for m in range(1, N + 1)]] for tp in sorted(g.t.unique())}
                                     for sr, g in o.assign(t=o["Network Type (LH/Metro/FTTS)"].astype(str).str.strip(), sr=o["Sub-Region"].astype(str).str.strip()).groupby("sr")},
                        "dl": dismantled_locked(),   # Grid Tracker sites marked Dismantled/Locked: left out of repeated complaints
                        "complaints": A._monthly_all(sources.path("complaints"), "CRR - NOMC")},   # every complaint, with or without a site ID
           "cuts_to": A.LO,   # last month of the OFC file: later months have no fiber cuts to show
           "meta": {"sites": len(sites), "complaints": int(c.m.between(1, N).sum()), "complaints_on_map": int(sum(sum(v or 0 for v in s[6]) for s in sites)),
                    "cuts": int(len(o)), "cuts_on_map": int(sum(sum(a[3]) for a in arc_rows)), "cuts_unplaced": int(miss),
                    "arcs": sum(1 for a in arc_rows if a[1]), "one_end": sum(1 for a in arc_rows if not a[1])}}
    dst = JS / "geo3d_data.js"
    dst.write_text("/* generated by cross_analysis/tools/build_geo3d.py */\nwindow.GEO3D=" + json.dumps(out, separators=(",", ":")) + ";\n", encoding="utf-8")
    print(out["meta"], dst.stat().st_size)


if __name__ == "__main__":
    main()
