"""Builds grid_report/data/trrev.json: traffic vs revenue movement per site, compared by the rule of all dashboards
(monthly_update.sources.compare): Nov-26 vs Oct-26, Dec: Q4-26 vs Q3-26 (monthly averages of each site).

Used by the Breakdown tab of /grid/analysis/ ("Traffic and revenue moved together" and "Divergence") and by Grid actions.
Source: sheet "Tracker" of the Grid Excellence workbook report.json was built from (one row per site).

Rules:
  existing site = data and revenue of both months above 0
  traffic up / down  = data change above +50 / below -50 GB/day, otherwise flat
  revenue up / down  = revenue change above +50K / below -50K Rs/month, otherwise flat
  trend index        = month total / previous-month total x 100 (the previous month = 100)

Both-down diagnostics (Grid actions tab), measured values only:
  availability fell = cell availability of the report month at least 1% below the month before
  LS = load shedding of the two months (hours/day)
  revenue spike = one month of this year at 5x or more the median of its other months (revenue change overstated)

Run from the project root:  venv/Scripts/python.exe -m grid_report.tools.build_trrev   (import_workbook runs it too)
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "grid_report" / "data" / "trrev.json"

BAND_DATA, BAND_REV = 50.0, 50000.0
AVAIL_DROP = -1.0   # % change


def num(v):
    try:
        x = float(v)
        return x if x == x else None
    except (TypeError, ValueError):
        return None


def band(x, b):
    return "u" if x > b else ("d" if x < -b else "f")


def avg(vals):
    v = [x for x in vals if x is not None]
    return sum(v) / len(v) if v else None


def median(vals):
    v = sorted(x for x in vals if x is not None)
    if not v:
        return None
    n = len(v)
    return v[n // 2] if n % 2 else (v[n // 2 - 1] + v[n // 2]) / 2


def spike(rev):
    """one month at 5x or more the median of the other months"""
    for i, x in enumerate(rev):
        rest = median([y for j, y in enumerate(rev) if j != i])
        if x and rest and rest > 0 and x >= 5 * rest:
            return True
    return False


def bd_group(sites):
    r = lambda v, d=2: round(v, d) if v is not None else None  # noqa: E731
    return {"n": len(sites), "dd": round(sum(s["dd"] for s in sites), 1), "dr": round(sum(s["dr"] for s in sites), 1),
            "pd": round(sum(s["pd"] for s in sites), 1), "pr": round(sum(s["pr"] for s in sites), 1),
            "av_p": r(median([s["avp"] for s in sites])), "av_n": r(median([s["avn"] for s in sites])),
            "ls_p": r(avg([s["lsp"] for s in sites])), "ls_n": r(avg([s["lsn"] for s in sites])),
            "spikes": sum(1 for s in sites if s["spike"])}


def both_down(sites):
    """both-down sites split by availability change; cities ranked by traffic lost"""
    bd = [s for s in sites if s["c"] == "dd"]
    for s in bd:
        s["dav"] = (s["avn"] - s["avp"]) / s["avp"] * 100 if s["avn"] is not None and s["avp"] else None
        s["fell"] = s["dav"] is not None and s["dav"] <= AVAIL_DROP
    cities = {}
    for s in bd:
        cities.setdefault(s["city"], []).append(s)
    top = sorted(cities.items(), key=lambda kv: sum(x["dd"] for x in kv[1]))[:10]
    def sub_of(lst):
        c = {}
        for x in lst:
            c[x["sub"]] = c.get(x["sub"], 0) + 1
        return max(c, key=c.get)
    return {
        "fell": bd_group([s for s in bd if s["fell"]]), "held": bd_group([s for s in bd if not s["fell"]]),
        "cities": [{"city": k, "sub": sub_of(v), "n": len(v), "fell": sum(1 for x in v if x["fell"]),
                    "dd": round(sum(x["dd"] for x in v), 1), "dr": round(sum(x["dr"] for x in v), 1),
                    "spikes": sum(1 for x in v if x["spike"])} for k, v in top],
    }


def block(sites):
    """totals for one group of sites"""
    n, k = len(sites), len(sites[0]["md"]) if sites else 0
    out = {"n": n, "dd": 0.0, "dr": 0.0, "pd": 0.0, "pr": 0.0}
    md, mr = [0.0] * k, [0.0] * k
    av_p, av_n = [], []
    for s in sites:
        out["dd"] += s["dd"]; out["dr"] += s["dr"]; out["pd"] += s["pd"]; out["pr"] += s["pr"]
        for i in range(k):
            md[i] += s["md"][i] or 0.0
            mr[i] += s["mr"][i] or 0.0
        if s["avp"] is not None:
            av_p.append(s["avp"])
        if s["avn"] is not None:
            av_n.append(s["avn"])
    out["tidx"] = [round(v / out["pd"] * 100, 2) if out["pd"] else None for v in md]
    out["ridx"] = [round(v / out["pr"] * 100, 2) if out["pr"] else None for v in mr]
    out["av_p"] = round(sum(av_p) / len(av_p), 2) if av_p else None
    out["av_n"] = round(sum(av_n) / len(av_n), 2) if av_n else None
    for k in ("dd", "dr", "pd", "pr"):
        out[k] = round(out[k], 1)
    return out


def scope(sites):
    cls = {}
    for s in sites:
        cls.setdefault(s["c"], []).append(s)
    res = {"n": len(sites), "cls": {k: block(cls.get(k, [])) for k in
                                    ("uu", "uf", "ud", "fu", "ff", "fd", "du", "df", "dd")}}
    res["drop"] = block([s for s in sites if s["c"][0] == "d"])   # every traffic-down site
    res["bd"] = both_down(sites)
    return res


def main():
    from grid_report.tracker import _sid, _tracker
    df, blocks, labels = _tracker()
    yr = labels[-1].split("-")[1]
    ym = [i for i, x in enumerate(labels) if x.endswith("-" + yr)]          # months of the report year
    if len(ym) < 2:
        raise SystemExit("needs two months of the report year")
    col = {k: [[num(v) for v in df.iloc[:, blocks[k][i]]] for i in ym] for k in ("data", "rev", "avl", "ls")}
    from monthly_update.sources import compare, mean_of
    bm, cm, bl, cl = compare(len(ym))
    was, new = (lambda s: mean_of(s, bm)), (lambda s: mean_of(s, cm))
    months, prev, now = [labels[i].split("-")[0] for i in ym], f"{bl}-{yr}", f"{cl}-{yr}"
    text = lambda name: ["" if v is None or v != v else str(v).strip() for v in df[name]]  # noqa: E731
    ids, sub_, city, grid = [_sid(v) for v in df["Site"]], text("Sub-Region"), text("City"), text("Grid")
    sites = []
    for n in range(len(df)):
        md, mr = [m[n] for m in col["data"]], [m[n] for m in col["rev"]]
        pd_, nd, pr, nr = was(md), new(md), was(mr), new(mr)
        if not all(v and v > 0 for v in (pd_, nd, pr, nr)):
            continue
        dd, dr = nd - pd_, nr - pr
        av, ls = [m[n] for m in col["avl"]], [m[n] for m in col["ls"]]
        sites.append({
            "sub": sub_[n], "c": band(dd, BAND_DATA) + band(dr, BAND_REV),
            "dd": dd, "dr": dr, "pd": pd_, "pr": pr, "md": md, "mr": mr,
            "avp": was(av), "avn": new(av), "lsp": was(ls), "lsn": new(ls),
            "id": ids[n], "city": city[n], "grid": grid[n], "spike": spike(mr),
        })
    subs = sorted({s["sub"] for s in sites if s["sub"].startswith("Central-")})
    out = {
        "period": f"{now} vs {prev}", "prev": prev, "now": now, "months": months, "band_data": BAND_DATA, "band_rev": BAND_REV,
        "total_sites": len(df), "scopes": {"Central": scope(sites)},
    }
    for sub in subs:
        out["scopes"][sub] = scope([s for s in sites if s["sub"] == sub])
    # scatter points for every both-down site: [site, sub-region, availability change %, data change %, availability fell]
    out["bd_points"] = [[s["id"], s["sub"], round(s["dav"], 2) if s["dav"] is not None else None, round(s["dd"] / s["pd"] * 100, 1), 1 if s["fell"] else 0, s["city"]]
                        for s in sites if s["c"] == "dd"]
    out["avail_drop_pp"] = AVAIL_DROP
    OUT.write_text(json.dumps(out, separators=(",", ":")), encoding="utf-8")
    c = out["scopes"]["Central"]
    print(f"both down: availability fell {c['bd']['fell']['n']:,} · held {c['bd']['held']['n']:,} · revenue spikes {c['bd']['fell']['spikes'] + c['bd']['held']['spikes']}")
    print(f"Written {OUT} · {c['n']:,} existing sites of {len(df):,} · both down {c['cls']['dd']['n']:,} · both up {c['cls']['uu']['n']:,} · flat {c['cls']['ff']['n']:,}")


if __name__ == "__main__":
    main()
