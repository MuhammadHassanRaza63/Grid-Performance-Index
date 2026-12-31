"""NWD Fuel & CP tab: build data/fuel_cp.json from "NWD Network COST (Fuel+CP) ... .xlsb".

  python -m cross_analysis.tools.build_fuel_cp "<workbook.xlsb>"        (needs: pip install pyxlsb)

Every number is copied from the workbook's summary sheets; nothing is re-calculated.
"Pre" / "Post" are Jan-Nov of the previous / current year, shown in the workbook in units, thousands or millions;
they are converted back to the unit of the monthly values (factor checked against the monthly average).
"""
import datetime as dt
import json
import statistics
import sys
from pathlib import Path

from pyxlsb import open_workbook

OUT = Path(__file__).resolve().parents[1] / "data" / "fuel_cp.json"
TITLES = {"Fuel Ltrs/site": "site.fuel_ltrs", "Units KWh/site": "site.cp_kwh", "Fuel PKR/site": "site.fuel_pkr",
          "Units PKR/site": "site.cp_pkr", "Fuel Ltrs Sum": "total.fuel_ltrs", "Units KWh Sum": "total.cp_kwh",
          "Fuel PKR Sum": "total.fuel_pkr", "Units PKR Sum": "total.cp_pkr", "DG Count": "count.dg", "Billing Sites": "count.sites"}
SEGMENTS = [("Access Only", "access"), ("Core Only", "core"), ("Access + Core", "combined")]


def num(v):
    return v if isinstance(v, float) else None


def rows_of(wb, name):
    with wb.get_sheet(name) as sheet:
        return [[c.v for c in r] for r in sheet.rows()]


def parse(rows, data, months):
    segment, blocks = None, {}
    for r in rows:
        first = str(r[0] or "").strip()
        for tail, key in SEGMENTS:
            if first.endswith(tail):
                segment = key
        heads = [i for i, v in enumerate(r) if isinstance(v, str) and v.strip() in TITLES]
        if heads:
            blocks = {}
            for i in heads:
                cols = []
                j = i + 4
                while j < len(r) and isinstance(r[j], float):
                    cols.append((j, (dt.date(1899, 12, 30) + dt.timedelta(days=int(r[j]))).strftime("%Y-%m")))
                    j += 1
                months.update(m for _, m in cols)
                blocks[i] = (TITLES[r[i].strip()], cols)
            continue
        for i, (key, cols) in blocks.items():
            area = str(r[i] or r[0] or "").strip()      # the right-hand tables share column A
            if segment and area.split("-")[0] in ("Central", "North", "South"):
                data.setdefault(segment, {}).setdefault(key, {})[area] = {
                    "pre": num(r[i + 1]), "post": num(r[i + 2]), "delta": num(r[i + 3]),
                    "m": {m: num(r[j]) for j, m in cols}}


def add_nationwide(data, months):
    """NWD = Central + North + South (the monthly tables have no NWD row). Per site = average of the three regions."""
    now_year = months[-1][:4]
    years = {"pre": [m for m in months if m[:4] != now_year], "post": [m for m in months if m[:4] == now_year and m <= months[-1]]}
    years["pre"] = [m for m in years["pre"] if m[5:] <= months[-1][5:]]          # same months as this year
    mean = lambda vals: statistics.mean(vals) if vals else None

    def finish(row):
        for k, ms in years.items():
            row[k] = mean([row["m"][m] for m in ms if row["m"][m] is not None])
        row["delta"] = row["post"] / row["pre"] - 1 if row["pre"] and row["post"] is not None else None
        return row

    def total(areas, m):
        vals = [areas[r]["m"].get(m) for r in ("Central", "North", "South")]
        vals = [v for v in vals if v is not None]
        return sum(vals) if vals else None

    for tables in data.values():
        for key in [k for k in tables if not k.startswith("site.")]:
            tables[key]["NWD"] = finish({"m": {m: total(tables[key], m) for m in months}})
        # per site: the OPEX summary's NWD column is the plain average of the three regions, so the same is done here
        for key in [k for k in tables if k.startswith("site.")]:
            tables[key]["NWD"] = finish({"m": {m: mean([v for r in ("Central", "North", "South")
                                                       if (v := tables[key][r]["m"].get(m)) is not None]) for m in months}})
            for k in ("pre", "post"):
                tables[key]["NWD"][k] = mean([tables[key][r][k] for r in ("Central", "North", "South") if tables[key][r][k] is not None])
            row = tables[key]["NWD"]
            row["delta"] = row["post"] / row["pre"] - 1 if row["pre"] and row["post"] is not None else None


def build(path):
    data, months = {}, set()
    with open_workbook(path) as wb:
        parse(rows_of(wb, "Auto Ltrs, Units only"), data, months)
        parse(rows_of(wb, "Auto PKR Ltrs, PKR Units"), data, months)
        summary = rows_of(wb, "NWD OPEX Summary")
    months = sorted(months)
    year = months[-1][:4]
    now = [m for m in months if m[:4] == year]

    # bring Pre / Post to the unit of the months: factor 1, 1,000 or 1,000,000 per table
    for seg, tables in data.items():
        for key, areas in tables.items():
            ratios = []
            for row in areas.values():
                vals = [row["m"][m] for m in now if row["m"].get(m) is not None]
                if row["post"] and vals:
                    ratios.append(statistics.mean(vals) / row["post"])
            mid = statistics.median(ratios) if ratios else 1
            factor = min((1, 1_000, 1_000_000), key=lambda f: abs(mid / f - 1))
            for row in areas.values():
                for k in ("pre", "post"):
                    row[k] = None if row[k] is None else row[k] * factor

    add_nationwide(data, months)

    header = next(r for r in summary if str(r[1] or "").startswith("Nationwide OPEX Metrics"))
    cols = [i for i in range(3, len(header)) if str(header[i] or "").strip() and "Var" not in str(header[i])][:12]
    opex, group, start = [], "Network", False
    for r in summary:
        if r is header:
            start = True
            continue
        label = str(r[1] or "").strip() if start else ""
        values = [num(r[i]) for i in cols] if label else []
        if label and not any(v is not None for v in values):
            group = label
        elif label:
            opex.append({"group": group, "metric": label, "basis": str(r[2] or "").strip(), "v": values})
    return {"months": months, "period": months[-1], "data": data,
            "opex": {"areas": [str(header[i]).strip() for i in cols], "rows": opex}}


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    out = build(sys.argv[1])
    OUT.write_text(json.dumps(out, separators=(",", ":")), encoding="utf-8")
    print(OUT, out["period"], {s: (len(t), sum(map(len, t.values()))) for s, t in out["data"].items()}, "opex rows", len(out["opex"]["rows"]))
