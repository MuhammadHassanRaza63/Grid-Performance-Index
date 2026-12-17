"""Build the metric inputs from the database and store the result as a Snapshot."""
import pandas as pd
from django.conf import settings
from . import metrics
from .models import Complaint, OfcBreak, SiteAvailability, Snapshot

ROMAN = {'I': 1, 'II': 2, 'III': 3, 'IV': 4, 'V': 5, 'VI': 6}
CATS = {'Coverage Related': 'Coverage', 'Internet / Data Speed Related': 'Data speed',
        'Call Connectivity/Quality Related': 'Call quality'}
KEY = 'dashboard'


def _complaints():
    c = pd.DataFrame.from_records(Complaint.objects.values(
        'month', 'accept_time', 'city', 'sub_region', 'site_id', 'site_classification', 'main_tagging', 'routing_team'))
    out = pd.DataFrame({
        'm': c['month'].astype(int),
        'geo': c['sub_region'].str.replace('Central ', '', regex=False).map(ROMAN),
        'fops': c['routing_team'].str.extract(r'FOPs C(\d)')[0].astype(int),
        'cat': c['main_tagging'].map(CATS),
        'site': c['site_id'],
        'ts': pd.to_datetime(c['accept_time']),
        'city': c['city'], 'site_class': c['site_classification'],
    })
    return out


def _sites():
    rows = list(SiteAvailability.objects.values('site_id', 'sub_region', 'grid', 'group', 'bb_type', 'dg_operational',
                                                'chronic', 'avail', 'ls'))
    df = pd.DataFrame({'site': [r['site_id'] for r in rows], 'grid': [r['grid'] for r in rows],
                       'team': [int(r['sub_region'][-1]) for r in rows], 'group': [r['group'] for r in rows],
                       'bb': [r['bb_type'] for r in rows], 'dg': [r['dg_operational'] for r in rows],
                       'chronic': [r['chronic'] for r in rows]})
    num = lambda col, i: pd.to_numeric(pd.Series([r[col][i] for r in rows]), errors='coerce')
    for i in range(12):                       # 2025: Jan..Dec
        df[f'av25_{i}'] = num('avail', i); df[f'ls25_{i}'] = num('ls', i)
    n26 = max(len(r['avail']) for r in rows) - 12 if rows else 10   # 2026: Jan..Oct from the availability file, Nov (Dec) from the Grid Tracker
    for i in range(n26):
        df[f'av{i}'] = pd.to_numeric(pd.Series([(r['avail'][12 + i] if len(r['avail']) > 12 + i else None) for r in rows]), errors='coerce')
        df[f'ls{i}'] = pd.to_numeric(pd.Series([(r['ls'][12 + i] if len(r['ls']) > 12 + i else None) for r in rows]), errors='coerce')
    return df


def _ofc(year):
    o = pd.DataFrame.from_records(OfcBreak.objects.filter(year=year).values('date', 'sub_region', 'network_type', 'sections', 'ofc_flag', 'vendor', 'duration_min', 'report_month'))
    d = pd.to_datetime(o['date'])
    rm = o['report_month'].fillna(d.dt.month).astype(int)
    m = d.dt.month
    if year == 2026 and len(rm):
        # 2026 cuts by the register's 'Month' column (Apr 554, Jun 724, Sep 576, Oct 541), except the last month of the log
        # (Nov), which keeps only the cuts dated in it (510: the 2 cuts dated 1 Dec drop out, they fall on month 12)
        last = int(rm.max())
        m = rm.where(rm < last, d.dt.month.where(d.dt.month == last, 12))
    return pd.DataFrame({
        'm': m,
        'rm': rm,   # the register's 'Month' column: last month of the log, outage minutes (Nov-26 = 149,469.88)
        'ofc': o['ofc_flag'].astype(str).str.strip().str.upper().eq('OFC'),
        'team': o['sub_region'].str.extract(r'Central-(\d)')[0].astype(float),
        'net': o['network_type'], 'sections': o['sections'], 'vendor': o['vendor'], 'dur': o['duration_min'],
    })


RES_ORDER = {'res': ['Resolved', 'Future Resolved', 'Pending Resolution', 'Not Resolved'],
             'tat': ['Within TAT', 'Pending Within TAT', 'TAT Over']}


