"""Builds grid_report/data/trrev.json: traffic vs revenue movement per site, Oct-26 vs the Q1-26 average.

Used by the Breakdown tab of /grid/analysis/ ("Traffic and revenue moved together" and "Divergence").
Source: cross_analysis/data/tracker.json (one row per site, built from the master tracker).

Rules (same as the management slides):
  existing site = Q1-26 data avg, Q1-26 revenue avg, Oct-26 data and Oct-26 revenue all > 0   (7,049 sites)
  traffic up / down  = Data Growth (Oct - Q1-26) above +50 / below -50 GB/day, otherwise flat
  revenue up / down  = Rev Growth (Oct - Q1-26) above +50K / below -50K Rs/month, otherwise flat

Both-down diagnostics (Grid actions tab), measured values only:
  availability fell = Oct-26 cell availability at least 1 pp below the site's Q1-26 average
  LS = Q1-26 average vs Oct-26 load shedding (hours/day)
  revenue spike = one 2026 month at 5x or more the median of the other 2026 months (revenue change overstated)

Run from the project root:  venv/Scripts/python.exe -m grid_report.tools.build_trrev
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "cross_analysis" / "data" / "tracker.json"
OUT = ROOT / "grid_report" / "data" / "trrev.json"

BAND_DATA, BAND_REV = 50.0, 50000.0
MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct"]
DATA_COL = [f"Avg Data(GB) {m}-26" for m in MONTHS]
REV_COL = [f"Rev Normalized*30 {m}-26" for m in MONTHS]
AV_COL = [f"CellA {m}-26" for m in MONTHS]
LS_Q1, LS_OCT = ["Jan-26 LS", "Feb-26 LS", "Mar-26 LS"], "Oct-26 LS"
AVAIL_DROP = -1.0   # pp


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
            "q1d": round(sum(s["q1d"] for s in sites), 1), "q1r": round(sum(s["q1r"] for s in sites), 1),
            "av_q1": r(median([s["avq1"] for s in sites])), "av_oct": r(median([s["avoct"] for s in sites])),
            "ls_q1": r(avg([s["lsq1"] for s in sites])), "ls_oct": r(avg([s["lsoct"] for s in sites])),
            "spikes": sum(1 for s in sites if s["spike"])}


def both_down(sites):
    """both-down sites split by availability change; cities ranked by traffic lost"""
    bd = [s for s in sites if s["c"] == "dd"]
    for s in bd:
        s["dav"] = (s["avoct"] - s["avq1"]) if s["avoct"] is not None and s["avq1"] is not None else None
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
    n = len(sites)
    out = {"n": n, "dd": 0.0, "dr": 0.0, "q1d": 0.0, "q1r": 0.0}
    md, mr = [0.0] * 10, [0.0] * 10
    av_q1, av_oct = [], []
    for s in sites:
        out["dd"] += s["dd"]; out["dr"] += s["dr"]; out["q1d"] += s["q1d"]; out["q1r"] += s["q1r"]
        for i in range(10):
            md[i] += s["md"][i] or 0.0
            mr[i] += s["mr"][i] or 0.0
        if s["avq1"] is not None:
            av_q1.append(s["avq1"])
        if s["avoct"] is not None:
            av_oct.append(s["avoct"])
    out["tidx"] = [round(v / out["q1d"] * 100, 2) if out["q1d"] else None for v in md]
    out["ridx"] = [round(v / out["q1r"] * 100, 2) if out["q1r"] else None for v in mr]
    out["av_q1"] = round(sum(av_q1) / len(av_q1), 2) if av_q1 else None
    out["av_oct"] = round(sum(av_oct) / len(av_oct), 2) if av_oct else None
    for k in ("dd", "dr", "q1d", "q1r"):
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
    rows = json.loads(SRC.read_text(encoding="utf-8"))
    sites = []
    for r in rows:
        q1d, q1r = num(r.get("Q1-26 Data avg")), num(r.get("Q1-26 Revenue avg"))
        od, orv = num(r.get("Avg Data(GB) Oct-26")), num(r.get("Rev Normalized*30 Oct-26"))
        if not all(v and v > 0 for v in (q1d, q1r, od, orv)):
            continue
        dd, dr = num(r.get("Data Growth (Oct - Q1-26)")) or 0.0, num(r.get("Rev Growth (Oct - Q1-26)")) or 0.0
        av = [num(r.get(c)) for c in AV_COL]
        q1av = [v for v in av[:3] if v is not None]
        sites.append({
            "sub": r.get("Sub-Region") or "", "c": band(dd, BAND_DATA) + band(dr, BAND_REV),
            "dd": dd, "dr": dr, "q1d": q1d, "q1r": q1r,
            "md": [num(r.get(c)) for c in DATA_COL], "mr": [num(r.get(c)) for c in REV_COL],
            "avq1": sum(q1av) / len(q1av) if q1av else None, "avoct": av[9],
            "id": str(r.get("Site") or ""), "city": r.get("City") or "", "grid": r.get("Grid") or "",
            "lsq1": avg([num(r.get(c)) for c in LS_Q1]), "lsoct": num(r.get(LS_OCT)),
            "spike": spike([num(r.get(c)) for c in REV_COL]),
        })
    subs = sorted({s["sub"] for s in sites if s["sub"].startswith("Central-")})
    out = {
        "period": "Oct-26 vs Avg Q1-26", "months": MONTHS, "band_data": BAND_DATA, "band_rev": BAND_REV,
        "total_sites": len(rows), "scopes": {"Central": scope(sites)},
    }
    for sub in subs:
        out["scopes"][sub] = scope([s for s in sites if s["sub"] == sub])
    # scatter points for every both-down site: [site, sub-region, delta availability pp, delta data % of Q1, availability fell]
    out["bd_points"] = [[s["id"], s["sub"], round(s["dav"], 2) if s["dav"] is not None else None, round(s["dd"] / s["q1d"] * 100, 1), 1 if s["fell"] else 0, s["city"]]
                        for s in sites if s["c"] == "dd"]
    out["avail_drop_pp"] = AVAIL_DROP
    OUT.write_text(json.dumps(out, separators=(",", ":")), encoding="utf-8")
    c = out["scopes"]["Central"]
    print(f"both down: availability fell {c['bd']['fell']['n']:,} · held {c['bd']['held']['n']:,} · revenue spikes {c['bd']['fell']['spikes'] + c['bd']['held']['spikes']}")
    print(f"Written {OUT} · {c['n']:,} existing sites of {len(rows):,} · both down {c['cls']['dd']['n']:,} · both up {c['cls']['uu']['n']:,} · flat {c['cls']['ff']['n']:,}")


if __name__ == "__main__":
    main()
