/* Router: one dashboard per hash (#complaints, #fops, #drivers, #scorecard, #crr, #crs, #tat). */
const MONTHS_FULL = { Jan: 'January', Feb: 'February', Mar: 'March', Apr: 'April', May: 'May', Jun: 'June', Jul: 'July',
  Aug: 'August', Sep: 'September', Oct: 'October', Nov: 'November', Dec: 'December' };

/* Plain-English headings for the original charts (chart id -> heading), so every chart explains itself. */
const RETITLE = {
  combo: 'Complaints and fiber cuts, month by month', scatter: 'Fiber cuts and outage minutes, month by month', minis: 'Complaints vs fiber cuts in each sub-region',
  linkr: 'Which fiber type moves with complaints?', yoy: 'Fiber cuts per month: 2025 vs 2026', mix: 'Complaints per month by type',
  donut: 'Share of complaints handled by each FOPs team', heat: 'Complaints per FOPs team in each month', lines: 'Each FOPs team’s complaints, month by month',
  mixbar: 'What each FOPs team’s complaints are about', cities: 'Cities with the most complaints', hourarea: 'At what time of day complaints arrive',
  matrix: 'Complaints, availability, load shedding and fiber cuts, team by team', mline: 'One measure, all teams, month by month',
  rtable: 'Does each measure move with complaints? (by team)', bubble: 'More load shedding → lower availability → more complaints',
  avbars: 'Complaints at sites with low vs high availability', lsbars: 'Complaints at sites with little vs much load shedding', grid2d: 'Availability and load shedding together: which mix hurts most',
  availyoy: 'Network availability, month by month', lsyoy: 'Load shedding, month by month', outyoy: 'Outage minutes, month by month: 2025 vs 2026', cutscatter: 'Do fiber cuts pull network availability down?',
  ntable: 'Fiber cuts vs network, by team', grpbars: 'Complaints by site group', bbbars: 'Complaints by power-backup type', chrbars: 'Number of complaints at chronic below-target sites vs other sites',
  dgbars: 'Customer complaints by DG status', gridrank: 'Grids with the most complaints',
};
const QKEYS = ['crr', 'crs', 'tat'];

/* Complaints & Fiber can run on four data sets: CPM complaints (default) or the CRR / CRS / L-3 TAT tickets.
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
/* the report month, e.g. 'Nov' (monthly_update/sources.json) */
const NOW3 = (window.DATA_NOW || 'Nov-26').slice(0, 3);
/* charts that compare 2025 with 2026: fixed period */
const FIXED_RANGE = { availyoy: 'Jan 2025 – Oct 2026', lsyoy: 'Jan 2025 – Oct 2026', outyoy: `Jan 2025 – ${NOW3} 2026`, cutscatter: '2025 and Jan–Oct 2026, by month' };
const SITE_MONTHS = [];   /* 'site-months' tag dropped from the load-shedding card: it now reads per 100 sites */
/* site-attribute charts show plain complaint counts: Jan..latest month or the latest month (switch on the card) */
const ATTR_IDS = ['avbars', 'lsbars', 'grid2d', 'grpbars', 'bbbars', 'chrbars', 'dgbars', 'gridrank'];
const RETITLE_GEO = { donut: 'Share of complaints in each sub-region', heat: 'Complaints per sub-region in each month' };
function retitle() {
  Object.keys(RETITLE).forEach(id => {
    const el = document.getElementById(id), h = el && el.closest('.card') && el.closest('.card').querySelector('h2');
    if (!h) return;
    const LAST = (window.__rng || '').split('–')[1];   /* e.g. 'Oct 2026' */
    /* complaints-only charts that run to the last complaint month (Nov) */
    const CXL = window.DATA && DATA.complaints && DATA.complaints.cx && DATA.complaints.cx.labels;
    const GT = (window.__grpMode || {})[id] === 'geo' && RETITLE_GEO[id];   /* FOPs / Sub-region switch on the card */
    if (GT) { h.textContent = GT + (window.__rng ? ' · ' + (CXL && /^Jan–\w+ 2026$/.test(window.__rng) && CXL.length > (DATA.complaints.labels || []).length ? 'Jan–' + CXL[CXL.length - 1] + ' 2026' : window.__rng) : ''); return; }
    if (['minis', 'donut', 'heat'].includes(id) && CXL && window.__rng && /^Jan–\w+ 2026$/.test(window.__rng) && CXL.length > (DATA.complaints.labels || []).length) { h.textContent = RETITLE[id] + ' · Jan–' + CXL[CXL.length - 1] + ' 2026'; return; }
    /* availability / load shedding 2025 vs 2026: to the last month with data; type mix per team: the latest month */
    const NET = window.DATA && DATA.drivers && DATA.drivers.net, MI = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const endOf = a => { a = a || []; for (let i = a.length - 1; i >= 0; i--) if (a[i] != null) return MI[i]; return null; };
    const SF = sourceFor('fops'), TM = SF && SF.fops && SF.fops.team_mix_m;   /* the set on screen (CPM / CRR / CRS / TAT) */
    /* fiber cuts 2025 vs 2026: Jan to the last 2026 month (Jan–Nov) */
    const YO = window.DATA && DATA.complaints && DATA.complaints.yoy, YE = YO && endOf(YO.partial_month ? YO.y2026.slice(0, YO.partial_month - 1) : YO.y2026);
    const DYN = { yoy: YE ? `Jan–${YE}` : null, availyoy: NET && endOf(NET.avail26) ? `Jan 2025 – ${endOf(NET.avail26)} 2026` : null, lsyoy: NET && endOf(NET.ls26) ? `Jan 2025 – ${endOf(NET.ls26)} 2026` : null,
      cutscatter: LAST ? `2025 and Jan–${LAST.trim().slice(0, 3)} 2026, by month` : null, mixbar: TM && TM.labels.length ? `${TM.labels[TM.labels.length - 1]} 2026` : null };
    if (ATTR_IDS.includes(id) && window.__attrPer) { h.textContent = RETITLE[id] + ' · ' + window.__attrPer[((window.__attrMode || {})[id]) === 'last' ? 'last' : 'ytd']; return; }
    const per = ((id === 'hourarea' || id === 'cities') && LAST ? LAST.trim() : '') || DYN[id] || FIXED_RANGE[id] || (NEED_RANGE.includes(id) && window.__rng ? window.__rng + (SITE_MONTHS.includes(id) ? ' · site-months' : '') : '');
    h.textContent = RETITLE[id] + (per ? ' · ' + per : '');
  });
}

