import copy
import json
from django.http import Http404
from django.shortcuts import redirect, render
from django.views.decorators.clickjacking import xframe_options_sameorigin
from . import teamfilter, central_snapshot, integrated_snapshot, landing, quality
from .models import Snapshot
from .snapshot import KEY


def _ofc_rows():
    """2026 OFC-cut rows (month, duration in minutes) straight from the loaded OFC log."""
    from .models import OfcBreak
    for r in OfcBreak.objects.filter(year=2026).values('date', 'report_month', 'ofc_flag', 'duration_min').iterator():
        if r['date'] is not None and str(r['ofc_flag']).strip().upper() == 'OFC':
            yield r['report_month'] or r['date'].month, r['duration_min']   # register 'Month' column (report month)


def _add_outage_minutes(payload):
    """Adds monthly outage minutes (sum of OFC-cut durations) to the cuts scatter of Complaints & Fiber.
    Done when the page is served, so an older saved snapshot works without reloading the data."""
    try:
        comp = payload.get('complaints') if isinstance(payload, dict) else None
        sc = comp.get('scatter') if isinstance(comp, dict) else None
        if not sc or not sc.get('points') or 'slope_min' in sc:
            return payload
        mins, timed = {}, {}
        for m, d in _ofc_rows():
            if d is not None:
                mins[m] = mins.get(m, 0) + d
                timed[m] = timed.get(m, 0) + 1
        labels = comp['labels']
        for p in sc['points']:
            m = labels.index(p['m']) + 1
            p['minutes'] = int(round(mins.get(m, 0)))
            p['timed'] = timed.get(m, 0)
        xs, ys = [p['cuts'] for p in sc['points']], [p['minutes'] for p in sc['points']]
        if len(set(xs)) > 1:
            import numpy as np
            sc['slope_min'], sc['intercept_min'] = (float(t) for t in np.polyfit(xs, ys, 1))
        else:
            sc['slope_min'], sc['intercept_min'] = 0.0, float(ys[0]) if ys else 0.0
    except Exception:
        pass   # leave the payload as it was; the chart then shows its refresh message
    return payload


def _monthly_outage_sums():
    """{2025: {month: minutes}, 2026: {...}} = sum of the 'Duration' of every OFC cut, per month (same rule as the scatter above)."""
    from .models import OfcBreak
    out = {2025: {}, 2026: {}}
    for r in OfcBreak.objects.filter(year__in=(2025, 2026)).values('year', 'date', 'report_month', 'ofc_flag', 'duration_min').iterator():
        if r['date'] is None or r['duration_min'] is None or str(r['ofc_flag']).strip().upper() != 'OFC':
            continue
        d, m = out[r['year']], r['report_month'] or r['date'].month   # register 'Month' column (report month)
        d[m] = d.get(m, 0) + r['duration_min']
        if r['year'] == 2026:
            out['last26'] = max(out.get('last26', 0), m)
            dm = out.setdefault('date26', {})
            dm[r['date'].month] = dm.get(r['date'].month, 0) + r['duration_min']
    # the last 2026 month of the log (Nov) counts the cuts dated in it, like the OFC cuts card: Nov-26 = 149,227 min (cut off, not rounded)
    if out.get('last26'):
        out[2026][out['last26']] = float(int(out.get('date26', {}).get(out['last26'], 0)))
    return out


def _apply_monthly_outage(payload, sums):
    """drivers.net.outage25 / outage26: outage minutes per month, 2025 vs 2026 (2026 up to the last month of the OFC log)."""
    net = payload['drivers']['net']
    if 'outage26' in net:
        return payload
    n26 = max(len(net['avail26']), len(((payload.get('complaints') or {}).get('ofc') or {}).get('cuts') or []))   # OFC log runs to Nov
    net['outage25'] = [int(round(sums[2025].get(m, 0))) for m in range(1, 13)]
    net['outage26'] = [int(round(sums[2026].get(m, 0))) for m in range(1, n26 + 1)]
    return payload


def _add_monthly_outage(payload):
    """Adds monthly outage minutes to the Availability / Load Shedding / Fiber dashboard (done when the page is served,
    so an older saved snapshot works without reloading the data)."""
    try:
        if isinstance(payload, dict) and isinstance(payload.get('drivers'), dict) and 'net' in payload['drivers']:
            _apply_monthly_outage(payload, _monthly_outage_sums())
    except Exception:
        pass   # the chart then shows its refresh message
    return payload


def _json(key):
    snap = Snapshot.objects.filter(key=key).first()
    # '</' is escaped so the JSON can never close the <script> tag it is placed in
    return None if snap is None else json.dumps(_add_monthly_outage(_add_outage_minutes(snap.payload)), ensure_ascii=False).replace('</', '<\\/')


