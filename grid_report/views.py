import json
from pathlib import Path

from django.http import HttpResponse, JsonResponse
from django.views.decorators.gzip import gzip_page
from django.shortcuts import render
from django.views.decorators.clickjacking import xframe_options_sameorigin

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


@xframe_options_sameorigin
def dashboard(request):
    """One-page dashboard: report + analysis combined."""
    return render(request, "grid_report/dashboard.html", {"report_data": _load(), "fe_data": _fe_trend(), "cmap_data": _complaints_map()})


@xframe_options_sameorigin
def report(request):
    return render(request, "grid_report/report.html", {"report_data": _load(), "fe_data": _fe_trend(), "cmap_data": _complaints_map()})


MY_FILE = Path(__file__).resolve().parent / "data" / "multiyear.json"
_my_cache = {"mtime": None, "data": None}


def _load_multiyear():
    """3-year (Oct-24 .. Oct-26) data for the Analysis > 3-Year tab, rebuilt by `manage.py import_workbook <json>`."""
    mtime = MY_FILE.stat().st_mtime
    if _my_cache["mtime"] != mtime:
        with MY_FILE.open(encoding="utf-8") as fh:
            _my_cache["data"] = json.load(fh)
        _my_cache["mtime"] = mtime
    return _my_cache["data"]


def _fe_trend():
    """Monthly Fuel & Electricity (units) per site: Jan-26..Oct-26, per sub-region and grid (from multiyear.json)."""
    my = _load_multiyear()
    n = 10
    pick = lambda k: {"fuel": (k["kpi"]["fuel"]["series"] or [])[-n:], "units": (k["kpi"]["units"]["series"] or [])[-n:]}
    out = {"labels": my["labels"][-n:], "Central": pick({"kpi": my["network"]})}
    out["regions"] = {r["name"]: pick(r) for r in my["regions"]}
    out["grids"] = {g["name"]: pick(g) for g in my["grids"]}
    return out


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


HIER_FILE = Path(__file__).resolve().parent / "data" / "hier_sites.json"   # built by grid_report/tools/build_hier.py
_hier_cache = {"mtime": None, "data": None}


@gzip_page
def hier_sites_json(request):
    """Tracker rows (one per site) for the Hierarchy 2024-26 tab; loaded only when that tab is opened."""
    if not HIER_FILE.exists():
        return JsonResponse({"error": "run: python -m grid_report.tools.build_hier"}, status=404)
    mtime = HIER_FILE.stat().st_mtime
    if _hier_cache["mtime"] != mtime:
        _hier_cache["data"] = HIER_FILE.read_bytes()
        _hier_cache["mtime"] = mtime
    return HttpResponse(_hier_cache["data"], content_type="application/json")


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
    return render(request, "grid_report/analysis.html", {"report_data": _load(), "multi_year": _load_multiyear(), "trrev": _load_trrev()})