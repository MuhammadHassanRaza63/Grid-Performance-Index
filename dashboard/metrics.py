"""
Every number on the three RCTO Central dashboards, computed from the raw data.

Inputs are plain pandas DataFrames (built from the database by `snapshot.py`):

  complaints  : m, geo, fops, cat, site, ts, city, site_class
  sites       : site, team, av0..av10, ls0..ls10      (monthly availability / load shedding, Jan..Nov)
  ofc26/ofc25 : m, ofc (bool), team, net, sections

No assumptions beyond the definitions below, which were checked 1:1 against the reference dashboard.
"""
import re
import numpy as np
import pandas as pd

from monthly_update import sources

ALL_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
CAT_ORDER = ['Coverage', 'Data speed', 'Call quality']
WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
INF = float('inf')
# Grid cells with fewer site-months than this are shown blank ("too few sites"). Every real cell is >= 330.
MIN_CELL_SITES = 30
# Attribute groups (power backup, DG status ...) with fewer sites than this are left out of the attribute charts
MIN_ATTR_SITES = 10


def pearson(x, y):
    """r over the months both series have (None = no data for the month)."""
    both = [(p, q) for p, q in zip(x, y) if p is not None and q is not None]
    x = np.asarray([p for p, _ in both], float); y = np.asarray([q for _, q in both], float)
    if len(x) < 3 or np.std(x) == 0 or np.std(y) == 0:
        return None
    return float(np.corrcoef(x, y)[0, 1])


def strength(r):
    """Words under the correlation KPI: |r| < 0.3 weak, < 0.5 moderate, otherwise strong."""
    if r is None:
        return 'needs 3 months of data'
    a = abs(r)
    w = 'weak' if a < 0.3 else 'moderate' if a < 0.5 else 'strong'
    return f"{w} {'positive' if r >= 0 else 'negative'}"


def cut_sites(ofc_cuts, n_months):
    """Site ids named at either end of an OFC-cut section, per month ('7908 --- 42450', '5615-MSC --- 4088')."""
    out = {m: set() for m in range(1, n_months + 1)}
    for m, s in zip(ofc_cuts['m'], ofc_cuts['sections']):
        if m in out:
            out[m].update(int(t) for t in re.findall(r'\d+', str(s)))
    return out


def _grid_avl_override(cav, labels):
    """The month the Grid Excellence workbook reports (report.json, e.g. Nov-26) takes the workbook's Central cell availability
    (99.0232 -> 99.02), the number the Grid module and the landing Grid card show, instead of the plain mean over the sites
    (99.029). Other months are left as they are. Nothing changes when report.json is missing or reports another month."""
    try:
        import json
        from pathlib import Path
        r = json.loads((Path(__file__).resolve().parent.parent / 'grid_report' / 'data' / 'report.json').read_text(encoding='utf-8'))
        per, v = str(r['meta']['period']), float(r['regions'][0]['avl'])     # 'Nov-26', 99.0232
        if per.endswith('-26') and per[:3] in labels:
            i = labels.index(per[:3])
            if i < len(cav):
                cav[i] = round(v, 3)
    except Exception:
        pass


