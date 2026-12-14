/* Router: one dashboard per hash (#complaints, #fiber, #fops, #drivers, #scorecard, #crr, #crs, #tat). */
const MONTHS_FULL = { Jan: 'January', Feb: 'February', Mar: 'March', Apr: 'April', May: 'May', Jun: 'June', Jul: 'July',
  Aug: 'August', Sep: 'September', Oct: 'October', Nov: 'November', Dec: 'December' };

/* Plain-English headings for the original charts (chart id -> heading), so every chart explains itself. */
const RETITLE = {
  combo: 'Complaints and fiber cuts, month by month', scatter: 'Do more fiber cuts mean more outage minutes?', minis: 'Complaints vs fiber cuts in each sub-region',
  linkr: 'Which fiber type moves with complaints?', yoy: 'Fiber cuts per month: 2025 vs 2026', mix: 'Complaints per month by type', sitelink: 'Do sites on a cut fiber section complain more?',
  donut: 'Share of complaints handled by each FOPs team', heat: 'Complaints per FOPs team in each month', lines: 'Each FOPs team’s complaints, month by month',
  mixbar: 'What each FOPs team’s complaints are about', cities: 'Cities with the most complaints', hourarea: 'At what time of day complaints arrive',
  matrix: 'Complaints, availability, load shedding and fiber cuts, team by team', mline: 'One measure, all teams, month by month',
  rtable: 'Does each measure move with complaints? (by team)', bubble: 'More load shedding → lower availability → more complaints',
  avbars: 'Complaints at sites with low vs high availability', lsbars: 'Complaints at sites with little vs much load shedding', grid2d: 'Availability and load shedding together: which mix hurts most',
  availyoy: 'Network availability, month by month', lsyoy: 'Load shedding, month by month', outyoy: 'Outage minutes, month by month: 2025 vs 2026', cutscatter: 'Do fiber cuts pull network availability down?',
  ntable: 'Fiber cuts vs network, by team', grpbars: 'Complaints by site group', bbbars: 'Complaints by power-backup type', chrbars: 'Chronic below-target sites vs others',
  dgbars: 'Complaints by generator (DG) status', gridrank: 'Grids with the most complaints',
};
const QKEYS = ['crr', 'crs', 'tat'];
/* pages that draw from another page's data block */
const DATA_KEY = { fiber: 'complaints' };
/* the Customer Complaints and Fiber Cuts pages each show one measure: their headings say which */
const RETITLE_PAGE = {
  complaints: { combo: 'Complaints month by month', minis: 'Complaints in each sub-region' },
  fiber: { yoy: 'Fiber cuts per month: 2025 vs 2026', minis: 'Fiber cuts in each sub-region', scatter: 'Do more fiber cuts mean more outage minutes?', sitelink: 'Do sites on a cut fiber section complain more?' },
};

/* Customer Complaints can run on four data sets: CPM complaints (default) or the CRR / CRS / L-3 TAT tickets.
   Same charts, same maths; only the tickets change. */
const SET_NAMES = { cpm: 'CPM', crr: 'CRR', crs: 'CRS', tat: 'TAT' };
const SET_HINT = { cpm: '', crr: 'Complaints that went through the resolution (CRR) sheet', crs: 'Complaints in the customer-satisfaction survey (CRS) sheet', tat: 'Tickets in the L-3 turn-around-time (TAT) sheet' };
window.__set = window.__set || 'cpm';
const hasSets = () => typeof DSETS !== 'undefined' && DSETS;
const sourceFor = key => (window.__set !== 'cpm' && hasSets() && DSETS[window.__set] && DSETS[window.__set][key]) ? DSETS[window.__set] : DATA;

