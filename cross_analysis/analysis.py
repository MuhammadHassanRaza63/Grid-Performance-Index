"""Pure pandas logic (no Django imports) - builds the JSON the Cross Analysis page reads.

Periods: H1 = Jan-Jun, Q3 = Jul-Sep, then every Q4 month up to the report month (monthly_update/sources.json). Year 2026 only.
Rank 1 = worst (most complaints / most fiber cuts).
"""
import json
import re
from datetime import datetime

import pandas as pd

from monthly_update import sources
from .gridlink import build_gridlink
from .ofc_ops import build_ofc_ops

LM = sources.month_no()                              # last month of the build (Nov = 11)
LC, LO = sources.month_no("complaints"), sources.month_no("ofc")   # last month of the complaints file and of the OFC file
MON = [m.lower() for m in sources.MON[:LM]]          # jan .. last month
Q4M = range(10, LM + 1)                              # Q4 months in the data, each its own period
PERIODS = {"all": range(1, LM + 1), "h1": range(1, min(6, LM) + 1), **({"q3": range(7, min(9, LM) + 1)} if LM > 6 else {}), **{MON[m - 1]: [m] for m in Q4M}}
LABELS = {"all": f"Jan - {sources.MON[LM - 1]} 2026", "h1": f"H1 (Jan - {sources.MON[min(6, LM) - 1]})", "q3": f"Q3 (Jul - {sources.MON[min(9, LM) - 1]})",
          **{MON[m - 1]: sources.FULL[m - 1] for m in Q4M}}
LABELS = {k: v for k, v in LABELS.items() if k in PERIODS}
PCOLS = tuple(p for p in PERIODS if p != "all")
def every(df):
    """The periods a key must be seen in to count as "in every period": H1, Q3 and October, those the file has."""
    return [p for p in ("h1", "q3", "oct") if p in PERIODS and PERIODS[p][0] <= df.m.max()]


_per = lambda m: "h1" if m <= 6 else "q3" if m <= 9 else MON[int(m) - 1]  # noqa: E731
TOP_N, CHRONIC_N = 15, 30


def _sid(v):
    return re.sub(r"\.0$", "", str(v).strip())


def _mask(v):
    d = re.sub(r"\D", "", str(v))[-10:]
    return f"0{d[:3]}****{d[-3:]}" if len(d) >= 7 else d


def _mode(s):
    s = s.dropna()
    return s.mode().iat[0] if len(s) else ""


def load_complaints(path, sheet, site_grid):
    cols = ["Month#", "MSISDN", "SkillName", "Site ID", "Sub Tagging"]
    df = pd.read_excel(path, sheet_name=sheet, usecols=cols)
    df = df.rename(columns={"Month#": "m", "Sub Tagging": "tag"})
    df["sid"] = df["Site ID"].map(_sid)
    df = df[~df["sid"].str.lower().isin(["", "-", "nan", "none", "0"])].copy()   # complaints without a site id
    df["grid"] = df["sid"].map(site_grid)
    df["cust"] = df["MSISDN"].map(_mask)
    fop = df["SkillName"].astype(str).str.findall(r"FOPs\s*C(\d)")
    df["fop"] = fop.map(lambda x: f"FOPs C{x[-1]}" if x else None)
    return df[df.m.between(1, LM)]   # Jan..last month


_MONTHS = {m: i for i, m in enumerate(["january", "february", "march", "april", "may", "june", "july", "august",
                                        "september", "october", "november", "december"], 1)}


def ofc_month(df):
    """Month number of each OFC register row, the same rule as the Customer Complaints dashboards:
    2026 rows by the register's 'Month' column (Apr 554, Jun 724, Sep 576, Oct 541), except the last month of the
    2026 register (Nov), which keeps only the cuts dated in it (510; the 2 cuts dated 1 Dec fall on month 12).
    Other years by the month of their Date."""
    d = pd.to_datetime(df["Date"], errors="coerce").dt.month
    if "Month" not in df.columns or "Year" not in df.columns:
        return d
    rm = df["Month"].astype(str).str.strip().str.lower().map(_MONTHS)
    y26 = (pd.to_numeric(df["Year"], errors="coerce") == 2026) & rm.notna()
    if not y26.any():
        return d
    last = int(rm[y26].max())
    hy = rm.where(rm < last, d.where(d == last, 12))
    return d.where(~y26, hy)