def compute(c, a, o26, o25, cuts_target, cuts_target_source):
    # each source has its own last month: NC complaints, NA availability / load shedding, NO the OFC report (its own 'Month'
    # column, so the 2 Nov cuts dated 1 Dec do not open a Dec month). The series run to the latest of them (N); a source has
    # None after its own last month, and everything that links two sources uses the months both have
    c_all = c
    NC = int(c['m'].max())
    NA = max((i + 1 for i in range(12) if f'av{i}' in a.columns and a[f'av{i}'].notna().any()), default=0)
    rm_ = o26['rm'] if 'rm' in o26 else o26['m']
    NO = int(rm_.max()) if len(rm_) else NC
    N = max(NC, NA, NO)
    a = a.copy()
    for i in range(NA, N):
        a[f'av{i}'] = a[f'ls{i}'] = np.nan
    upto = lambda v, n: [x if i < n else None for i, x in enumerate(v)]  # noqa: E731
    tot = lambda v: int(sum(x or 0 for x in v))  # noqa: E731
    months = range(1, N + 1)
    labels = ALL_LABELS[:N]
    AV = [f'av{i}' for i in range(N)]
    LS = [f'ls{i}' for i in range(N)]
    f26 = o26[o26['ofc']]; f25 = o25[o25['ofc']]

    def by_month(df, key=None, val=None):
        return [int(((df['m'] == m) & ((df[key] == val) if key else True)).sum()) for m in months]

    comp = by_month(c)
    # a month with no ticket at all in the source (e.g. the L-3 TAT tab has no Feb-Apr) is "no data", not "zero complaints":
    # it is left out of every correlation, trend line and site-month rate. Full data sets have no such month (nothing changes).
    ok_m = [i for i, v in enumerate(comp) if v > 0]
    gap = [labels[i] for i in range(N) if i not in ok_m]

    def pr(x, y):
        return pearson([x[i] for i in ok_m], [y[i] for i in ok_m])
    # site / city / sub-region views need the ticket's site; a month where the sheet carries none (L-3 TAT in August) is left out of them
    ok_s = [i for i in ok_m if c.loc[c['m'] == i + 1, 'site'].notna().any()]

    def prs(x, y):
        return pearson([x[i] for i in ok_s], [y[i] for i in ok_s])
    cuts = upto([int((f26['m'] == m).sum()) for m in months], NO)
    cuts25_12 = [int((f25['m'] == m).sum()) for m in range(1, 13)]
    r = pr(comp, cuts)
    ok_a = [i for i in range(NA) if i in ok_m or i >= NC]   # availability on its own: also the months after the complaints file
    ok_c = [i for i in ok_m if i < NO]           # months with complaints and fiber cuts
    slope, intercept = np.polyfit([cuts[i] for i in ok_c], [comp[i] for i in ok_c], 1)
    # outage minutes = sum of the 'Duration' (break to restoration, minutes) of that month's OFC cuts
    RM26 = f26['rm'] if 'rm' in f26 else f26['m']   # outage minutes by the register's 'Month' column; the last month by Date (Nov-26 = 149,227)
    # the last month of the OFC log (Nov-26) counts the cuts DATED in that month, like the OFC cuts card (510 cuts, 149,227 min,
    # minutes cut off, not rounded); every earlier month keeps the register's 'Month' column
    LASTO = int(RM26.max()) if len(RM26) else 0
    outm = lambda mm: (int(float(f26.loc[f26['m'] == mm, 'dur'].sum())) if mm == LASTO else int(round(float(f26.loc[RM26 == mm, 'dur'].sum()))))
    out_min = [outm(mm) for mm in months]
    out_timed = [int(f26.loc[RM26 == mm, 'dur'].notna().sum()) for mm in months]
    slope_min, intercept_min = np.polyfit([cuts[i] for i in ok_c], [out_min[i] for i in ok_c], 1)
    team_cuts = {t: upto([int(((f26['m'] == m) & (f26['team'] == t)).sum()) for m in months], NO) for t in range(1, 7)}
    # OFC cuts per sub-region by Date month, like every other OFC count
    rmon = f26['m']
    sub_cuts = {t: upto([int(((rmon == m) & (f26['team'] == t)).sum()) for m in months], NO) for t in range(1, 7)}
    geo_comp = {t: by_month(c, 'geo', t) for t in range(1, 7)}
    fops_comp = {t: by_month(c, 'fops', t) for t in range(1, 7)}

    link = []
    for lt in ['FTTS', 'Metro', 'LH']:
        s = f26[f26['net'] == lt]
        lc = upto([int((s['m'] == m).sum()) for m in months], NO)
        link.append({'link': lt, 'r': pr(comp, lc), 'cuts': tot(lc)})

    mix = {k: [int(((c['m'] == m) & (c['cat'] == k)).sum()) for m in months] for k in CAT_ORDER}

    # ---------------- site-month table (site x month) ----------------
    cs = cut_sites(f26, N)
    comp_site = c[c['site'].notna()].groupby(['site', 'm']).size()
    parts = []
    for i, m in enumerate(months):
        if i not in ok_s:
            continue
        t = pd.DataFrame({'site': a['site'].values,
                          'avail': a[AV[i]].round(6).values,   # round(6) strips float noise (1.9999999999999998 == 2.0)
                          'ls': a[LS[i]].round(6).values, 'm': m})
        t['comp'] = [comp_site.get((s, m), 0) for s in t['site']]
        t['cut'] = t['site'].isin(cs[m])
        parts.append(t)
    sm = pd.concat(parts)
    sv = sm.dropna(subset=['avail', 'ls'])          # site-months that have both availability and LS

    def per100(df):
        return round(100 * df['comp'].sum() / len(df), 2)

    smc, svc = sm[sm['m'] <= NO], sv[sv['m'] <= NO]         # site-months the OFC file covers
    site_link = [{'label': l, 'per100': per100(smc[smc['cut'] == f]), 'n': int((smc['cut'] == f).sum())}
                 for f, l in [(False, 'No cut on section'), (True, 'On a cut section')]]
    fiber_site = [{'label': l, 'per100': per100(svc[svc['cut'] == f])}
                  for f, l in [(False, 'No cut on section'), (True, 'On a cut section')]]

    A_EDGES = [(-INF, 95), (95, 98), (98, 99), (99, INF)]
    A_LABELS = ['< 95', '95 – 98', '98 – 99', '≥ 99']
    L_EDGES = [(-INF, 2), (2, 3), (3, 4), (4, 6), (6, INF)]
    L_LABELS = ['< 2 h', '2 – 3 h', '3 – 4 h', '4 – 6 h', '6 h +']

    LMS = max((i for i in ok_s if i < NA), default=N - 1) + 1   # latest month with site-mapped complaints (e.g. 11 = Nov)

    def bucket(col, edges, labs):
        # complaints = Jan..latest month total (site-months in the band); last / last_n = the latest month only
        out = []
        for (lo, hi), lab in zip(edges, labs):
            s = sv[(sv[col] >= lo) & (sv[col] < hi)]
            sl = s[s['m'] == LMS]
            out.append({'label': lab, 'per100': per100(s), 'sites': int(len(s)), 'complaints': int(s['comp'].sum()),
                        'last': int(sl['comp'].sum()), 'last_n': int(len(sl))})
        return out

    ab = bucket('avail', A_EDGES, A_LABELS)
    lb = bucket('ls', L_EDGES, L_LABELS)
    # LS -> availability -> complaints, one row per load-shedding band (site-months, Jan..Oct 2026)
    ls_story = []
    for (lo, hi), lab in zip(L_EDGES, L_LABELS):
        s = sv[(sv['ls'] >= lo) & (sv['ls'] < hi)]
        n = int(len(s))
        ls_story.append({'label': lab, 'site_months': n, 'ls': round(float(s['ls'].mean()), 2) if n else None,
                         'avail': round(float(s['avail'].mean()), 2) if n else None,
                         'low_avail_pct': round(100 * float((s['avail'] < 95).mean()), 1) if n else None,
                         'per100': per100(s) if n else None, 'complaints': int(s['comp'].sum())})
    cells = []
    for lo, hi in A_EDGES:
        row = []
        for l2, h2 in L_EDGES:
            s = sv[(sv['avail'] >= lo) & (sv['avail'] < hi) & (sv['ls'] >= l2) & (sv['ls'] < h2)]
            sl = s[s['m'] == LMS]
            row.append({'per100': round(100 * s['comp'].sum() / len(s), 1) if len(s) >= MIN_CELL_SITES else None, 'n': int(len(s)),
                        'c': int(s['comp'].sum()), 'cl': int(sl['comp'].sum()), 'nl': int(len(sl))})
        cells.append(row)

    # ---------------- team series (two bases: routing team, site region) ----------------
    r3n = lambda v: None if pd.isna(v) else round(float(v), 3)  # noqa: E731
    def team_series(comp_by, pr=pr):
        teams = []
        for t in range(1, 7):
            s = a[a['team'] == t]
            av = [r3n(s[x].mean()) for x in AV]
            ls = [r3n(s[x].mean()) for x in LS]
            n = len(s); cp = comp_by[t]
            teams.append({'team': t, 'complaints': cp, 'avail': av, 'ls': ls, 'cuts': team_cuts[t], 'sites': n,
                          'per100': [round(100 * x / n, 2) for x in cp],
                          'r_avail': pr(cp, av), 'r_ls': pr(cp, ls), 'r_cuts': pr(cp, team_cuts[t])})
        cav = [r3n(a[x].mean()) for x in AV]
        _grid_avl_override(cav, labels)   # Nov-26: the Grid Excellence workbook's Central figure (99.02), like the Grid module
        cls_ = [r3n(a[x].mean()) for x in LS]
        central = {'complaints': comp, 'avail': cav, 'ls': cls_, 'cuts': cuts,
                   'r_avail': pr(comp, cav), 'r_ls': pr(comp, cls_), 'r_cuts': r}
        return {'teams': teams, 'central': central}

    fops_b = team_series(fops_comp)
    geo_b = team_series(geo_comp, prs)

    # ---------------- FOPs page ----------------
    team_total = [sum(fops_comp[t]) for t in range(1, 7)]
    matrix = [fops_comp[t] for t in range(1, 7)]
    team_mix = [{k: int(((c['fops'] == t) & (c['cat'] == k)).sum()) for k in CAT_ORDER} for t in range(1, 7)]
    # the same mix for the last two months on their own (e.g. Oct vs Nov), per FOPs team
    team_mix_m = {'labels': labels[max(0, NC - 2):NC], 'mix': [[{k: int(((c['m'] == mm) & (c['fops'] == t) & (c['cat'] == k)).sum()) for k in CAT_ORDER}
                                                  for t in range(1, 7)] for mm in range(max(1, NC - 1), NC + 1)]}
    city = c[c['city'] != ''].groupby('city').size().sort_values(ascending=False, kind='stable')
    cities = []
    for ct, n in city.head(12).items():
        tt = c[c['city'] == ct]['fops'].dropna().value_counts().sort_index()
        if tt.empty:                       # city with tickets but no routing team (CRR/CRS/TAT tabs): nothing to attribute
            continue
        cities.append({'city': ct, 'n': int(n), 'team': int(tt.idxmax())})
    classes = [{'label': k, 'n': int(v)} for k, v in c['site_class'].value_counts().head(6).items()]
    # the same top cities for the latest month only (Oct): complaints of that month, team = the FOPs team with most of them
    cN = c[c['m'] == NC]
    cities_last = []
    for ct, n in cN[cN['city'] != ''].groupby('city').size().sort_values(ascending=False, kind='stable').head(12).items():
        tt = cN[cN['city'] == ct]['fops'].dropna().value_counts().sort_index()
        if tt.empty:
            continue
        cities_last.append({'city': ct, 'n': int(n), 'team': int(tt.idxmax())})
    wh = np.zeros((7, 24), int)
    for wd, hr in zip(c['ts'].dt.weekday, c['ts'].dt.hour):
        wh[wd, hr] += 1
    pk = np.unravel_index(np.argmax(wh), wh.shape)
    # the latest month only (Oct): same complaints as the monthly count of that month, by weekday x hour of ACCEPTTIME
    wh_last = np.zeros((7, 24), int)
    cl = c[c['m'] == NC]
    for wd, hr in zip(cl['ts'].dt.weekday, cl['ts'].dt.hour):
        wh_last[wd, hr] += 1
    top_m = int(np.argmax(comp)); top_t = int(np.argmax(team_total)) + 1
    fkp = {'total': int(sum(comp)), 'avg_month': int(round(sum(comp) / len(ok_m))), 'top_month': labels[top_m],
           'top_month_n': comp[top_m], 'top_team': top_t,
           'top_team_share': round(100 * max(team_total) / sum(team_total), 1),
           'peak_slot': f"{WEEKDAYS[pk[0]]} {pk[1]:02d}:00", 'cities': int(c['city'].nunique())}

    # ---------------- network stats, 2025 vs 2026 (needs the 2025 columns of the availability file) ----------------
    A25 = [f'av25_{i}' for i in range(12)]; L25 = [f'ls25_{i}' for i in range(12)]
    r3 = lambda x: round(float(x), 3)
    av25 = [r3(a[x].mean()) for x in A25]; ls25 = [r3(a[x].mean()) for x in L25]
    av26 = fops_b['central']['avail']; ls26 = fops_b['central']['ls']
    cuts25_t = lambda t: [int(((f25['m'] == m) & (f25['team'] == t)).sum()) for m in range(1, 13)]
    net_teams = []
    for t in range(1, 7):
        s_ = a[a['team'] == t]
        ta25 = [r3(s_[x].mean()) for x in A25]; tl25 = [r3(s_[x].mean()) for x in L25]
        tc25 = cuts25_t(t); tt = fops_b['teams'][t - 1]
        net_teams.append({'team': t, 'cuts25': int(sum(tc25)), 'cuts26': tot(team_cuts[t]),
                          'r_av25': pearson(ta25, tc25), 'r_av26': pearson(tt['avail'], team_cuts[t]),
                          'r_ls25': pearson(tl25, tc25), 'r_ls26': pearson(tt['ls'], team_cuts[t])})
    net = {'labels': ALL_LABELS, 'avail25': av25, 'avail26': av26, 'ls25': ls25, 'ls26': ls26,
           'cuts25': cuts25_12, 'cuts26': cuts,
           'r': {'avail': {'y2025': pearson(av25, cuts25_12), 'y2026': pearson(av26, cuts)},
                 'ls': {'y2025': pearson(ls25, cuts25_12), 'y2026': pearson(ls26, cuts)}},
           'teams': net_teams}

    # ---------------- site attributes: complaint counts (Jan..latest month total and the latest month) ----------------
    # per100 (complaints per 100 site-months) is kept in the payload for older pages; the charts show plain counts
    site_tot = comp_site.groupby(level=0).sum()
    LMN = max(ok_s) + 1 if ok_s else N   # latest month with site-mapped complaints (e.g. 11 = Nov)
    site_last = comp_site[comp_site.index.get_level_values(1) == LMN].groupby(level=0).sum()
    sa = a.copy(); sa['comp'] = sa['site'].map(site_tot).fillna(0).astype(int)
    sa['last'] = sa['site'].map(site_last).fillna(0).astype(int)
    def by_attr(col, label_fn):
        out = []
        for lab, g_ in sa.groupby(sa[col].map(label_fn)):
            if len(g_) >= MIN_ATTR_SITES:
                out.append({'label': lab, 'per100': round(100 * g_['comp'].sum() / (len(g_) * len(ok_s)), 2),
                            'sites': int(len(g_)), 'complaints': int(g_['comp'].sum()), 'last': int(g_['last'].sum())})
        return sorted(out, key=lambda x: (-x['complaints'], x['label']))
    _r2 = lambda v: None if v is None or pd.isna(v) else round(float(v), 2)   # a grid with no availability value -> None (JSON has no NaN)
    gr = []
    for gname, g_ in sa.groupby('grid'):
        gr.append({'grid': gname, 'per100': round(100 * g_['comp'].sum() / (len(g_) * len(ok_s)), 2), 'sites': int(len(g_)),
                   'complaints': int(g_['comp'].sum()), 'last': int(g_['last'].sum()), 'avail': _r2(g_[AV].stack().mean()),
                   'ls': _r2(g_[LS].stack().mean()), 'team': int(g_['team'].iloc[0])})
    gr.sort(key=lambda x: (-x['complaints'], x['grid']))
    attr = {'group': by_attr('group', lambda v: v),
            'backup': by_attr('bb', lambda v: v),
            'dg': by_attr('dg', lambda v: v if v else 'Not filled'),
            'chronic': by_attr('chronic', lambda v: 'Chronic below target' if v else 'Other sites'),
            'grids': gr, 'last_label': labels[LMN - 1], 'first_label': labels[0]}

    # the OFC report on its own: Jan..NO
    mo = range(1, NO + 1)
    cuts_o = [int((f26['m'] == m).sum()) for m in mo]
    RM25 = f25['rm'] if 'rm' in f25 else f25['m']
    out_o = [outm(mm) for mm in mo]
    out25_o = [int(round(float(f25.loc[RM25 == mm, 'dur'].sum()))) for mm in mo]
    team_cuts_o = {t: [int(((f26['m'] == m) & (f26['team'] == t)).sum()) for m in mo] for t in range(1, 7)}
    sub_cuts_o = {t: [int(((rmon == m) & (f26['team'] == t)).sum()) for m in mo] for t in range(1, 7)}
    # OFC cuts of the last OFC month (Nov) by network type: count and average restoration time (hours)
    # plus, for the network-type deep dive: the month before, outage minutes, restoration-time bands, sub-regions
    fl, fp = f26[f26['m'] == NO], f26[f26['m'] == NO - 1]
    R_EDGES = [(0, 240), (240, 480), (480, 1440), (1440, float('inf'))]   # minutes: < 4 h, 4-8 h, 8-24 h, > 24 h

    def _net(k):
        g = fl[fl['net'] == k]
        d = g['dur'].dropna()
        return {'net': k, 'cuts': int(len(g)), 'prev': int((fp['net'] == k).sum()),
                'avg_h': round(float(d.mean()) / 60, 1) if len(d) else None,
                'med_h': round(float(d.median()) / 60, 1) if len(d) else None,
                'timed': int(len(d)), 'out_min': int(round(float(d.sum()))),
                'bands': [int(((d >= lo) & (d < hi)).sum()) for lo, hi in R_EDGES],
                'subs': {t: int((g['team'] == t).sum()) for t in range(1, 7)}}
    net_last = {'m': int(NO), 'total': int(len(fl)), 'prev_total': int(len(fp)), 'bands': ['< 4 h', '4 – 8 h', '8 – 24 h', '> 24 h'],
                'types': [_net(k) for k in ['FTTS', 'Metro', 'LH']]}

    # the same panel data for every month (Jan..NO) and for Jan..NO together, for the month buttons of the card.
    # 'prev' = the month before (Jan: Dec 2025); for Jan..NO: the same months of 2025
    def _net_block(cur, prv, key, prev_label):
        def one(k):
            g = cur[cur['net'] == k]
            d = g['dur'].dropna()
            return {'net': k, 'cuts': int(len(g)), 'prev': int((prv['net'] == k).sum()),
                    'avg_h': round(float(d.mean()) / 60, 1) if len(d) else None,
                    'med_h': round(float(d.median()) / 60, 1) if len(d) else None,
                    'timed': int(len(d)), 'out_min': int(round(float(d.sum()))),
                    'bands': [int(((d >= lo) & (d < hi)).sum()) for lo, hi in R_EDGES],
                    'subs': {t: int((g['team'] == t).sum()) for t in range(1, 7)}}
        return {'key': key, 'prev_label': prev_label, 'total': int(len(cur)), 'prev_total': int(len(prv)),
                'types': [one(k) for k in ['FTTS', 'Metro', 'LH']]}
    MN_ = ALL_LABELS
    net_by = {'bands': net_last['bands'], 'last': int(NO), 'blocks': {}}
    for m in range(1, NO + 1):
        prv = f26[f26['m'] == m - 1] if m > 1 else f25[f25['m'] == 12]
        net_by['blocks'][str(m)] = _net_block(f26[f26['m'] == m], prv, MN_[m - 1], MN_[m - 2] if m > 1 else 'Dec 2025')
    net_by['blocks']['all'] = _net_block(f26[f26['m'] <= NO], f25[f25['m'] <= NO], f'Jan–{MN_[NO - 1]}', f'Jan–{MN_[NO - 1]} 2025')
    y2026 = cuts_o
    if NC < N:                                   # no complaints file for the last months: no value, not 0
        for b_ in (fops_b, geo_b):
            for s_ in (*b_['teams'], b_['central']):
                s_['complaints'] = upto(s_['complaints'], NC)
                if 'per100' in s_:
                    s_['per100'] = upto(s_['per100'], NC)
    mc = range(1, NC + 1)
    cx = {'labels': ALL_LABELS[:NC],
          'complaints': [int((c_all['m'] == m).sum()) for m in mc],
          'subs': {t: [int(((c_all['m'] == m) & (c_all['geo'] == t)).sum()) for m in mc] for t in range(1, 7)},
          'fops': {t: [int(((c_all['m'] == m) & (c_all['fops'] == t)).sum()) for m in mc] for t in range(1, 7)},
          'mix': {k: [int(((c_all['m'] == m) & (c_all['cat'] == k)).sum()) for m in mc] for k in CAT_ORDER}}

    return {
        'complaints': {
            'labels': labels,
            'kpis': {'complaints': int(sum(comp)), 'cuts': tot(cuts), 'r': r, 'strength': strength(r),
                     'peak_complaints': labels[top_m], 'peak_cuts': labels[int(np.argmax(cuts_o))],
                     'peak_complaints_n': comp[top_m], 'peak_cuts_n': int(max(cuts_o)),
                     'cuts_py': int(sum(cuts25_12[:NO]))},
            'monthly': {'complaints': upto(comp, NC), 'cuts': cuts, 'cuts25': cuts25_12[:N]},
            # fiber cuts to the last OFC month (Nov), for the cards and charts that show cuts on their own
            'ofc': {'labels': ALL_LABELS[:NO], 'cuts': cuts_o, 'cuts25': cuts25_12[:NO], 'outage': out_o, 'outage25': out25_o,
                    'subs': {t: team_cuts_o[t] for t in range(1, 7)}, 'subs_rm': {t: sub_cuts_o[t] for t in range(1, 7)},
                    'net_last': net_last, 'net_by': net_by},
            'target': {'cuts': cuts_target, 'source': cuts_target_source},
            'gap': gap,
            'scatter': {'points': [{'m': labels[i], 'cuts': cuts[i], 'complaints': comp[i], 'minutes': out_min[i], 'timed': out_timed[i]} for i in ok_c],
                        'slope': float(slope), 'intercept': float(intercept),
                        'slope_min': float(slope_min), 'intercept_min': float(intercept_min)},
            'subs': [{'team': t, 'complaints': upto(geo_comp[t], NC), 'cuts': team_cuts[t], 'r': prs(geo_comp[t], team_cuts[t]),
                      'total': sum(geo_comp[t]), 'cuts_total': tot(team_cuts[t]),
                      'cuts_rm': sub_cuts[t], 'cuts_rm_total': tot(sub_cuts[t])} for t in range(1, 7)],
            'link_r': link, 'mix': mix,
            'yoy': {'labels': ALL_LABELS, 'y2025': cuts25_12, 'y2026': y2026, 'partial_month': None},
            'site_link': site_link,
            # complaints to the last complaint month (Nov), for the cards and charts that show complaints on their own
            'cx': cx,
        },
        'fops': {'labels': labels, 'teams': [1, 2, 3, 4, 5, 6], 'kpis': fkp, 'team_total': team_total, 'matrix': matrix,
                 'geo_matrix': [geo_comp[t] for t in range(1, 7)],
                 'team_mix': team_mix, 'team_mix_m': team_mix_m, 'cats': CAT_ORDER, 'monthly_total': comp, 'cities': cities, 'classes': classes,
                 'weekday_hour': wh.tolist(), 'weekdays': WEEKDAYS,
                 'weekday_hour_last': wh_last.tolist(), 'last_label': labels[NC - 1], 'cities_last': cities_last},
        'scorecard': scorecard(c, a, comp_site, N, labels, comp, cuts, fops_b, f26, cuts_target, f25, ok_m, ok_s, NC, NA, NO),
        'drivers': {'labels': labels, 'fops': fops_b, 'geo': geo_b, 'net': net, 'attr': attr, 'avail_buckets': ab, 'ls_buckets': lb, 'ls_story': ls_story,
                    'grid': {'rows': A_LABELS, 'cols': L_LABELS, 'cells': cells}, 'fiber_site': fiber_site,
                    'kpis': {'avail_avg': round(float(np.nanmean(a[[AV[i] for i in ok_a]].values)), 2),
                             'ls_avg': round(float(np.nanmean(a[[LS[i] for i in ok_a]].values)), 2),
                             'avail_avg_py': round(float(np.nanmean(a[[A25[i] for i in ok_a]].values)), 2),
                             'ls_avg_py': round(float(np.nanmean(a[[L25[i] for i in ok_a]].values)), 2),
                             'multiple': round(ab[0]['per100'] / ab[3]['per100'], 1),
                             'low_avail': ab[0]['per100'], 'high_avail': ab[3]['per100']}},
    }