def resolution_block():
    """Resolution status per sub-region (Central I..VI -> 1..6) and month, for CPM, CRR, CRS and L-3 TAT (CentralCase).
    CPM complaints are the same tickets as the CRR tab (same SN, sub-region and month); the CPM tab carries
    'Resolution Status' for Oct only, so CPM takes the CRR status of the same SN (Oct agrees 100%).
    L-3 TAT has no 'Resolution Status': its TAT status is used. TAT rows without a sub-region (Aug, Nov) take it
    from the same SN in the other tabs. Returns {ds: {'kind', 'statuses', 'months', 'n': {sub: {status: [per month]}}, 'nf': same per FOPs team}}."""
    from .models import CentralCase
    rows = list(CentralCase.objects.values_list('dataset', 'sn', 'month', 'sub_region', 'resolution', 'tat_status', 'team'))
    if not rows:
        return None
    sub_of, crr_res = {}, {}
    for ds, sn, m, sub, res, ts, _ in rows:
        if sub and sn not in sub_of:
            sub_of[sn] = sub
        if ds == 'CRR' and res:
            crr_res[sn] = res
    months = sorted({m for _, _, m, _, _, _, _ in rows if 1 <= m <= 12})
    M = max(months) if months else 0
    out = {}
    for ds in ('CPM', 'CRR', 'CRS', 'TAT'):
        kind = 'tat' if ds == 'TAT' else 'res'
        order = RES_ORDER[kind]
        n = {t: {s: [0] * M for s in order} for t in range(1, 7)}
        nf = {t: {s: [0] * M for s in order} for t in range(1, 7)}
        other = 0
        for d, sn, m, sub, res, ts, team in rows:
            if d != ds or not (1 <= m <= M):
                continue
            st = ts if kind == 'tat' else (res or (crr_res.get(sn, '') if ds == 'CPM' else ''))
            if st in order and team in nf:
                nf[team][st][m - 1] += 1
            t = ROMAN.get((sub or sub_of.get(sn, '')).replace('Central ', ''), None)
            if t is None or st not in order:
                other += 1
                continue
            n[t][st][m - 1] += 1
        ms = sorted({m for d, _, m, _, _, _, _ in rows if d == ds})
        out[ds] = {'kind': kind, 'statuses': order, 'months': ms, 'n': n, 'nf': nf, 'left_out': other}
    return {'labels': metrics.ALL_LABELS[:M], 'sets': out}


CLOSURE_ORDER = ['Closed by System', 'Complaint Closed with Timeline', 'Closed by Customer',
                 'Issue Resolved - Customer Response Awaited', 'Other']


def closure_block():
    """Closure State per sub-region and month, for CPM, CRR, CRS and L-3 TAT (CentralCase), same shape as
    resolution_block. CPM carries 'Closure State' for Oct only and L-3 TAT has none: both take the CRR closure
    of the same SN (CPM Oct agrees 100%). Small states (Re-Opened, handler change, ...) go to 'Other'."""
    from .models import CentralCase
    rows = list(CentralCase.objects.values_list('dataset', 'sn', 'month', 'sub_region', 'closure', 'team'))
    if not rows:
        return None
    sub_of, crr_cl = {}, {}
    for ds, sn, m, sub, cl, _ in rows:
        if sub and sn not in sub_of:
            sub_of[sn] = sub
        if ds == 'CRR' and cl:
            crr_cl[sn] = cl
    months = sorted({m for _, _, m, _, _, _ in rows if 1 <= m <= 12})
    M = max(months) if months else 0
    out = {}
    for ds in ('CPM', 'CRR', 'CRS', 'TAT'):
        n = {t: {s: [0] * M for s in CLOSURE_ORDER} for t in range(1, 7)}
        nf = {t: {s: [0] * M for s in CLOSURE_ORDER} for t in range(1, 7)}
        other = 0
        for d, sn, m, sub, cl, team in rows:
            if d != ds or not (1 <= m <= M):
                continue
            st = cl or (crr_cl.get(sn, '') if ds in ('CPM', 'TAT') else '')
            if st and team in nf:
                nf[team][st if st in CLOSURE_ORDER else 'Other'][m - 1] += 1
            t = ROMAN.get((sub or sub_of.get(sn, '')).replace('Central ', ''), None)
            if t is None or not st:
                other += 1
                continue
            n[t][st if st in CLOSURE_ORDER else 'Other'][m - 1] += 1
        ms = sorted({m for d, _, m, _, _, _ in rows if d == ds})
        out[ds] = {'kind': 'closure', 'statuses': CLOSURE_ORDER, 'months': ms, 'n': n, 'nf': nf, 'left_out': other}
    return {'labels': metrics.ALL_LABELS[:M], 'sets': out}


SAT_FILES = ('dashboard/data/integrated_sources/Central-RCTO (1) NOV-26.xlsx', 'chat_agent/data/Central-RCTO (1) NOV-26.xlsx')