/* One naming and date style for the whole Customer Complaints module (titles, badges, legends, KPI cards, tooltips):
   "Fiber cuts" (never "OFC cuts"), one month "Nov-26", a range "Jan–Nov 26", a change "Oct → Nov-26", " · " between title parts. */
const MO_ = 'Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec';
const RX = {
  cutCap: /(^|[>·:(]\s*|\n\s*)OFC (cuts?)\b/g, cut: /\bOFC (cuts?)\b/g, CUT: /\bOFC (CUTS?)\b/g,
  range: new RegExp(`\\b(${MO_})\\s?[–-]\\s?(${MO_}) 20(\\d\\d)\\b`, 'g'),
  one: new RegExp(`\\b(${MO_}) 20(\\d\\d)\\b`, 'g'),
  arrow: new RegExp(`\\b(${MO_}) → (${MO_})\\b(?![- ]?\\d)`, 'g'),
  bare: new RegExp(`\\b(${MO_})–(${MO_})\\b(?![- ]?\\d)`, 'g'),
};
function normText(s, title) {
  let t = s.replace(RX.cutCap, '$1Fiber $2').replace(RX.cut, 'fiber $1').replace(RX.CUT, 'FIBER $1')
    .replace(RX.range, '$1–$2 $3').replace(RX.one, '$1-$2');
  if (title) {
    t = t.replace(/, month by month/g, ' · month by month').replace(/: (?=\S)/g, ' · ').replace(RX.arrow, '$1 → $2-26');
    if (!/\b2025\b|-25\b/.test(t)) t = t.replace(RX.bare, '$1–$2 26');   /* a range without its year is a 2026 range */
  }
  return t;
}
function normNode(root) {
  if (!root) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => (n.parentNode && n.parentNode.closest && n.parentNode.closest('svg,script,style') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const title = !!n.parentNode.closest('h1,h2,.badge');
    const v = normText(n.nodeValue, title);
    if (v !== n.nodeValue) n.nodeValue = v;
  }
}
const NORM_ROOTS = ['view', 'hero-kpis', 'tip', 'h1', 'periodLbl'];
function normAll() { NORM_ROOTS.forEach(id => normNode(document.getElementById(id))); if (document.title) document.title = normText(document.title, true); }
let normQ = 0;
const normObs = new MutationObserver(() => { if (!normQ) normQ = requestAnimationFrame(() => { normQ = 0; normAll(); }); });
function watchNorm() { NORM_ROOTS.forEach(id => { const el = document.getElementById(id); if (el && !el.__norm) { el.__norm = 1; normObs.observe(el, { childList: true, subtree: true, characterData: true }); } }); }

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
    const S = sourceFor(key);
    if (!S[key]) { bar.style.display = 'none'; msg('No data for this dashboard', 'Run: python manage.py load_data, then reload this page.'); return; }
    const lab = S[key].labels;
    setBar(key);
    const span = `${MONTHS_FULL[lab[0]]} to ${MONTHS_FULL[lab[lab.length - 1]]} 2026`;
    window.__rng = `${lab[0]}–${lab[lab.length - 1]} 2026`;
    document.getElementById('h1').innerHTML = v.h1 + (S !== DATA ? ' · ' + SET_NAMES[window.__set] : '');
    document.getElementById('periodLbl').textContent = lab[0] + '–' + lab[lab.length - 1] + ' 2026';
    document.getElementById('sub').innerHTML = v.sub.replace('January to October 2026', span).replace('January to November 2026', `January to ${MONTHS_FULL[NOW3]} 2026`);
    document.getElementById('view').innerHTML = v.body;
    document.title = v.h1.replace(/&amp;/g, '&') + ' · RCTO Central Performance Hub';
    const C = initCharts({ theme: THEME, data: S[key] });
    const hk = document.getElementById('hero-kpis'); if (hk) hk.classList.toggle('xl', key === 'complaints' || key === 'fops');   /* bigger card names on this page */
    pages[key](C);
    retitle();
    normAll(); watchNorm();
    window.scrollTo(0, 0);
  } catch (e) {                                              /* never leave a blank page: say what went wrong */
    console.error(e);
    msg('This dashboard could not be drawn', String(e && e.message || e));
  }
}
window.addEventListener('hashchange', show);
show();