# ======================================================================================
# Executive scorecard (extra tab). Every figure is a direct count / mean / median of the
# same raw data as the other tabs - nothing is estimated.
# ======================================================================================
# the only city spelled two ways in the complaints file; merged in the scorecard's city comparison only
CITY_ALIASES = {'DG Khan': 'Dera Ghazi Khan'}


def _pct(a, b):
    """Change in %; None when one side has no data (a quarter with a missing month) or the base is 0."""
    return None if a is None or not b else round(100 * (a - b) / b, 1)


def scorecard(c, a, comp_site, N, labels, comp, cuts, fops_b, f26, cuts_target, f25, ok_m=None, ok_s=None, NC=None, NA=None, NO=None):
    NC, NA, NO = NC or N, NA or N, NO or N    # last month of complaints, availability / load shedding, OFC cuts
    ok_m = list(range(N)) if ok_m is None else ok_m
    ok_s = ok_m if ok_s is None else ok_s
    AV = [f'av{i}' for i in range(N)]
    LS = [f'ls{i}' for i in range(N)]
    L = NC - 1                                # latest month of the complaints (0-based)
    # what is compared (monthly_update.sources.compare): two months, a quarter with the month after it, or two quarters.
    # Several months = their monthly average; a month without data gives no value instead of a wrong average.
    # Complaints, availability and OFC cuts each follow the last month of their own file.
    def rule(last):
        b, n, bl_, cl_ = sources.compare(last)
        return b, n, bl_ or '–', cl_              # January: no month before it, every change is a dash
    bm, cm_, bl, cl = rule(NC)
    abm, acm, abl, acl = rule(NA)
    obm, ocm, obl, ocl = rule(NO)
    def avg(series, ms, ok=None):
        if len(ms) == 1:
            return series[ms[0] - 1]
        return sources.mean_of([v if ok is None or i in ok else None for i, v in enumerate(series)], ms)
    n0 = lambda v: v if v is None or isinstance(v, int) else int(round(v))  # noqa: E731   counts are shown whole
    r3 = lambda v: None if v is None else round(v, 3)  # noqa: E731
    now, was = (lambda s: avg(s, cm_, ok_m)), (lambda s: avg(s, bm, ok_m))
    anow, awas = (lambda s: avg(s, acm)), (lambda s: avg(s, abm))
    onow, owas = (lambda s: avg(s, ocm)), (lambda s: avg(s, obm))
    site_mean = lambda d, col: round(float(np.mean([d[f'{col}_{i - 1}'].mean() for i in acm])), 3)  # noqa: E731
    cuts_in = lambda d, ms: sum(int((d['m'] == i).sum()) for i in ms) / len(ms)  # noqa: E731
    ix1 = [i for i in ok_m if i < 6]              # January-June months that have data (all six, except for sets with gaps)
    h1_avg = sum(comp[i] for i in ix1) / len(ix1) if NC >= 6 and ix1 else None
    cen = fops_b['central']

    # --- headline numbers
    head = {
        'label': cl, 'prev_label': bl, 'last_month': labels[L], 'averages': len(cm_) > 1,
        # availability / load shedding and OFC cuts: their own months (the same as above when every file ends in the same month)
        'av_label': acl, 'av_prev_label': abl, 'cuts_label': ocl, 'cuts_prev_label': obl, 'cuts_last': ALL_LABELS[NO - 1], 'cuts_averages': len(ocm) > 1,
        'complaints': n0(now(comp)), 'complaints_prev': n0(was(comp)), 'complaints_mom': _pct(now(comp), was(comp)),
        'complaints_vs_h1': _pct(now(comp), h1_avg) if h1_avg else None,
        'cuts': n0(onow(cuts)), 'cuts_prev': n0(owas(cuts)), 'cuts_target': cuts_target,
        'avail': r3(anow(cen['avail'])), 'avail_prev': r3(awas(cen['avail'])), 'ls': r3(anow(cen['ls'])), 'ls_prev': r3(awas(cen['ls'])),
        # same month of 2025 (OFC logs and availability file cover 2025; complaints do not)
        'cuts_py': n0(cuts_in(f25, ocm)), 'avail_py': site_mean(a, 'av25'), 'ls_py': site_mean(a, 'ls25'),
        'cuts_ytd': int(sum(x or 0 for x in cuts)), 'cuts_ytd_py': int((f25['m'] <= NO).sum()),
    }

    # --- one row per FOPs team
    rows = []
    for t in fops_b['teams']:
        cp = t['complaints']
        mine = a[a['team'] == t['team']]
        rows.append({'team': t['team'], 'complaints': n0(now(cp)), 'mom': _pct(now(cp), was(cp)),
                     'vs_h1': _pct(now(cp), sum(cp[i] for i in ix1) / len(ix1)) if NC >= 6 and ix1 else None,
                     'ytd': sum(v or 0 for v in cp), 'share': round(100 * sum(v or 0 for v in cp) / sum(comp), 1),
                     'avail': r3(anow(t['avail'])), 'avail_prev': r3(awas(t['avail'])), 'ls': r3(anow(t['ls'])), 'ls_prev': r3(awas(t['ls'])),
                     'cuts': n0(onow(t['cuts'])), 'per100': r3(now(t['per100'])), 'sites': t['sites'],
                     'avail_py': site_mean(mine, 'av25'), 'ls_py': site_mean(mine, 'ls25'),
                     'cuts_py': n0(cuts_in(f25[f25['team'] == t['team']], ocm))})
    total = {'complaints': head['complaints'], 'mom': head['complaints_mom'], 'vs_h1': head['complaints_vs_h1'], 'ytd': int(sum(comp)),
             'avail': head['avail'], 'ls': head['ls'], 'cuts': head['cuts'],
             'avail_py': head['avail_py'], 'ls_py': head['ls_py'], 'cuts_py': head['cuts_py']}

    # --- city movers, base -> latest (absolute change in complaints; per month when a quarter is compared)
    cty = c['city'].replace(CITY_ALIASES)
    cp_, cl_ = cty[c['m'].isin(bm)].value_counts() / max(1, len(bm)), cty[c['m'].isin(cm_)].value_counts() / len(cm_)
    mv = pd.DataFrame({'prev': cp_, 'now': cl_}).fillna(0).round().astype(int)
    mv['diff'] = mv['now'] - mv['prev']
    mv = mv.rename_axis('city').reset_index()
    no_city = not bm or any(i - 1 not in ok_s for i in bm + cm_)   # the sheet has no city for one of the months compared
    if no_city:
        mv = mv.iloc[0:0]
    up = mv[mv['diff'] > 0].sort_values(['diff', 'city'], ascending=[False, True]).head(5)
    down = mv[mv['diff'] < 0].sort_values(['diff', 'city'], ascending=[True, True]).head(5)
    fmt_mv = lambda d: [{'city': r.city, 'prev': int(r.prev), 'now': int(r.now), 'diff': int(r.diff),
                         'pct': _pct(r.now, r.prev)} for r in d.itertuples()]

    s = a[['site', 'grid', 'team'] + AV + LS].copy()
    s['comp'] = s['site'].map(comp_site.groupby(level=0).sum()).fillna(0).astype(int)
    s['avail_avg'] = s[AV].mean(axis=1, skipna=True)
    s['ls_avg'] = s[LS].mean(axis=1, skipna=True)

    # --- sites with most complaints (sites present in the availability file)
    top = s.sort_values(['comp', 'site'], ascending=[False, True]).head(10)
    city_of = c[c['site'].notna()].assign(city=cty).groupby('site')['city'].agg(lambda x: x.value_counts().sort_index().idxmax())
    def per_month(site, ms):   # complaints of a site per month
        if not ms:
            return None
        n = sum(int(comp_site.get((site, i), 0)) for i in ms)
        return n if len(ms) == 1 else round(n / len(ms), 1)
    def site_val(r, cols, ms):
        v = [float(getattr(r, cols[i - 1])) for i in ms if not pd.isna(getattr(r, cols[i - 1]))]
        return round(sum(v) / len(v), 2) if v else None
    sites = [{'site': int(r.site), 'grid': r.grid, 'team': int(r.team), 'city': city_of.get(r.site, ''),
              'complaints': int(r.comp), 'avail': round(float(np.nanmean(getattr(r, 'avail_avg'))), 2),
              'ls': round(float(r.ls_avg), 2),
              # base (e.g. Oct, or Q2) and latest (Nov, or Q3): complaints, availability and load shedding of the site
              'avail_last': site_val(r, AV, acm), 'ls_last': site_val(r, LS, acm),
              'c_prev': per_month(r.site, bm), 'c_last': per_month(r.site, cm_),
              'avail_prev': site_val(r, AV, abm), 'ls_prev': site_val(r, LS, abm)} for r in top.itertuples()]

    # --- fiber restoration: median hours from fiber break to restoration (OFC cuts, Jan..latest)
    f = f26[f26['m'] <= N].copy()
    f['vkey'] = f['vendor'].astype(str).str.strip().str.casefold()
    name = f.groupby('vkey')['vendor'].agg(lambda x: x.astype(str).str.strip().value_counts().sort_index().idxmax())
    def stat(df):
        d = df['dur'].dropna()
        return {'cuts': int(len(df)), 'with_time': int(len(d)), 'median_h': round(float(d.median()) / 60, 1) if len(d) else None}
    g25 = f25[f25['m'] <= NO].copy(); g25['vkey'] = g25['vendor'].astype(str).str.strip().str.casefold()
    def py(df):
        s_ = stat(df); return {'cuts_py': s_['cuts'], 'median_h_py': s_['median_h']}
    vend = []
    for k, grp in f.groupby('vkey'):
        if len(grp) >= 100:
            vend.append({'vendor': name[k], **stat(grp), **py(g25[g25['vkey'] == k])})
    vend.sort(key=lambda x: (-x['cuts'], x['vendor']))
    link = [{'link': k, **stat(f[f['net'] == k]), **py(g25[g25['net'] == k])} for k in ['FTTS', 'Metro', 'LH']]
    fiber = {'overall': {**stat(f), **py(g25)}, 'vendors': vend, 'links': link, 'min_cuts': 100}
    # MTTR in the last complete quarter (Q3 = Jul-Sep in Nov): mean hours from fiber break to restoration = total Duration / OFC cuts
    # that have a Duration, against the same quarter of 2025, for the same vendors (100+ OFC cuts Jan..latest 2026) and link types
    qn = max(1, NO // 3)
    Q3 = [3 * qn - 2, 3 * qn - 1, 3 * qn]
    q26 = f[f['m'].isin(Q3)]; q25 = g25[g25['m'].isin(Q3)]
    def mt(df):
        d = df['dur'].dropna()
        return {'cuts': int(len(df)), 'with_time': int(len(d)), 'mttr_h': round(float(d.sum()) / len(d) / 60, 1) if len(d) else None}
    def mt_py(df):
        s_ = mt(df); return {'cuts_py': s_['cuts'], 'mttr_h_py': s_['mttr_h']}
    vk = lambda df, v: df[df['vkey'] == v['vendor'].casefold()]
    fiber['q3'] = {
        'label': f'Q{qn}', 'months': f'{ALL_LABELS[Q3[0] - 1]}–{ALL_LABELS[Q3[2] - 1]}',
        'overall': {**mt(q26), **mt_py(q25)},
        'vendors': [{'vendor': v['vendor'], **mt(vk(q26, v)), **mt_py(vk(q25, v))} for v in vend],
        'links': [{'link': k, **mt(q26[q26['net'] == k]), **mt_py(q25[q25['net'] == k])} for k in ['FTTS', 'Metro', 'LH']],
    }

    # MTTR base vs latest (e.g. Oct vs Nov 2026, or Q2 vs Q3), same vendors and link types; cuts per month when a quarter is compared
    m26, p26 = f[f['m'].isin(ocm)], f[f['m'].isin(obm)]
    def mt_nw(df):
        s_ = mt(df); return {**s_, 'cuts': int(round(s_['cuts'] / len(ocm)))}
    def mt_pv(df):
        s_ = mt(df); return {'cuts_prev': int(round(s_['cuts'] / len(obm))) if obm else None, 'mttr_h_prev': s_['mttr_h']}
    fiber['mom'] = {
        'prev': obl, 'now': ocl, 'per_month': len(obm) > 1,
        'overall': {**mt_nw(m26), **mt_pv(p26)},
        'vendors': [{'vendor': v['vendor'], **mt_nw(vk(m26, v)), **mt_pv(vk(p26, v))} for v in vend],
        'links': [{'link': k, **mt_nw(m26[m26['net'] == k]), **mt_pv(p26[p26['net'] == k])} for k in ['FTTS', 'Metro', 'LH']],
    }

    return {'head': head, 'rows': rows, 'total': total,
            'movers': {'prev': bl, 'now': cl, 'up': fmt_mv(up), 'down': fmt_mv(down), 'aliases': CITY_ALIASES, 'unavailable': bool(no_city)},
            'sites': sites, 'fiber': fiber, 'labels': labels}