function setBar(key) {
  const bar = document.getElementById('dsbar');
  const has = k => k === 'cpm' || (hasSets() && !!DSETS[k]);
  const cur = has(window.__set) ? window.__set : 'cpm';
  const meta = cur === 'cpm' ? null : DSETS[cur].dataset;
  const gap = meta && meta.months.length < DSETS[cur].complaints.labels.length ? ` · months with tickets: ${meta.months.join(', ')}` : '';
  const gapNote = meta && (DSETS[cur].complaints.gap || []).length ? ` · ${DSETS[cur].complaints.gap.join(', ')} have no tickets in this sheet: they are not counted as zero complaints in any correlation, average or rate` : '';
  const nosite = meta && meta.no_site > 0.1 * meta.rows ? ` · ${meta.no_site.toLocaleString('en-US')} tickets have no site in the source` : '';
  bar.innerHTML = '<span class="glab">Complaints</span>' +
    ['cpm', 'crr', 'crs', 'tat'].map(k => `<button type="button" class="vchip${k === cur ? ' on' : ''}" data-set="${k}" aria-pressed="${k === cur}"${has(k) ? '' : ' disabled title="Data not loaded yet" style="opacity:.45;cursor:not-allowed"'}>${SET_NAMES[k]}</button>`).join('') +
    `<span class="count">${!hasSets() ? 'CRR, CRS and TAT are not loaded yet: run  python manage.py load_rcto &lt;Consolidated file with the CRR, CRS and L-3 TAT tabs&gt;' : cur === 'cpm' ? SET_HINT.cpm : `${SET_HINT[cur]} · all ${meta.rows.toLocaleString('en-US')} tickets${gap}${nosite}${gapNote}`}</span>`;
  bar.style.display = 'flex';
  bar.querySelectorAll('button').forEach(b => { b.onclick = () => { if (b.disabled) return; window.__set = b.dataset.set; show(); }; });
}

/* charts whose heading has no period of its own get the data range of the current set (e.g. "Jan–Oct 2026") */
const NEED_RANGE = ['minis', 'linkr', 'donut', 'mixbar', 'heat', 'weekbars',
  /* Availability & LS page: complaints / site-month charts use the range of the current set */
  'matrix', 'mline', 'bubble', 'avbars', 'lsbars', 'grid2d', 'grpbars', 'bbbars', 'chrbars', 'dgbars', 'gridrank'];
/* charts that compare 2025 with 2026: fixed period */
const FIXED_RANGE = { availyoy: 'Jan 2025 – Oct 2026', lsyoy: 'Jan 2025 – Oct 2026', outyoy: 'Jan 2025 – Nov 2026', cutscatter: '2025 and Jan–Oct 2026, by month' };
const SITE_MONTHS = ['bubble'];
/* site-attribute charts show plain complaint counts: Jan..latest month or the latest month (switch on the card) */
const ATTR_IDS = ['avbars', 'lsbars', 'grid2d', 'grpbars', 'bbbars', 'chrbars', 'dgbars', 'gridrank'];
const RETITLE_GEO = { donut: 'Share of complaints in each sub-region', heat: 'Complaints per sub-region in each month' };
function retitle() {
  const RT = Object.assign({}, RETITLE, RETITLE_PAGE[window.__KEY] || {});
  Object.keys(RT).forEach(id => {
    const el = document.getElementById(id), h = el && el.closest('.card') && el.closest('.card').querySelector('h2');
    if (!h) return;
    const LAST = (window.__rng || '').split('–')[1];   /* e.g. 'Oct 2026' */
    /* complaints-only charts that run to the last complaint month (Nov) */
    const CXL = window.DATA && DATA.complaints && DATA.complaints.cx && DATA.complaints.cx.labels;
    const GT = (window.__grpMode || {})[id] === 'geo' && RETITLE_GEO[id];   /* FOPs / Sub-region switch on the card */
    if (GT) { h.textContent = GT + (window.__rng ? ' · ' + (CXL && /^Jan–\w+ 2026$/.test(window.__rng) && CXL.length > (DATA.complaints.labels || []).length ? 'Jan–' + CXL[CXL.length - 1] + ' 2026' : window.__rng) : ''); return; }
    if (['minis', 'donut', 'heat'].includes(id) && CXL && window.__rng && /^Jan–\w+ 2026$/.test(window.__rng) && CXL.length > (DATA.complaints.labels || []).length) { h.textContent = RT[id] + ' · Jan–' + CXL[CXL.length - 1] + ' 2026'; return; }
    /* availability / load shedding 2025 vs 2026: to the last month with data; type mix per team: the latest month */
    const NET = window.DATA && DATA.drivers && DATA.drivers.net, MI = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const endOf = a => { a = a || []; for (let i = a.length - 1; i >= 0; i--) if (a[i] != null) return MI[i]; return null; };
    const SF = sourceFor('fops'), TM = SF && SF.fops && SF.fops.team_mix_m;   /* the set on screen (CPM / CRR / CRS / TAT) */
    /* Fiber Cuts page: the cuts and outage charts run Jan to the last 2026 month (Jan–Nov) */
    const YO = window.DATA && DATA.complaints && DATA.complaints.yoy, YE = YO && endOf(YO.partial_month ? YO.y2026.slice(0, YO.partial_month - 1) : YO.y2026);
    const OO = window.DATA && DATA.complaints && DATA.complaints.ofc && DATA.complaints.ofc.outage, OE = endOf(OO && OO.length > ((NET && NET.outage26) || []).length ? OO : NET && NET.outage26);
    const SLK = window.DATA && DATA.complaints && DATA.complaints.site_link, SLM = SLK && SLK[0] && SLK[0].last_m ? MI[SLK[0].last_m - 1] : null;
    const DYN = { sitelink: SLM ? `${SLM} 2026` : null, yoy: YE ? `Jan–${YE}` : null, outyoy: OE ? `Jan–${OE}` : null, availyoy: NET && endOf(NET.avail26) ? `Jan 2025 – ${endOf(NET.avail26)} 2026` : null, lsyoy: NET && endOf(NET.ls26) ? `Jan 2025 – ${endOf(NET.ls26)} 2026` : null,
      cutscatter: LAST ? `2025 and Jan–${LAST.trim().slice(0, 3)} 2026, by month` : null, mixbar: TM && TM.labels.length ? `${TM.labels[TM.labels.length - 1]} 2026` : null };
    if (ATTR_IDS.includes(id) && window.__attrPer) { h.textContent = RT[id] + ' · ' + window.__attrPer[((window.__attrMode || {})[id]) === 'last' ? 'last' : 'ytd']; return; }
    const per = ((id === 'hourarea' || id === 'cities') && LAST ? LAST.trim() : '') || DYN[id] || FIXED_RANGE[id] || (NEED_RANGE.includes(id) && window.__rng ? window.__rng + (SITE_MONTHS.includes(id) ? ' · site-months' : '') : '');
    h.textContent = RT[id] + (per ? ' · ' + per : '');
  });
}

