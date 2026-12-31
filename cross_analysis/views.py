import json
from pathlib import Path

from django.conf import settings
from django.http import Http404, JsonResponse
from django.shortcuts import redirect, render
from django.urls import reverse
from django.views.decorators.clickjacking import xframe_options_sameorigin

DATA_FILE = Path(getattr(settings, "CROSS_DATA_FILE", Path(__file__).resolve().parent / "data" / "cross.json"))
_cache = {"mtime": None, "payload": None}


def _load():
    if not DATA_FILE.exists():
        raise Http404("cross.json not found - run: python manage.py build_cross_data")
    mtime = DATA_FILE.stat().st_mtime
    if _cache["mtime"] != mtime:
        _cache["payload"] = json.loads(DATA_FILE.read_text(encoding="utf-8"))
        _cache["mtime"] = mtime
    return _cache["payload"]


@xframe_options_sameorigin   # fullscreen mode opens pages inside the fullscreen page
def index(request):
    try:
        data = json.dumps(_load(), ensure_ascii=False).replace("</", "<\\/")
    except Http404:
        return render(request, "site/empty.html", status=503)
    return render(request, "cross_analysis/index.html", {"cross_json": data, "grid_kpis": _grid_kpis(), "chain_data": _chain_data(),
                                                         "data_key": _data_key()})


def _data_key():
    """Changes with every rebuild of data/js/, so a browser never keeps the files of the build before."""
    return "-".join(f"{f.stat().st_size:x}{int(f.stat().st_mtime) & 0xFFFFFF:x}" for f in (DATA_JS_DIR / f"{n}.js" for n in sorted(DATA_JS)))


def _months_shown():
    """Months of this year in the Grid workbook on show."""
    from monthly_update import sources
    return sources.month_no("grid")


def _chain_data():
    """Cell availability & load shedding monthly series (Oct-24 .. Oct-26) for Central, sub-regions and grids,
    from the Grid Excellence multi-year file. Used by the KPI Impact Chain tab; None if unavailable."""
    try:
        from grid_report.views import _load_multiyear
        my = _load_multiyear()
        labels = my.get("labels") or []
        n = min(len(labels), labels.index("Jan-26") + _months_shown())
        pick = lambda o: {k: (((o.get("kpi") or {}).get(k) or {}).get("series") or [])[:n] for k in ("avl", "ls")}
        return {
            "labels": labels[:n],
            "central": pick(my.get("network") and {"kpi": my["network"]} or {}),
            "regions": [{"name": r.get("name"), "sites": r.get("sites"), **pick(r)} for r in my.get("regions", [])],
            "grids": [{"name": g.get("name"), "region": g.get("region"), "sites": g.get("sites"), **pick(g)} for g in my.get("grids", [])],
        }
    except Exception:
        return None


def _grid_kpis():
    """Central headline KPIs from the Grid Excellence report (same numbers as its KPI cards); None if unavailable."""
    try:
        from grid_report.views import _load as _gr_load, _fe_trend, _y25 as _gr_y25
        rep = _gr_load()
        cen = next(r for r in rep["regions"] if r.get("name") == "Central")
        try:
            fe = _fe_trend().get("Central") or {}
        except Exception:
            fe = {}
        n, delta = _months_shown(), (rep.get("kpi_delta") or {}).get("Central") or {}
        y25 = (_gr_y25() or {}).get("Central") or {}
        if n < len(rep.get("months") or []):
            # a test on an older month: the monthly values up to it; the workbook's own month / YTD figures do not apply
            keys = ("avl", "ls", "voice", "data", "rev")
            fe = {k: v[:n] if isinstance(v, list) else v for k, v in fe.items()}
            cen = {**{k: v for k, v in cen.items() if not k.endswith("_ytd") and k not in (*keys, "fuel", "units")},
                   **{f"t_{k}": (cen.get(f"t_{k}") or [])[:n] for k in keys}}
            ser = {**{k: cen[f"t_{k}"] for k in keys}, "fuel": fe.get("fuel") or [], "units": fe.get("units") or []}
            last = {k: max((i for i, x in enumerate(v) if x is not None), default=None) for k, v in ser.items()}
            delta = {k: {"py": (y25.get(k) or [None] * 12)[i], "now": ser[k][i]} for k, i in last.items() if i is not None}
            rep = {**rep, "months": rep["months"][:n], "grids": []}      # grid scores exist only for the workbook's own month
        return {
            "cen": cen,
            "delta": delta,
            "scores": [g.get("score") for g in rep.get("grids", []) if g.get("score") is not None],
            "months": rep.get("months") or [],
            "rev_months": (rep.get("meta") or {}).get("rev_months"),
            "targets": (rep.get("meta") or {}).get("targets") or {},
            "score_target": ((rep.get("meta") or {}).get("score") or {}).get("target") or 90,
            "fe": fe,
            "y25": y25,
        }
    except Exception:
        return None


