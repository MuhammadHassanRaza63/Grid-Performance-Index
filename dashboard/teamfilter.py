"""Routing-team multi-select: the CPM complaint plots are recomputed on the chosen teams when the page is served.
Nothing selected = the saved snapshot with every row ('-' included). '-' is never offered as a choice."""
import math
from urllib.parse import unquote

from django.conf import settings

from . import metrics, snapshot
from .models import Complaint, Snapshot

_CACHE = {}


def _clean(v):   # very small teams give NaN ratios: send them as 'no value'
    if isinstance(v, dict):
        return {k: _clean(x) for k, x in v.items()}
    if isinstance(v, (list, tuple)):
        return [_clean(x) for x in v]
    return None if isinstance(v, float) and not math.isfinite(v) else v


def options():
    names = Complaint.objects.values_list('routing_team', flat=True).distinct()
    return sorted(n for n in names if n and n != '-')


def selected(request, page=''):
    raw = unquote(request.COOKIES.get('rt', ''))
    picked = raw.split('|')
    return tuple(t for t in options() if t in picked)


def payload(teams):
    base = Snapshot.objects.get(key=snapshot.KEY)
    key = (base.computed_at, teams)
    if key not in _CACHE:
        frame = snapshot._complaints()   # same row order as Complaint.objects.values
        names = [r['routing_team'] for r in Complaint.objects.values('routing_team')]
        frame = frame[[n in teams for n in names]].reset_index(drop=True)
        p = dict(base.payload)
        p.update(metrics.compute(frame, snapshot._sites(), snapshot._ofc(2026), snapshot._ofc(2025),
                                 settings.CUTS_TARGET, settings.CUTS_TARGET_SOURCE))
        # resolution / closure / satisfaction / tat_closed stay as saved (all teams); the page says so
        _CACHE.clear()
        _CACHE[key] = _clean(p)
    return _CACHE[key]