function msg(title, text) {
  document.getElementById('view').innerHTML = '<article class="card"><h2>' + title + '</h2><p class="why">' + text + '</p></article>';
}

function show() {
  /* One page = one dashboard: the key comes from the URL (/dashboards/<key>/), the #hash is only a fallback. */
  const k = window.__KEY || (location.hash || '#complaints').slice(1);
  document.querySelectorAll('#tabs a').forEach(a => { const on = a.dataset.k === k; a.classList.toggle('on', on); a.setAttribute('aria-current', on ? 'page' : 'false'); });
  if (window.AK) AK.destroy();
  const bar = document.getElementById('dsbar');
  try {
    if (QKEYS.includes(k)) {                                 /* CRR / CRS / L-3 TAT dashboards */
      bar.style.display = 'none';
      document.title = k.toUpperCase() + ' · RCTO Central Performance Hub';
      if (!QDATA) { msg('No CRR / CRS / TAT data yet', 'Run: python manage.py load_rcto Central-RCTO.xlsx'); return; }
      QUALITY.render(k, QDATA);
      window.scrollTo(0, 0);
      return;
    }
    const key = VIEWS[k] ? k : 'complaints';
    const v = VIEWS[key];
    /* the Fiber Cuts page draws from the same data block as Customer Complaints; OFC cuts do not change with the
       CPM / CRR / CRS / TAT switch, so that page always uses the main data and shows no switch */
    const dk = DATA_KEY[key] || key;
    const S = key === 'fiber' ? DATA : sourceFor(dk);
    if (!S[dk]) { bar.style.display = 'none'; msg('No data for this dashboard', 'Run: python manage.py load_data, then reload this page.'); return; }
    const lab = S[dk].labels;
    if (key === 'fiber') bar.style.display = 'none'; else setBar(dk);
    const span = `${MONTHS_FULL[lab[0]]} to ${MONTHS_FULL[lab[lab.length - 1]]} 2026`;
    window.__rng = `${lab[0]}–${lab[lab.length - 1]} 2026`;
    document.getElementById('h1').innerHTML = v.h1 + (S !== DATA ? ' · ' + SET_NAMES[window.__set] : '');
    document.getElementById('periodLbl').textContent = lab[0] + '–' + lab[lab.length - 1] + ' 2026';
    document.getElementById('sub').innerHTML = v.sub.replace('January to October 2026', span);
    document.getElementById('view').innerHTML = v.body;
    document.title = v.h1.replace(/&amp;/g, '&') + ' · RCTO Central Performance Hub';
    const C = initCharts({ theme: THEME, data: S[dk] });
    const hk = document.getElementById('hero-kpis'); if (hk) hk.classList.toggle('xl', key === 'complaints' || key === 'fiber' || key === 'fops');   /* bigger card names on this page */
    pages[key](C);
    retitle();
    window.scrollTo(0, 0);
  } catch (e) {                                              /* never leave a blank page: say what went wrong */
    console.error(e);
    msg('This dashboard could not be drawn', String(e && e.message || e));
  }
}
window.addEventListener('hashchange', show);
show();