def data(request):
    return JsonResponse(_load())


from django.http import JsonResponse
from django.views.decorators.http import require_GET

@require_GET
def integrated_data(request):
    """
    Integrated dashboard data API.
    """

    data = {
        "summary": {
            "availability": 98.37,
            "load_shedding": 3.71
        },

        "availability_monthly": [
            {
                "month": "Jan",
                "availability": 98.5,
                "load_shedding": 3.4
            },
            {
                "month": "Feb",
                "availability": 98.2,
                "load_shedding": 3.8
            }
        ],

        "three_basics": [
            {
                "team": "Central-1",
                "down_cells": 20,
                "zero_traffic": 15,
                "complaints": 48
            }
        ],

        "down_cells": [
            {"grid": "Grid A", "count": 12}
        ],

        "zero_traffic": [
            {"grid": "Grid A", "count": 8}
        ],

        "complaints": [
            {"grid": "Grid A", "count": 25}
        ],

        "fiber_cuts": [
            {"grid": "Grid A", "count": 14}
        ],

        "grid_performance": [
            {"grid": "Grid A", "availability": 98.2}
        ],

        "repeat_issues": [
            {
                "grid": "Grid A",
                "repeat_complaints": 10,
                "repeat_fiber_cuts": 5
            }
        ]
    }

    return JsonResponse(data)




# Traffic & Revenue dashboard (PPT slides 1-2, source: Grid Excellence Tracker)
from pathlib import Path as _Path
from django.conf import settings as _settings
from django.http import JsonResponse as _JsonResponse
from django.shortcuts import render as _render
from django.views.decorators.http import require_GET as _require_GET

_TRAFFIC_DATA_FILE = _Path(getattr(
    _settings, "TRAFFIC_REVENUE_DATA_FILE",
    _Path(__file__).resolve().parent / "data" / "traffic_revenue.json"
))
_TRAFFIC_SOURCE_FILE = _Path(getattr(
    _settings, "TRAFFIC_REVENUE_XLSB_FILE",
    _Path(__file__).resolve().parent / "data" / "Network KPI Reports - Grid Excellence v1.1.xlsb"
))
_traffic_cache = {"mtime": None, "payload": None}


def _load_traffic_revenue():
    """Load generated JSON; rebuild it when missing or older than the source workbook."""
    if not _TRAFFIC_SOURCE_FILE.exists() and not _TRAFFIC_DATA_FILE.exists():
        raise Http404("Traffic & Revenue source workbook/data not found.")
    source_mtime = _TRAFFIC_SOURCE_FILE.stat().st_mtime if _TRAFFIC_SOURCE_FILE.exists() else 0
    data_mtime = _TRAFFIC_DATA_FILE.stat().st_mtime if _TRAFFIC_DATA_FILE.exists() else 0
    if not _TRAFFIC_DATA_FILE.exists() or source_mtime > data_mtime:
        if not _TRAFFIC_SOURCE_FILE.exists():
            raise Http404("Traffic & Revenue JSON is missing and the source workbook is unavailable.")
        from cross_analysis.traffic_revenue import build_traffic_revenue, save_traffic_revenue
        payload = build_traffic_revenue(_TRAFFIC_SOURCE_FILE)
        save_traffic_revenue(payload, _TRAFFIC_DATA_FILE)
        data_mtime = _TRAFFIC_DATA_FILE.stat().st_mtime
        _traffic_cache["payload"] = payload
        _traffic_cache["mtime"] = data_mtime
    if _traffic_cache["mtime"] != data_mtime:
        import json as _json
        _traffic_cache["payload"] = _json.loads(_TRAFFIC_DATA_FILE.read_text(encoding="utf-8"))
        _traffic_cache["mtime"] = data_mtime
    return _traffic_cache["payload"]


@xframe_options_sameorigin
def traffic_revenue(request):
    # Traffic & Revenue page removed; old links open Cross Analysis
    return redirect(reverse("cross_analysis:index"))


