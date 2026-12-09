"""Grid-level month-by-month link between customer complaints and fiber cuts (pure pandas)."""
import pandas as pd


def _series(d, key, value, n):
    s = d[d[key] == value].groupby("m").size()
    return [int(s.get(i, 0)) for i in range(1, n + 1)]


def build_gridlink(c, o, av):
    """c / o = loaded complaint & OFC frames (columns m, grid, sid / sec). av = availability frame (site_id, sub_region, grid)."""
    sites = av.groupby("grid").agg(sites=("site_id", "nunique"), sub=("sub_region", "first")).reset_index()
    nc, no = int(c.m.max()), int(o.m.max())   # complaints run to Oct, OFC cuts to Nov
    grids = []
    for _, r in sites.iterrows():
        cs, os_ = _series(c, "grid", r.grid, nc), _series(o, "grid", r.grid, no)
        grids.append({"grid": r.grid, "sub": r["sub"], "sites": int(r.sites), "c": cs, "o": os_,
                      "c_total": sum(cs), "o_total": sum(os_)})
    subs = []
    for sub in sorted(sites["sub"].dropna().unique()):
        gs = [g for g in grids if g["sub"] == sub]
        cs = [sum(g["c"][i] for g in gs) for i in range(nc)]
        os_ = [sum(g["o"][i] for g in gs) for i in range(no)]
        subs.append({"sub": sub, "sites": sum(g["sites"] for g in gs), "c": cs, "o": os_})
    # events that come from repeat entities, per month
    rs = c.groupby("sid").size()
    ro = o.groupby("sec").size()
    rc = c[c.sid.isin(rs[rs >= 2].index)]
    rf = o[o.sec.isin(ro[ro >= 2].index)]
    return {"grids": grids, "subs": subs,
            "repeat_monthly": {"complaints": [int((rc.m == i).sum()) for i in range(1, nc + 1)],
                               "cuts": [int((rf.m == i).sum()) for i in range(1, no + 1)]}}
