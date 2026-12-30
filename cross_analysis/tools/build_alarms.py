"""Builds data/alarms.json for the Critical Alarms tab of Cross Analysis from the two weekly Huawei files:
  alarms  Central A Huawei Critical Alarms_Week_NN_YYYY.xlsx   (one row per open alarm)
  land    Huawei Land Transmission Issues_Week_NN_YYYY.xlsx    (sheets PL = packet loss, TNL = TNL drops)

The week comes from the file name, else from the last alarm date. The files have no coordinates: grid, city, latitude and longitude
come from tracker.json (by site id), the grid of the transmission file goes first where it names one.
The totals of the weeks before are kept in alarms.json itself; every build adds or replaces its own week.

Run from the project root:  venv/Scripts/python.exe -m cross_analysis.tools.build_alarms
"""
import json
import re
from pathlib import Path

import pandas as pd

from monthly_update import sources

DATA = Path(__file__).resolve().parents[1] / "data"
OUT = DATA / "alarms.json"
SUBS = ("Central-1", "Central-4", "Central-6")
# Weeks before the first file: the bars of "Week by Sub Region and Week Wise" on Sheet2 of the Week 51 file. The bars carry no
# labels; they were measured, and each week adds up to the total printed in the pie beside them (93, 331, 277, 138, 167, 122, 144).
SEED = {39: (47, 11, 35), 42: (106, 58, 167), 43: (163, 29, 85), 44: (68, 12, 58), 45: (72, 37, 58), 47: (35, 21, 66), 48: (63, 24, 57)}
GRIDS = {"44661": "C1004"}      # new site, not in the tracker yet; its grid is read from the same Sheet2 dashboard
COLS = ["New/Repeat", "Severity", "Name", "Category", "NE Type", "Alarm Source", "Location Information", "eodeB ID", "Sub Region", "Occurred On (NT)"]


def week_of(path, last=None):
    m = re.search(r"week[ _-]*(\d{1,2})(?:[ _-]+(20\d\d))?", Path(path).name, re.I)
    if m:
        return int(m.group(2) or sources.YEAR), int(m.group(1))
    return tuple(last.isocalendar()[:2]) if last is not None else None


def sid(v):
    s = re.sub(r"\.0$", "", str(v).strip())
    return s.lstrip("0") or s


def places():
    keep = ("Grid", "City", "Latitude", "Longitude")
    return {sid(r["Site"]): {k: r.get(k) for k in keep} for r in json.loads((DATA / "tracker.json").read_text(encoding="utf-8"))}


def table(path, sheet, cols):
    d = pd.read_excel(path, sheet_name=sheet, engine="openpyxl")
    d.columns = [str(c).strip() for c in d.columns]
    gone = [c for c in cols if c not in d.columns]
    if gone:
        raise SystemExit(f"{Path(path).name}, sheet {sheet}: no column {', '.join(gone)}")
    return d.dropna(how="all")


def alarm_sheet(path):
    """The sheet with the alarm rows (its name does not matter)."""
    x = pd.ExcelFile(path, engine="openpyxl")
    for s in x.sheet_names:
        if {"Alarm ID", "Category"} <= {str(c).strip() for c in pd.read_excel(x, sheet_name=s, nrows=0).columns}:
            return s
    raise SystemExit(f"{Path(path).name}: no sheet with the columns Alarm ID and Category")


def main():
    af, lf = sources.path("alarms"), sources.path("land")
    d = table(af, alarm_sheet(af), COLS)
    P = places()

    def where(s, grid=None):
        p = P.get(s) or {}
        ok = isinstance(p.get("Latitude"), (int, float)) and isinstance(p.get("Longitude"), (int, float))
        return {"grid": grid or p.get("Grid") or GRIDS.get(s) or "Not known", "city": str(p.get("City") or "Not known").strip(),
                "lat": round(p["Latitude"], 5) if ok else None, "lon": round(p["Longitude"], 5) if ok else None}

    land, own = {}, {}
    for key, sheet, val in (("pl", "PL", "Count>0.5"), ("tnl", "TNL", "Sum>100")):
        t = table(lf, sheet, ["Grid ID", "Site ID", "Repeat/New", val])
        name = next(c for c in t.columns if "nodeb name" in c.lower())
        rows = []
        for _, r in t.iterrows():
            s, g = sid(r["Site ID"]), str(r["Grid ID"]).strip()
            own[s] = g
            rows.append({"site": s, "name": str(r[name]).strip(), "status": str(r["Repeat/New"]).strip().title(), "v": round(float(r[val]), 2),
                         "sub": f"Central-{g[1]}", **where(s, g)})
        land[key] = sorted(rows, key=lambda r: -r["v"])

    when = pd.to_datetime(d["Occurred On (NT)"])
    rows = []
    for (_, r), t in zip(d.iterrows(), when):
        s = sid(r["eodeB ID"])
        txt = lambda c: str(r[c]).strip()  # noqa: B023, E731
        nb = re.search(r"(?:NodeB|Site) Name=([^,]+)", txt("Location Information"))      # 3G alarms come from the RNC: the site is named in the location
        rows.append({"site": s, "name": nb.group(1).strip() if nb and re.search("RNC|BSC", txt("Alarm Source")) else txt("Alarm Source"), "sub": txt("Sub Region"), "cat": txt("Category"), "alarm": txt("Name"), "sev": txt("Severity"),
                     "status": txt("New/Repeat").title(), "at": t.strftime("%Y-%m-%d %H:%M"), "ne": txt("NE Type"), **where(s, own.get(s))})
    rows.sort(key=lambda r: r["at"], reverse=True)

    y, w = week_of(af, when.max())
    ly, lw = week_of(lf) or (y, w)
    old = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else {}
    hist = {(h["year"], h["week"]): h for h in old.get("weeks", [])} or {
        (2026, k): {"year": 2026, "week": k, "subs": dict(zip(SUBS, v))} for k, v in SEED.items()}
    n = d["Sub Region"].astype(str).str.strip().value_counts()
    hist[(y, w)] = {"year": y, "week": w, "subs": {k: int(v) for k, v in sorted(n.items())}}
    out = {"year": y, "week": w, "land_year": ly, "land_week": lw, "from": f"{when.min():%Y-%m-%d}", "to": f"{when.max():%Y-%m-%d}",
           "files": [Path(af).name, Path(lf).name], "alarms": rows, **land, "weeks": [hist[k] for k in sorted(hist)]}
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"alarms.json: week {w} of {y}, {len(rows)} alarms, {len(land['pl'])} packet loss and {len(land['tnl'])} TNL sites; "
          f"without coordinates: {sorted({r['site'] for r in rows + land['pl'] + land['tnl'] if r['lat'] is None})}")


if __name__ == "__main__":
    main()
