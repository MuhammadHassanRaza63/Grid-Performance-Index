import json
from pathlib import Path

from django.http import JsonResponse
from django.shortcuts import render
from django.views.decorators.clickjacking import xframe_options_sameorigin
from django.views.decorators.gzip import gzip_page

DATA_FILE = Path(__file__).resolve().parent / "data" / "report.json"
_cache = {"mtime": None, "data": None}


def _load():
    """Read report.json, reloading only when the file changes."""
    mtime = DATA_FILE.stat().st_mtime
    if _cache["mtime"] != mtime:
        with DATA_FILE.open(encoding="utf-8") as fh:
            _cache["data"] = json.load(fh)
        _cache["mtime"] = mtime
    return _cache["data"]


MAP_FILE = Path(__file__).resolve().parent / "data" / "complaints_map.json"
_map_cache = {"mtime": None, "data": None}


def _complaints_map():
    """District complaints map data (built by tools/build_complaints_map.py); empty if the file is missing."""
    try:
        mtime = MAP_FILE.stat().st_mtime
    except OSError:
        return {"month": "", "rows": [], "pts": []}
    if _map_cache["mtime"] != mtime:
        with MAP_FILE.open(encoding="utf-8") as fh:
            _map_cache["data"] = json.load(fh)
        _map_cache["mtime"] = mtime
    return _map_cache["data"]


GMAP_FILE = Path(__file__).resolve().parent / "data" / "grid_map.json"
_gmap_cache = {"mtime": None, "data": None}


def _grid_map():
    """Grid Score Map geometry (built by tools/build_grid_map.py); empty if the file is missing."""
    try:
        mtime = GMAP_FILE.stat().st_mtime
    except OSError:
        return {"grids": {}}
    if _gmap_cache["mtime"] != mtime:
        with GMAP_FILE.open(encoding="utf-8") as fh:
            _gmap_cache["data"] = json.load(fh)
        _gmap_cache["mtime"] = mtime
    return _gmap_cache["data"]


@gzip_page
def grid_map_json(request):
    return JsonResponse(_grid_map(), json_dumps_params={"separators": (",", ":")})


@xframe_options_sameorigin
def dashboard(request):
    """One-page dashboard: report + analysis combined."""
    return render(request, "grid_report/dashboard.html", {"report_data": _load(), "fe_data": _fe_trend(), "cmap_data": _complaints_map(), "y25_data": _y25()})


TRACKER_CACHE = Path(__file__).resolve().parent / "data" / "tracker_cache.json"


def _tracker_charts():
    """Degradation-loss and LS x backup data. Built from the 63 MB Tracker export when it is on this machine and saved
    to tracker_cache.json; a host without the export (Vercel) reads the saved file."""
    try:
        from grid_report.tracker import q3_oct_loss, ls_backup_availability
        out = {"loss": q3_oct_loss(), "lsbk": ls_backup_availability()}
        try:
            text = json.dumps(out, default=str)
            if not TRACKER_CACHE.exists() or TRACKER_CACHE.read_text(encoding="utf-8") != text:
                TRACKER_CACHE.write_text(text, encoding="utf-8")
        except OSError:
            pass
        return out["loss"], out["lsbk"]
    except Exception:
        try:
            out = json.loads(TRACKER_CACHE.read_text(encoding="utf-8"))
            return out.get("loss"), out.get("lsbk")
        except Exception:
            return None, None


@xframe_options_sameorigin
def report(request):
    loss, lsbk = _tracker_charts()
    return render(request, "grid_report/report.html", {"report_data": _load(), "fe_data": _fe_trend(), "cmap_data": _complaints_map(), "loss_data": loss, "chg_data": _kpi_change(), "y25_data": _y25(), "lsbk_data": lsbk})


MY_FILE = Path(__file__).resolve().parent / "data" / "multiyear.json"
_my_cache = {"mtime": None, "data": None}


def _load_multiyear():
    """3-year (25 months up to the report month) data for the Analysis > 3-Year tab, rebuilt by `manage.py import_workbook <json>`."""
    mtime = MY_FILE.stat().st_mtime
    if _my_cache["mtime"] != mtime:
        with MY_FILE.open(encoding="utf-8") as fh:
            _my_cache["data"] = json.load(fh)
        _my_cache["mtime"] = mtime
    return _my_cache["data"]


