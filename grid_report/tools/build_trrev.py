"""Builds grid_report/data/trrev.json: traffic vs revenue movement per site, Oct-26 vs the Q1-26 average.

Used by the Breakdown tab of /grid/analysis/ ("Traffic and revenue moved together" and "Divergence").
Source: cross_analysis/data/tracker.json (one row per site, built from the master tracker).

Rules (same as the management slides):
  existing site = Q1-26 data avg, Q1-26 revenue avg, Oct-26 data and Oct-26 revenue all > 0   (7,049 sites)
  traffic up / down  = Data Growth (Oct - Q1-26) above +50 / below -50 GB/day, otherwise flat
  revenue up / down  = Rev Growth (Oct - Q1-26) above +50K / below -50K Rs/month, otherwise flat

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


def num(v):
    try:
        x = float(v)
        return x if x == x else None
    except (TypeError, ValueError):
        return None


def band(x, b):
    return "u" if x > b else ("d" if x < -b else "f")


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
        })
    subs = sorted({s["sub"] for s in sites if s["sub"].startswith("Central-")})
    out = {
        "period": "Oct-26 vs Avg Q1-26", "months": MONTHS, "band_data": BAND_DATA, "band_rev": BAND_REV,
        "total_sites": len(rows), "scopes": {"Central": scope(sites)},
    }
    for sub in subs:
        out["scopes"][sub] = scope([s for s in sites if s["sub"] == sub])
    OUT.write_text(json.dumps(out, separators=(",", ":")), encoding="utf-8")
    c = out["scopes"]["Central"]
    print(f"Written {OUT} · {c['n']:,} existing sites of {len(rows):,} · both down {c['cls']['dd']['n']:,} · both up {c['cls']['uu']['n']:,} · flat {c['cls']['ff']['n']:,}")


if __name__ == "__main__":
    main()
