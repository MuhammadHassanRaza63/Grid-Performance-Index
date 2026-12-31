"""360° Peer & Cluster: build data/js/peer360.js from the 360° Revenue Category Conversion workbook (sheet Site_360).

  python -m cross_analysis.tools.build_peer360 "<workbook.xlsx>"

Impacted sites = assessed sites with a traffic drop (Nov-26 vs Q1-26, the workbook's "Traffic drop" flag).
Loss and nearby uplift are the workbook's own columns (own data loss vs Q1, nearby data gain allocated).
"""
import json
import sys
from collections import Counter
from pathlib import Path

import openpyxl

OUT = Path(__file__).resolve().parents[1] / "data" / "js" / "peer360.js"
OUT_LTE = OUT.with_name("peer_lte.js")          # LTE Performance section of the Insights page: same sites, same numbers
ASSESS = {"No traffic loss": "#94A3B8", "High Observed Uplift": "#14B870", "No Observed Uplift": "#2F6BFF",
          "Moderate Observed Uplift": "#8B5CF6", "Low Observed Uplift": "#FF9A1F"}
HIGH, MODERATE = 0.8, 0.5
RADIUS = {"Dense urban": 0.5, "Urban": 1, "Sub urban": 2, "Rural": 3, "Highway": 3}


def main(path):
    ws = openpyxl.load_workbook(path, read_only=True, data_only=True)["Site_360"]
    col = lambda r, c: r[openpyxl.utils.column_index_from_string(c) - 1]
    num = lambda v: float(v or 0)
    sites = []
    for r in ws.iter_rows(min_row=3, values_only=True):
        if r[0] is None or col(r, "AT") != "Y" or col(r, "AU") != "Y":
            continue
        loss, up, terr = num(col(r, "BS")), num(col(r, "BU")), col(r, "E")
        a = up / loss if loss > 0 else 0.0
        assess = ("No traffic loss" if loss <= 0 else "High Observed Uplift" if a >= HIGH else
                  "Moderate Observed Uplift" if a >= MODERATE else "Low Observed Uplift" if a > 0 else "No Observed Uplift")
        near, radius = int(num(col(r, "BD"))), RADIUS[terr]
        sites.append([col(r, "A"), col(r, "B"), col(r, "C"), terr, radius, radius,
                      num(col(r, "AE")), num(col(r, "AH")), loss, near, up, a, near, up, a, assess, loss * 30, up * 30,
                      num(col(r, "BG")), num(col(r, "BE")), num(col(r, "BN")), num(col(r, "BL"))])
    data = {"region": "Central Region", "month": "Nov-26", "base": "Q1-26", "days": 30,
            "thresholds": {"high": HIGH, "moderate": MODERATE},
            "radius": {k: [v, v, ""] for k, v in RADIUS.items()}, "method": [], "sites": sites, "neighbors": []}
    OUT.write_text("window.PEER_DATA = " + json.dumps(data, separators=(",", ":"), ensure_ascii=False) + ";\n", encoding="utf-8")
    loss, up = sum(s[8] for s in sites), sum(s[10] for s in sites)

    def groups(index, name):
        out = []
        for key in sorted({s[index] for s in sites}):
            g = [s for s in sites if s[index] == key]
            out.append({name: key, "sites": len(g), "loss": round(sum(s[8] for s in g), 2), "ext": round(sum(s[10] for s in g), 2)})
        return out

    near = sum(s[9] for s in sites)
    lte = {"period": "Nov-26", "base": "Q1-26", "days": 30, "baseline": round(sum(s[6] for s in sites), 1),
           "current": round(sum(s[7] for s in sites), 1), "impacted": len(sites), "dropped": sum(s[8] > 0 for s in sites),
           "neighbors": {"ext": near}, "subs": groups(1, "sub"), "terrain": groups(3, "t"),
           "assess": [{"k": k, "n": n, "c": ASSESS[k]} for k, n in Counter(s[15] for s in sites).most_common()]}
    OUT_LTE.write_text("window.PEER_LTE = " + json.dumps(lte, separators=(",", ":"), ensure_ascii=False) + ";\n", encoding="utf-8")
    print(len(sites), "sites; loss", round(loss, 1), "uplift", round(up, 1), dict(Counter(s[15] for s in sites)))


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(sys.argv[1])