def load_ofc(path, site_grid):
    df = pd.read_excel(path)
    df = df[(df["Year"] == 2026) & (df["OFC / Non OFC"].astype(str).str.strip().str.upper() == "OFC")].copy()
    df["m"] = ofc_month(df)
    df = df[df.m.between(1, LM)]   # Jan..last month
    # A --- B and B --- A are the same section
    df["sec"] = df["OFC Sections"].astype(str).map(
        lambda v: " --- ".join(sorted(t.strip() for t in re.split(r"\s*-{3,}\s*", v) if t.strip())))

    def grid(s):
        for k in re.findall(r"\d{4,5}", s):
            if k in site_grid:
                return site_grid[k]
        return None

    gmap = {s: grid(s) for s in df["sec"].unique()}
    df["grid"] = df["sec"].map(gmap)
    df["fop"] = df["Sub-Region"].astype(str).str.extract(r"(\d)")[0].map(lambda x: f"FOPs C{x}" if pd.notna(x) else None)
    df["hrs"] = pd.to_numeric(df["Duration"], errors="coerce") / 60
    return df


def _count(df, months):
    return int(df.m.isin(months).sum())


def repeat_block(df, key, meta):
    """Per period: top repeating keys (count>=2); plus 'chronic' = keys seen in H1, Q3 and Oct (those the data has)."""
    pv = df.pivot_table(index=key, columns=df.m.map(_per),
                        values="m", aggfunc="count", fill_value=0)
    for c in PCOLS:
        if c not in pv:
            pv[c] = 0
    pv["all"] = pv[list(PCOLS)].sum(axis=1)
    m = meta(df, key)
    pv = pv.join(m)

    def rows(t):
        return [{"k": str(i), "g": r.g, "t": r.t, **{c: int(r[c]) for c in PCOLS}, "all": int(r["all"])}
                for i, r in t.iterrows()]

    lists = {}
    for p in PERIODS:
        t = pv[pv[p] >= 2].sort_values([p, "all"], ascending=False).head(TOP_N)
        lists[p] = rows(t)
    chronic = pv[(pv[every(df)] > 0).all(axis=1)].sort_values("all", ascending=False)
    kpi = {}
    for p, months in PERIODS.items():
        s = df[df.m.isin(months)].groupby(key).size()
        kpi[p] = {"total": int(s.sum()), "unique": int(len(s)), "repeat": int((s >= 2).sum()),
                  "repeat_events": int(s[s >= 2].sum())}
    return {"lists": lists, "chronic": rows(chronic.head(CHRONIC_N)), "chronic_total": int(len(chronic)), "kpi": kpi}


def _sub_name(v):
    m = re.search(r"(\d)", str(v))
    return f"Central-{m.group(1)}" if m else None


def repeat_by_sub(df, key, sub):
    """Jan-Nov repeat counts per sub-region. `sub` = Series (same index as df) with the sub-region of each row.
    A key (site / fiber section) belongs to the sub-region it appears in most."""
    d = df.assign(_sub=sub.map(_sub_name)).dropna(subset=["_sub"])
    home = d.groupby(key)["_sub"].agg(_mode)
    per = d.m.map(_per)
    pv = d.assign(_p=per).pivot_table(index=key, columns="_p", values="m", aggfunc="count", fill_value=0)
    for c in PCOLS:
        if c not in pv:
            pv[c] = 0
    pv["all"] = pv[list(PCOLS)].sum(axis=1)
    pv["sub"] = home.reindex(pv.index)
    out, ev = {}, every(df)
    for s, t in pv.groupby("sub"):
        out[s] = {"total": int(t["all"].sum()), "unique": int(len(t)), "repeat": int((t["all"] >= 2).sum()),
                  "repeat_events": int(t.loc[t["all"] >= 2, "all"].sum()),
                  "repeat5": int((t["all"] >= 5).sum()), "repeat5_events": int(t.loc[t["all"] >= 5, "all"].sum()),
                  "chronic": int((t[ev] > 0).all(axis=1).sum()),
                  "chronic5": int(((t[ev] > 0).all(axis=1) & (t["all"] >= 5)).sum())}
    return out


HOT_N = 5


def hot_sites(c, av, n=HOT_N):
    """Per month: sites with n+ complaints that month, their complaints, and their mean availability that month."""
    avl = av.assign(_sid=av.site_id.map(_sid)).drop_duplicates("_sid").set_index("_sid")
    out = {"min": n, "sites": [], "cmp": [], "avail": [], "net_avail": []}
    for i, m in enumerate(MON[:LC], start=1):
        per = c[c.m == i].groupby("sid").size()
        hot = per[per >= n]
        col = f"avail_{m}_2026"
        a = pd.to_numeric(avl[col], errors="coerce") if col in avl else pd.Series(dtype=float)
        ha = a.reindex(hot.index).dropna()
        out["sites"].append(int(len(hot)))
        out["cmp"].append(int(hot.sum()))
        out["avail"].append(round(float(ha.mean()), 2) if len(ha) else None)
        out["net_avail"].append(round(float(a.mean()), 2) if len(a.dropna()) else None)
    return out