@_require_GET
def traffic_revenue_data(request):
    try:
        return _JsonResponse(_load_traffic_revenue())
    except Http404:
        raise
    except Exception as exc:
        return _JsonResponse({"error": "Unable to load Traffic & Revenue source data.", "detail": str(exc)}, status=503)


# CEO Executive Performance Overview (source: data/tracker.json, built from tracker.csv)
import re as _re
from cross_analysis.ceo_overview import DEFAULT_MONTH as _CEO_MONTH, build_ceo_overview as _build_ceo, load_tracker_json as _load_tracker

_TRACKER_JSON_FILE = _Path(getattr(
    _settings, "TRACKER_JSON_FILE",
    _Path(__file__).resolve().parent / "data" / "tracker.json"
))
_ceo_cache = {}   # (month, mtime) -> payload   (only the small aggregate is kept in memory, not the 40 MB rows)


@_require_GET
def ceo_overview_data(request):
    if not _TRACKER_JSON_FILE.exists():
        raise Http404("tracker.json not found - run: python manage.py build_tracker_json <path/to/tracker.csv>")
    month = request.GET.get("month", _CEO_MONTH)
    if not _re.fullmatch(r"[A-Za-z]{3}-\d{2}", month):
        return _JsonResponse({"error": "month must look like Oct-26"}, status=400)
    mtime = _TRACKER_JSON_FILE.stat().st_mtime
    key = (month, mtime)
    if key not in _ceo_cache:
        try:
            payload = _build_ceo(_load_tracker(_TRACKER_JSON_FILE), month)
        except ValueError as exc:
            return _JsonResponse({"error": str(exc)}, status=400)
        _ceo_cache.clear() if len(_ceo_cache) > 12 else None
        _ceo_cache[key] = payload
    return _JsonResponse(_ceo_cache[key])

# ---------- CTR Savings tab: cost to revenue saving activities (built by cross_analysis/tools/build_ctr.py) ----------
from django.http import HttpResponse as _HttpResponse
from django.views.decorators.gzip import gzip_page as _gzip_page

CTR_FILE = Path(__file__).resolve().parent / "data" / "ctr.json"


@_gzip_page
def ctr_data(request):
    if not CTR_FILE.exists():
        return JsonResponse({"error": "ctr.json is missing. Run python cross_analysis/tools/build_ctr.py"}, status=503)
    resp = _HttpResponse(CTR_FILE.read_bytes(), content_type="application/json")
    resp["Cache-Control"] = "private, max-age=600"
    return resp


# ---------- NWD Fuel & CP tab (built by cross_analysis/tools/build_fuel_cp.py) ----------
FUEL_CP_FILE = Path(__file__).resolve().parent / "data" / "fuel_cp.json"


@_gzip_page
def fuel_cp_data(request):
    if not FUEL_CP_FILE.exists():
        return JsonResponse({"error": "fuel_cp.json is missing. Run python -m cross_analysis.tools.build_fuel_cp <workbook.xlsb>"}, status=503)
    resp = _HttpResponse(FUEL_CP_FILE.read_bytes(), content_type="application/json")
    resp["Cache-Control"] = "private, no-cache"
    return resp


# ---------- Critical Alarms tab: weekly Huawei alarms, packet loss and TNL drops (built by cross_analysis/tools/build_alarms.py) ----------
ALARMS_FILE = Path(__file__).resolve().parent / "data" / "alarms.json"


@_gzip_page
def alarms_data(request):
    if not ALARMS_FILE.exists():
        return JsonResponse({"error": "alarms.json is missing. Run python -m cross_analysis.tools.build_alarms"}, status=503)
    resp = _HttpResponse(ALARMS_FILE.read_bytes(), content_type="application/json")
    resp["Cache-Control"] = "private, no-cache"      # a new week shows at once
    return resp


# ---------- site-level data of the LTE and 3D map tabs: kept out of /static/, which anyone can open without signing in ----------
DATA_JS_DIR = Path(__file__).resolve().parent / "data" / "js"
DATA_JS = {"geo3d_data", "lte_data", "lte_q3", "peer360", "peer_lte"}


@_gzip_page
def data_js(request, name):
    if name not in DATA_JS:
        raise Http404
    resp = _HttpResponse((DATA_JS_DIR / f"{name}.js").read_bytes(), content_type="text/javascript; charset=utf-8")
    resp["Cache-Control"] = "private, max-age=3600"
    return resp