def _y25():
    """Jan-25 .. <report month>-25 monthly values of every card KPI (avl, ls, voice, data, rev, fuel, units) for Central,
    each sub-region and each grid, from multiyear.json (Grid Tracker). Drawn as the 2025 line on the card plots."""
    try:
        my = _load_multiyear()
        labs = my["labels"]
        n = _months_this_year(labs)
        ix = [labs.index(f"{m}-25") for m in MON[:n]]
        pick = lambda kpi: {k: [((kpi.get(k) or {}).get("series") or [None] * len(labs))[i] for i in ix]
                            for k in ("avl", "ls", "voice", "data", "rev", "fuel", "units")}
        return {"Central": pick(my["network"]), "regions": {r["name"]: pick(r["kpi"]) for r in my["regions"]},
                "grids": {g["name"]: pick(g["kpi"]) for g in my["grids"]}}
    except Exception:
        return None


MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


def _months_this_year(labs):
    """Number of months of the last year in the labels (Nov-26 -> 11)."""
    return MON.index(labs[-1].split("-")[0]) + 1


def _fe_trend():
    """Monthly Fuel & Electricity (units) per site: Jan-26 .. report month, per sub-region and grid (from multiyear.json)."""
    my = _load_multiyear()
    n = _months_this_year(my["labels"])
    pick = lambda k: {"fuel": (k["kpi"]["fuel"]["series"] or [])[-n:], "units": (k["kpi"]["units"]["series"] or [])[-n:]}
    out = {"labels": my["labels"][-n:], "Central": pick({"kpi": my["network"]})}
    out["regions"] = {r["name"]: pick(r) for r in my["regions"]}
    out["grids"] = {g["name"]: pick(g) for g in my["grids"]}
    return out


def _kpi_change():
    """Report > Performance change cards, from multiyear.json (Grid Tracker): per KPI the Jan..<report month> average of both
    years, and the report month and the month before it in both years. Central and each sub-region. Fuel of the report month and
    its average come from the Grid Performance sheet (report.json), the same values as the Fuel card on that page."""
    try:
        my = _load_multiyear()
        labs = my["labels"]
        n = _months_this_year(labs)
        if n < 2:
            return None
        now, prev = MON[n - 1], MON[n - 2]
        at = {k: labs.index(lab) for k, lab in (("p25", f"{prev}-25"), ("n25", f"{now}-25"), ("p26", f"{prev}-26"), ("n26", f"{now}-26"))}
        ytd = f"jan_{now.lower()}"

        rep = {r["name"]: r for r in _load()["regions"]}

        def pick(name, kpi):
            out = {k: {"y25": kpi[k].get(ytd + "25"), "y26": kpi[k].get(ytd + "26"), **{a: kpi[k]["series"][i] for a, i in at.items()}}
                    for k in ("rev", "data", "voice", "avl", "ls", "units", "fuel")}
            row = rep.get(name) or {}
            for a, f in (("n26", "fuel"), ("y26", "fuel_ytd")):
                if row.get(f) is not None:
                    out["fuel"][a] = row[f]
            return out
        return {"now": now, "prev": prev, "Central": pick("Central", my["network"]), "regions": {r["name"]: pick(r["name"], r["kpi"]) for r in my["regions"]}}
    except Exception:
        return None


@xframe_options_sameorigin
def production_dashboard(request):
    """Executive production telemetry dashboard bound to live report.json."""
    return render(
        request,
        "grid_report/production_dashboard.html",
        {"report_data": _load()},
    )


def report_json(request):
    return JsonResponse(_load())




def multiyear_json(request):
    return JsonResponse(_load_multiyear())


TRREV_FILE = Path(__file__).resolve().parent / "data" / "trrev.json"   # built by grid_report/tools/build_trrev.py
_trrev_cache = {"mtime": None, "data": None}


def _load_trrev():
    if not TRREV_FILE.exists():
        return None
    mtime = TRREV_FILE.stat().st_mtime
    if _trrev_cache["mtime"] != mtime:
        _trrev_cache["data"] = json.loads(TRREV_FILE.read_text(encoding="utf-8"))
        _trrev_cache["mtime"] = mtime
    return _trrev_cache["data"]


@xframe_options_sameorigin
def analysis(request):
    """Cross-metric analysis dashboard (correlations, pair analysis, site classes, 3D)."""
    return render(request, "grid_report/analysis.html", {"report_data": _load(), "multi_year": _load_multiyear(), "trrev": _load_trrev(), "fe_data": _fe_trend(), "y25_data": _y25()})