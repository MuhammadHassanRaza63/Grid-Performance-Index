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
    print(len(sites), "sites; loss", round(loss, 1), "uplift", round(up, 1), dict(Counter(s[15] for s in sites)))


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(sys.argv[1])