def rank_table(rows, keys):
    t = pd.DataFrame(rows)
    t["c_rank"] = t["complaints"].rank(method="min", ascending=False).astype(int)
    t["o_rank"] = t["ofc"].rank(method="min", ascending=False).astype(int)
    t["score"] = (t["c_rank"] + t["o_rank"]) / 2
    t["tot"] = t["complaints"] + t["ofc"]
    t = t.sort_values(["score", "tot"], ascending=[True, False]).reset_index(drop=True)
    t["rank"] = range(1, len(t) + 1)
    return t.drop(columns=["tot"]).to_dict("records")


def _monthly_all(path, sheet):
    """Every complaint in the tab by month (Jan..last month), with or without a site ID."""
    m = pd.read_excel(path, sheet_name=sheet, usecols=["Month#"])["Month#"]
    v = [int((m == i).sum()) for i in range(1, LM + 1)]
    while v and not v[-1]:
        v.pop()
    return v


def build(complaints_xlsx, ofc_xlsx, availability_xlsx, sheet="CRR - NOMC"):
    av = pd.read_excel(availability_xlsx, usecols=lambda x: x in ("site_id", "sub_region", "grid") or (x.startswith("avail_") and x.endswith("_2026")))
    sources.add_tracker_months(av)                   # months after the availability file
    site_grid = dict(zip(av.site_id.map(_sid), av.grid))
    c = load_complaints(complaints_xlsx, sheet, site_grid)
    o = load_ofc(ofc_xlsx, site_grid)

    cm = lambda d, k: pd.DataFrame({  # noqa: E731
        "g": d.groupby(k)["grid"].agg(_mode), "t": d.groupby(k)["tag"].agg(_mode)})
    cust_meta = lambda d, k: pd.DataFrame({  # noqa: E731
        "g": d.groupby(k)["sid"].nunique().map(lambda n: f"{n} site(s)"), "t": d.groupby(k)["tag"].agg(_mode)})
    ofc_meta = lambda d, k: pd.DataFrame({  # noqa: E731
        "g": d.groupby(k)["grid"].agg(_mode),
        "t": d.groupby(k).apply(lambda x: f"{_mode(x['Sub-Region'])} | {_mode(x['Network Type (LH/Metro/FTTS)'])} | {x['hrs'].sum():.0f} h down")})

    monthly = lambda d: [int((d.m == i).sum()) for i in range(1, int(d.m.max()) + 1)]  # noqa: E731   complaints and OFC Jan-Nov
    out = {
        "meta": {"generated": datetime.now().strftime("%Y-%m-%d %H:%M"), "labels": LABELS,
                 "complaint_sheet": sheet, "complaints": int(len(c)), "ofc_cuts": int(len(o)),
                 "ofc_unmapped_grid": int(o.grid.isna().sum()), "complaints_unmapped_grid": int(c.grid.isna().sum())},
        # monthly = complaints with a site ID (needed for grid / site / map views); monthly_all = every complaint in the tab (Central totals)
        "complaints": {"monthly": monthly(c), "monthly_all": _monthly_all(complaints_xlsx, sheet),
                       "site": repeat_block(c, "sid", cm), "customer": repeat_block(c, "cust", cust_meta)},
        "ofc": {"monthly": monthly(o), "section": repeat_block(o, "sec", ofc_meta)},
        "ranking": {"grid": {}, "fop": {}},
    }
    site_sub = dict(zip(av.site_id.map(_sid), av.sub_region))
    out["complaints"]["by_sub"] = repeat_by_sub(c, "sid", c["sid"].map(site_sub))
    out["ofc"]["by_sub"] = repeat_by_sub(o, "sec", o["Sub-Region"])
    out["ofc"]["ops"] = build_ofc_ops(o, site_grid)
    out["complaints"]["hot"] = hot_sites(c, av)
    out["gridlink"] = build_gridlink(c, o, av)
    sites = av.groupby("grid").agg(sites=("site_id", "nunique"), sub=("sub_region", "first"))
    for p, months in PERIODS.items():
        cc, oo = c[c.m.isin(months)], o[o.m.isin(months)]
        g = sites.copy()
        g["complaints"] = cc.groupby("grid").size().reindex(g.index).fillna(0).astype(int)
        g["ofc"] = oo.groupby("grid").size().reindex(g.index).fillna(0).astype(int)
        g = g.reset_index().rename(columns={"grid": "name", "sub": "sub"})
        g["c_rate"] = (g.complaints / g.sites * 100).round(1)
        g["o_rate"] = (g.ofc / g.sites * 100).round(1)
        out["ranking"]["grid"][p] = rank_table(g.to_dict("records"), None)
        f = pd.DataFrame({"name": [f"FOPs C{i}" for i in range(1, 7)]})
        f["complaints"] = f.name.map(cc.groupby("fop").size()).fillna(0).astype(int)
        f["ofc"] = f.name.map(oo.groupby("fop").size()).fillna(0).astype(int)
        out["ranking"]["fop"][p] = rank_table(f.to_dict("records"), None)
    return out


def save(payload, path):
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, ensure_ascii=False, default=lambda x: x.item() if hasattr(x, "item") else str(x))