def satisfaction_block():
    """CRS 'Satisfaction' per month (Satisfied / Not Satisfied / No Response), from the 'CRS - NOMC' tab, month of ACCEPTTIME
    (the same 370 tickets as the CRS card for Nov-26). Only for the Customer Experience CRS card. None when the file is missing."""
    import datetime as dt
    from pathlib import Path
    import openpyxl
    src = next((Path(settings.BASE_DIR) / f for f in SAT_FILES if (Path(settings.BASE_DIR) / f).exists()), None)
    if src is None:
        return None
    wb = openpyxl.load_workbook(src, read_only=True, data_only=True)
    it = wb['CRS - NOMC'].iter_rows(values_only=True)
    h = [str(x).strip() if x is not None else '' for x in next(it)]
    at, sc, ci = h.index('ACCEPTTIME'), h.index('Satisfaction'), h.index('Closure State')
    keys = ['Satisfied', 'Not Satisfied', 'No Response']
    out = {k: [0] * 12 for k in keys + ['Other']}
    # closed CRS tickets (Closed by System / with Timeline / by Customer) with and without a 'Satisfied' answer
    CLOSED = {'Closed by System', 'Complaint Closed with Timeline', 'Closed by Customer'}
    closed = {'with': [0] * 12, 'without': [0] * 12}
    for r in it:
        a = r[at] if at < len(r) else None
        if isinstance(a, str):
            try:
                a = dt.datetime.strptime(a[:10].replace('/', '-'), '%Y-%m-%d')
            except ValueError:
                a = None
        if not isinstance(a, (dt.datetime, dt.date)):
            continue
        v = str(r[sc]).strip() if sc < len(r) and r[sc] is not None else ''
        out[v if v in keys else 'Other'][a.month - 1] += 1
        if ci < len(r) and str(r[ci] or '').strip() in CLOSED:
            closed['with' if v == 'Satisfied' else 'without'][a.month - 1] += 1
    wb.close()
    M = max((i + 1 for i in range(12) if any(out[k][i] for k in out)), default=0)
    return {'labels': metrics.ALL_LABELS[:M], 'counts': {k: v[:M] for k, v in out.items()}, 'closed': {k: v[:M] for k, v in closed.items()}}


def tat_closed_block():
    """L-3 TAT tickets closed in time vs late, per month (month of ACCEPTTIME), from the 'L-3 TAT' tab. Closed = the last state of
    COMPLAINTSTATE is Closed by System / Complaint Closed with Timeline / Closed by Customer. 'with' = closed and TAT Status Within TAT
    (or Pending Within TAT), 'without' = closed and TAT Over. Only for the Customer Experience L-3 TAT card. None when the file is missing."""
    import datetime as dt
    from pathlib import Path
    import openpyxl
    src = next((Path(settings.BASE_DIR) / f for f in SAT_FILES if (Path(settings.BASE_DIR) / f).exists()), None)
    if src is None:
        return None
    wb = openpyxl.load_workbook(src, read_only=True, data_only=True)
    it = wb['L-3 TAT'].iter_rows(values_only=True)
    h = [str(x).strip() if x is not None else '' for x in next(it)]
    at, ts, cs = h.index('ACCEPTTIME'), h.index('TAT Status'), h.index('COMPLAINTSTATE')
    CLOSED = {'Closed by System', 'Complaint Closed with Timeline', 'Closed by Customer'}
    out = {'with': [0] * 12, 'without': [0] * 12, 'open': [0] * 12}
    for r in it:
        a = r[at] if at < len(r) else None
        if isinstance(a, str):
            try:
                a = dt.datetime.strptime(a[:10].replace('/', '-'), '%Y-%m-%d')
            except ValueError:
                a = None
        if not isinstance(a, (dt.datetime, dt.date)):
            continue
        last = str(r[cs] or '').strip().rstrip('->').split('--->')[-1].strip() if cs < len(r) else ''
        st = str(r[ts] or '').strip() if ts < len(r) else ''
        k = 'open' if last not in CLOSED else ('without' if st == 'TAT Over' else 'with')
        out[k][a.month - 1] += 1
    wb.close()
    M = max((i + 1 for i in range(12) if any(out[k][i] for k in out)), default=0)
    return {'labels': metrics.ALL_LABELS[:M], 'counts': {k: v[:M] for k, v in out.items()}}


def compute_payload():
    p = metrics.compute(_complaints(), _sites(), _ofc(2026), _ofc(2025),
                        settings.CUTS_TARGET, settings.CUTS_TARGET_SOURCE)
    try:
        p['resolution'] = resolution_block()
    except Exception:
        p['resolution'] = None
    try:
        p['closure'] = closure_block()
    except Exception:
        p['closure'] = None
    try:
        p['satisfaction'] = satisfaction_block()
    except Exception:
        p['satisfaction'] = None
    try:
        p['tat_closed'] = tat_closed_block()
    except Exception:
        p['tat_closed'] = None
    return p


def refresh():
    payload = compute_payload()
    Snapshot.objects.update_or_create(key=KEY, defaults={'payload': payload})
    return payload