def _sets():
    """Complaints & Fiber computed on CRR / CRS / L-3 TAT tickets: {"crr": {...}, "crs": {...}, "tat": {...}}"""
    parts = [f'"{k}":{j}' for k in ('crr', 'crs', 'tat') for j in [_json(f'{KEY}_{k}')] if j]
    return '{' + ','.join(parts) + '}' if parts else 'null'


@xframe_options_sameorigin   # fullscreen mode opens pages inside the fullscreen page (see _fs.html)
def home(request):
    """The one landing page: RCTO Central and the sibling modules shown as cards."""
    from monthly_update.views import can_upload
    return render(request, 'site/portal.html', {**landing.portal(), 'can_upload': can_upload(request)})


# The dashboards of the RCTO Central module. Each one has its own page (/dashboards/<key>/): opening one shows only that one.
# key, tab label, full title, one-line description, group
ITEMS = [
    {'key': 'complaints', 'tab': 'Complaints', 'title': 'Complaints & Fiber Cuts', 'group': 'Complaints & Fiber',
     'p': 'Complaints against fiber cuts, month by month and sub-region by sub-region.'},
    {'key': 'fops', 'tab': 'Customer Experience', 'title': 'Customer Experience', 'group': 'Complaints & Fiber',
     'p': 'Share, trend, complaint type, cities and time of day for each FOPs team.'},
    {'key': 'drivers', 'tab': 'Network Impact', 'title': 'Network Impact', 'group': 'Complaints & Fiber',
     'p': 'What moves complaints: availability, load shedding and fiber cuts, team by team.'},
    {'key': 'scorecard', 'tab': 'Scorecard', 'title': 'Executive Scorecard', 'group': 'Complaints & Fiber',
     'p': 'Latest month at a glance: FOPs scorecard, city movers, critical sites, fiber restoration.'},
]
KEYS = {i['key'] for i in ITEMS}


def dashboards(request):
    """/dashboards/ no longer shows a chooser page: it opens the first dashboard directly (like the Grid module).
    The other dashboards are one click away in the top tab bar."""
    return redirect('dashboard_page', key=ITEMS[0]['key'])


@xframe_options_sameorigin
def dashboard_page(request, key):
    """One dashboard on its own page (complaints, fops, drivers, scorecard, crr, crs, tat)."""
    if key == 'fiber':   # the old Fiber Cuts page is part of Complaints & Fiber again
        return redirect('dashboard_page', key='complaints')
    if key not in KEYS:
        raise Http404('Unknown dashboard')
    data = _json(KEY)
    teams = teamfilter.selected(request, key)
    if data is None:
        return render(request, 'site/empty.html', {'cmd': 'python manage.py load_integrated'}, status=503)
    if teams:
        data = json.dumps(_add_monthly_outage(_add_outage_minutes(copy.deepcopy(teamfilter.payload(teams)))),
                          ensure_ascii=False).replace('</', '<\\/')
    return render(request, 'site/dashboards.html', {
        'data_json': data, 'quality_json': _json(quality.KEY) or 'null', 'sets_json': _sets(), 'bigmap_json': _bigmap_json(),
        'view_key': key, 'rt_options': teamfilter.options(), 'rt_selected': list(teams), 'page_key': key, 'items': ITEMS, 'bar': 'dash'})


@xframe_options_sameorigin
def integrated(request):
    """Integrated BI: complaints x routing teams x availability x load shedding x OFC."""
    d = _json(integrated_snapshot.KEY)
    if d is None:
        return render(request, 'site/empty.html', {'cmd': 'python manage.py load_integrated'}, status=503)
    return render(request, 'site/integrated.html', {'data_json': d, 'page_key': 'integrated', 'bar': 'dash'})


def _bigmap_json():
    """Big Region of each sub-region, read from the complaint rows (CPM tab): {"Central A": [1, 4, 5, 6], "Central B": [2, 3]}.
    Sub-region 'Central I'..'Central VI' = number 1..6 (the same numbering as the Complaints & Fiber sub-region data)."""
    from collections import Counter
    from .models import CentralCase
    roman = {'I': 1, 'II': 2, 'III': 3, 'IV': 4, 'V': 5, 'VI': 6}
    votes = Counter(CentralCase.objects.filter(dataset='CPM').exclude(big_region='').exclude(sub_region='')
                    .values_list('sub_region', 'big_region'))
    best = {}
    for (sub, big), n in votes.items():   # a sub-region belongs to the Big Region most of its rows carry
        if n > best.get(sub, ('', 0))[1]:
            best[sub] = (big, n)
    out = {}
    for sub, (big, _) in best.items():
        k = roman.get(sub.replace('Central', '').strip())
        if k:
            out.setdefault(big.title(), []).append(k)
    return json.dumps({b: sorted(v) for b, v in sorted(out.items())}) if out else 'null'


def hub_gone(request, key=None):
    """The complaint hub (CPM / CRR / CRS / L-3 TAT / Compare) was removed: old links open Complaints & Fiber."""
    return redirect('dashboard_page', key='complaints')
