"""Read the four raw files into the database. Nothing is filtered, changed or guessed."""
import datetime as dt
import openpyxl
from django.db import transaction
from .models import Complaint, OfcBreak, SiteAvailability

COMPLAINT_TAB = 'CPM - NOMC-E2E-REGIONS'
COMPLAINT_COLS = ['SN', 'Month#', 'ACCEPTTIME', 'ServiceTitle', 'City', 'Sub Region', 'Site ID',
                  'Site Classification', 'Main Tagging', 'Routing Team']


def _s(v):
    return '' if v is None else str(v).strip()


def _num(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None          # '-' or blank = no value


def _header_map(header):
    """first occurrence of every header (the OFC files carry two 'Region' columns)"""
    m = {}
    for i, h in enumerate(header):
        m.setdefault(_s(h), i)
    return m


@transaction.atomic
def load_complaints(path):
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    ws = wb[COMPLAINT_TAB]
    it = ws.iter_rows(values_only=True)
    h = _header_map(next(it))
    missing = [c for c in COMPLAINT_COLS if c not in h]
    if missing:
        raise ValueError(f'tab {COMPLAINT_TAB!r} is missing columns: {missing}')
    ix = [h[c] for c in COMPLAINT_COLS]
    Complaint.objects.all().delete()
    batch, n = [], 0
    seen = {}
    for row in it:
        sn = row[ix[0]]
        if sn is None or _s(sn) == '':        # the tab carries ~980k empty trailing rows
            continue
        site = _num(row[ix[6]])
        key = _s(sn)   # a repeated SN is a separate row of the workbook: keep it (the column is unique)
        seen[key] = seen.get(key, 0) + 1
        batch.append(Complaint(
            sn=key if seen[key] == 1 else f'{key}#{seen[key]}', month=int(row[ix[1]]), accept_time=dt.datetime.strptime(_s(row[ix[2]]), '%Y/%m/%d %H:%M:%S'),
            service_title=_s(row[ix[3]]), city=_s(row[ix[4]]), sub_region=_s(row[ix[5]]),
            site_id=int(site) if site is not None else None, site_classification=_s(row[ix[7]]),
            main_tagging=_s(row[ix[8]]), routing_team=_s(row[ix[9]])[:20]))   # column is varchar(20); 'Transmission Centre(NOMC)' is longer
        if len(batch) >= 2000:
            Complaint.objects.bulk_create(batch); n += len(batch); batch = []
    Complaint.objects.bulk_create(batch); n += len(batch)
    return n


@transaction.atomic
def load_ofc(path, year):
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    from monthly_update.files import ofc_sheet
    ws = wb[ofc_sheet(wb)[0] or 'Data']
    it = ws.iter_rows(values_only=True)
    h = _header_map(next(it))
    sec = 'OFC Sections' if 'OFC Sections' in h else 'Fiber Sections'
    flag = next((c for c in ('OFC / Non OFC Corrected', 'OFC / Non OFC', 'OFC /NON-OFC', 'OFC / Non-OFC') if c in h), None)
    if flag is None:
        raise ValueError("OFC workbook is missing an OFC / Non OFC classification column")
    ev = 'CMPak Event# / S#'
    MON = {m: i + 1 for i, m in enumerate(['january', 'february', 'march', 'april', 'may', 'june', 'july',
                                            'august', 'september', 'october', 'november', 'december'])}
    mcol = h.get('Month')
    OfcBreak.objects.filter(year=year).delete()
    batch, n = [], 0
    for row in it:
        d = row[h['Date']]
        if d is None:
            continue
        if isinstance(d, dt.datetime):
            d = d.date()
        if d.year != int(year):
            continue
        batch.append(OfcBreak(year=year, event_id=_s(row[h[ev]]), vendor=_s(row[h['OFC Vendor']]), date=d,
                              sub_region=_s(row[h['Sub-Region']]), network_type=_s(row[h['Network Type (LH/Metro/FTTS)']]),
                              sections=_s(row[h[sec]]), ofc_flag=_s(row[h[flag]]),
                              duration_min=_num(row[h['Duration']]),
                              report_month=MON.get(_s(row[mcol]).lower()) if mcol is not None else None))
        if len(batch) >= 2000:
            OfcBreak.objects.bulk_create(batch); n += len(batch); batch = []
    OfcBreak.objects.bulk_create(batch); n += len(batch)
    return n


@transaction.atomic
def load_availability(path):
    """Load either the current labeled Jan-2025..Oct-2026 workbook or the legacy layout."""
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    ws = wb.worksheets[0]
    it = ws.iter_rows(values_only=True)
    header = next(it)
    h = _header_map(header)
    SiteAvailability.objects.all().delete()
    batch = []
    current = 'site_id' in h and 'sub_region' in h and 'avail_jan_2025' in h
    from grid_report.tracker import grid_ls
    from monthly_update import sources
    last = min(10, sources.month_no("grid"))                   # the file ends in Oct-26; a test on an older month reads up to that month
    if current:
        mon = [f'{m.lower()}_{y}' for y, n in ((2025, 12), (2026, last)) for m in sources.MON[:n]]
        av_cols, ls_cols = [f'avail_{x}' for x in mon], [f'ls_{x}' for x in mon]
        missing = [c for c in av_cols + ls_cols if c not in h]
        if missing:
            raise ValueError(f"availability workbook is missing monthly fields: {missing[:6]}")
        def pick(row, key, default=''):
            i = h.get(key)
            return row[i] if i is not None and i < len(row) else default
        def truthy(v):
            return str(v or '').strip().lower() in ('1', 'true', 'yes', 'y', 'on')
        for row in it:
            sid = pick(row, 'site_id')
            if sid is None or _s(sid) == '':
                continue
            site = _num(sid)
            if site is None:
                continue
            batch.append(SiteAvailability(
                site_id=int(site), sub_region=_s(pick(row, 'sub_region')),
                grid=_s(pick(row, 'grid')), group=_s(pick(row, 'site_group', pick(row, 'group'))),
                bb_type=_s(pick(row, 'bb_type')), dg_operational=_s(pick(row, 'dg_operational')),
                # the source writes 'Chronic Below Target' (or blank), not 1/yes
                chronic=truthy(pick(row, 'chronic_below_target')) or 'chronic' in str(pick(row, 'chronic_below_target') or '').lower(),
                avail=[_num(pick(row, c)) for c in av_cols],
                # Aug-26 load shedding from the Grid Excellence Tracker (grid_report/tracker.py), the same data as the Grid dashboard
                ls=[grid_ls(sid, c, _num(pick(row, c))) for c in ls_cols]))
            if len(batch) >= 2000:
                SiteAvailability.objects.bulk_create(batch); batch = []
    else:
        # Legacy source: SITE_ID, 22 availability columns, then 22 LS columns.
        if (_s(header[0]).upper() != 'SITE_ID' or _s(header[19]) != 'Cell Avail%'
                or _s(header[42]) != 'Load Shedding Trend' or len(header) < 65):
            raise ValueError('unrecognized availability workbook layout')
        for row in it:
            if row[0] is None:
                continue
            batch.append(SiteAvailability(
                site_id=int(row[0]), sub_region=_s(row[h.get('Sub-Region')]), grid=_s(row[h.get('Grid')]),
                group=_s(row[h.get('Group')]), bb_type=_s(row[h.get('BB Type')]),
                dg_operational=_s(row[h.get('DG Operational')]),
                chronic=_s(row[h.get('Chronic Below Target')]) != '',
                avail=[_num(v) for v in row[20:32 + last]], ls=[_num(v) for v in row[43:55 + last]]))
            if len(batch) >= 2000:
                SiteAvailability.objects.bulk_create(batch); batch = []
    SiteAvailability.objects.bulk_create(batch)
    return SiteAvailability.objects.count()


def extend_availability():
    """Months after the availability file (Jan-2025..Oct-2026, 22 values per site) taken from the Grid Excellence
    Tracker, the same site values as the Grid dashboard: Nov-26 (and Dec-26 once the workbook has it) are appended
    to each site's avail / ls list (positions 22, 23). The Tracker's Oct-26 matches the availability file site by
    site, so the months join on. Sites missing in the Tracker get None. Returns {label: sites with a value}."""
    from grid_report.tracker import _tracker, site_values, _sid
    from monthly_update import sources
    if sources.month_no("grid") <= 10:
        return {}
    labels = _tracker()[2]
    extra = []
    for lab in ('Nov-26', 'Dec-26')[:sources.month_no("grid") - 10]:
        if lab in labels and (site_values('avl', lab) or site_values('ls', lab)):
            extra.append(lab)
        else:
            break
    if not extra:
        return {}
    AV = {lab: site_values('avl', lab) for lab in extra}
    LS = {lab: site_values('ls', lab) for lab in extra}
    rows = list(SiteAvailability.objects.all())
    for r in rows:
        sid = _sid(r.site_id)
        r.avail = list(r.avail[:22]) + [AV[lab].get(sid) for lab in extra]
        r.ls = list(r.ls[:22]) + [LS[lab].get(sid) for lab in extra]
    chronic = tracker_chronic()
    if chronic is not None:                      # chronic flag as of the Tracker's month (Nov-26: 170 sites), not the older availability file
        for r in rows:
            r.chronic = r.site_id in chronic
    with transaction.atomic():
        SiteAvailability.objects.bulk_update(rows, ['avail', 'ls', 'chronic'], batch_size=1000)
    return {lab: sum(1 for r in rows if r.avail[22 + i] is not None) for i, lab in enumerate(extra)}


def tracker_chronic():
    """Site IDs marked 'Below Base' in the Grid Excellence Tracker's 'Chronic Below Base Target (3 consecutive months)'
    column (the workbook's latest month). None when the Tracker or the column is not there (keep the file's flag)."""
    try:
        from grid_report.tracker import _workbook, _load_tracker_only
        cols, recs, _ = _load_tracker_only(str(_workbook()))
    except Exception:
        return None
    cols = [str(c) for c in cols]
    ci = next((i for i, c in enumerate(cols) if c.lower().startswith('chronic below base target')), None)
    si = next((i for i, c in enumerate(cols) if c == 'Site'), None)
    if ci is None or si is None:
        return None
    out = set()
    for r in recs:
        v, sid = r[ci], _num(r[si])
        if sid is not None and str(v or '').strip().lower() == 'below base':
            out.add(int(sid))
    return out
