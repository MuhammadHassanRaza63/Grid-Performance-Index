/* CTR Savings tab of /cross/: Cost to Revenue saving activities (V11.7), built in the browser from
   cross_analysis/data/ctr.json (one row per closed activity, "CTR Master" sheet).
   Four views share one set of filters: Overview · Before & After · Insights · Sub-regions.
   Every number is a sum / count / ratio / median of the rows left by the filters. */
(function () {
  'use strict';
  let DATA = null, loading = null, CV = 'ov';
  const F = { main: 'All', init: 'All', act: 'All', reg: 'All', ten: 'All' };
  const charts = [];
  const RATE = { u: 60, f: 360 };
  const PERF = { 'Higher Performance': 'p', 'Average Performance': 'a', 'Underperformance': 'l' };
  const REGS = ['Central-1', 'Central-2', 'Central-3', 'Central-4', 'Central-5', 'Central-6'];
  const REGC = { 'Central-1': '#2F6BFF', 'Central-2': '#00B8A9', 'Central-3': '#FFB020', 'Central-4': '#8B5CF6', 'Central-5': '#F0558A', 'Central-6': '#64748B' };
  const MAINS = ['Availability & Revenue Improvement', 'OPEX Savings', 'Revenue Improvement'];
  const MAINC = ['#0D9488', '#EA580C', '#2563EB'];
  const MAINS_SHORT = { 'Availability & Revenue Improvement': 'Availability & Revenue', 'OPEX Savings': 'OPEX Savings', 'Revenue Improvement': 'Revenue Improvement' };
  const BANDS = ['Low Rev', 'Bronze', 'Silver', 'Gold', 'Platinum', 'Platinum+'];
  const MON12 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const COL = { g: '#16A34A', a: '#F59E0B', l: '#E11D48', el: '#2563EB', fu: '#EA580C', rv: '#16A34A' };
  const VIEWS = [['ov', 'Overview'], ['ba', 'Before & After'], ['mi', 'Insights'], ['sr', 'Sub-regions']];

  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const css = v => getComputedStyle(document.querySelector('.ctr') || document.documentElement).getPropertyValue(v).trim();
  const dark = () => document.documentElement.getAttribute('data-theme') === 'dark';
  const vals = () => window.__vals !== false;
  const sum = (a, k) => a.reduce((s, r) => s + (+(typeof k === 'function' ? k(r) : r[k]) || 0), 0);
  const M = v => v / 1e6;
  const fM = (v, d = 2) => (v == null || !isFinite(v) ? '–' : M(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }));
  const fI = v => (v == null || !isFinite(v) ? '–' : Math.round(v).toLocaleString('en-US'));
  const pc = (v, d = 1) => (v == null || !isFinite(v) ? '–' : (v >= 0 ? '+' : '') + (v * 100).toFixed(d) + '%');
  const ratio = (a, b) => (b ? a / b - 1 : null);
  const median = a => { const s = a.filter(v => v != null && isFinite(v)).sort((x, y) => x - y); if (!s.length) return null; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const trunc = (s, n) => (String(s).length > n ? String(s).slice(0, n - 1) + '…' : String(s));
  const card = (cls, title, body, badge) => `<article class="card ${cls}"><div class="head"><div><h2>${title}</h2></div>${badge ? `<span class="badge ${badge[1] || 'neutral'}">${badge[0]}</span>` : ''}</div>${body}</article>`;
  const legend = items => `<div class="legend">${items.map(i => `<span><i style="background:${i[1]}"></i>${i[0]}</span>`).join('')}</div>`;
  /* fuel KPI history is litres per calendar month; the workbook compares it on a 30-day basis (Dash Calc row 4) */
  const FUEL30 = [];

  /* ---------------- filters ---------------- */
  function pick(level) {
    const L = ['main', 'init', 'act'], upto = L.indexOf(level);
    return DATA.rows.filter(r => (F.reg === 'All' || r.reg === F.reg) && (F.ten === 'All' || r.ten === F.ten)
      && L.every((k, i) => i > upto || F[k] === 'All' || r[k] === F[k]));
  }
  const all = () => pick('act');
  const noReg = () => DATA.rows.filter(r => (F.ten === 'All' || r.ten === F.ten) && ['main', 'init', 'act'].every(k => F[k] === 'All' || r[k] === F[k]));
  function options(key) {
    const L = ['main', 'init', 'act'], i = L.indexOf(key);
    const base = DATA.rows.filter(r => i < 0 ? true : L.slice(0, i).every(k => F[k] === 'All' || r[k] === F[k]));
    return ['All', ...[...new Set(base.map(r => r[key]).filter(Boolean))].sort()];
  }
  const fixCascade = () => ['init', 'act'].forEach(k => { if (F[k] !== 'All' && !options(k).includes(F[k])) F[k] = 'All'; });

  /* ---------------- aggregates ---------------- */
  function monthlyByType(rows) {
    const n = DATA.months.length, u = new Array(n).fill(0), f = new Array(n).fill(0), v = new Array(n).fill(0);
    rows.forEach(r => { for (let i = 0; i < n; i++) { if (r.pu) u[i] += r.pu[i] || 0; if (r.pf) f[i] += r.pf[i] || 0; if (r.pr) v[i] += r.pr[i] || 0; } });
    return { u, f, v, t: u.map((x, i) => x + f[i] + v[i]) };
  }
  function agg(rows) {
    const n = rows.length, rated = sum(rows, 'rated'), U = rows.filter(r => r.uq);
    const both = (X, ...ks) => X.filter(r => ks.every(k => r[k] != null && r[k] !== 0));
    const cost = (r, u, f) => (r[u] || 0) * RATE.u + (r[f] || 0) * RATE.f;
    const mt = monthlyByType(rows), closed = new Array(DATA.months.length).fill(0);
    rows.forEach(r => { if (r.m != null) closed[r.m]++; });
    const perf = { p: 0, a: 0, l: 0 }; rows.forEach(r => { const k = PERF[r.perf]; if (k) perf[k]++; });
    const rLM = both(rows, 'rlm', 'rpm'), rLY = both(rows, 'rlm', 'rly');
    const cLM = rows.filter(r => (r.ulm || r.flm) && (r.upm || r.fpm)), cLY = rows.filter(r => (r.ulm || r.flm) && (r.uly || r.fly));
    const cell = both(U, 'cp', 'cr'), dat = both(U, 'dp', 'dr'), voi = both(U, 'vp', 'vr'), rev = both(U, 'rp', 'rr');
    const c97 = U.filter(r => r.kpi === 'Cell availability %');
    return {
      n, rated, waiting: n - rated, uniq: U.length, mt, closed, perf,
      tn: sum(rows, 'tn'), tg: sum(rows, 'tg'), sn: sum(rows, 'sn'), sg: sum(rows, 'sg'),
      revLM: ratio(sum(rLM, 'rlm'), sum(rLM, 'rpm')), revLY: ratio(sum(rLY, 'rlm'), sum(rLY, 'rly')),
      costLM: ratio(sum(cLM, r => cost(r, 'ulm', 'flm')), sum(cLM, r => cost(r, 'upm', 'fpm'))),
      costLY: ratio(sum(cLY, r => cost(r, 'ulm', 'flm')), sum(cLY, r => cost(r, 'uly', 'fly'))),
      cellChg: cell.length ? sum(cell, r => r.cr - r.cp) / cell.length : null,
      dataChg: ratio(sum(dat, 'dr'), sum(dat, 'dp')), voiceChg: ratio(sum(voi, 'vr'), sum(voi, 'vp')), revChg: ratio(sum(rev, 'rr'), sum(rev, 'rp')),
      c97b: c97.length ? sum(c97, 'c97b') / c97.length : null, c97r: c97.length ? sum(c97, 'c97r') / c97.length : null,
    };
  }
  let FUEL_ACTS = null;
  function cats(rows) {
    FUEL_ACTS = FUEL_ACTS || new Set(DATA.rows.filter(r => r.fg).map(r => r.act));
    const by = k => { const m = {}; rows.forEach(r => { if (r[k]) m[r.act] = (m[r.act] || 0) + r[k]; }); return Object.entries(m).sort((a, b) => b[1] - a[1]); };
    return {
      el: { n: rows.filter(r => r.kpi === 'Units kWh').length, kwh: sum(rows, 'ug') / RATE.u, g: sum(rows, 'ug'), net: sum(rows, 'un'), by: by('ug') },
      fu: { n: rows.filter(r => r.kpi === 'Fuel litres' || FUEL_ACTS.has(r.act)).length, l: sum(rows, 'fg') / RATE.f, g: sum(rows, 'fg'), net: sum(rows, 'fn'), by: by('fg') },
      rv: { n: rows.filter(r => r.kpi === 'Revenue PKR' || r.kpi === 'Cell availability %').length, g: sum(rows, 'rg'), net: sum(rows, 'rn'), by: by('rg') },
    };
  }
  function kpiLine(rows) {
    const fam = rows.some(r => r.kpi === 'Revenue PKR' || r.kpi === 'Cell availability %') ? 'r' : rows.some(r => r.kpi === 'Units kWh') ? 'u' : rows.some(r => r.kpi === 'Fuel litres') ? 'f' : 'r';
    const pre = { r: 'rp', u: 'up', f: 'fp' }[fam], ser = { r: 'sr', u: 'su', f: 'sf' }[fam];
    const X = rows.filter(r => r[ser] && r[pre] > 0 && (fam === 'r' ? (r.kpi === 'Revenue PKR' || r.kpi === 'Cell availability %') : r.kpi === (fam === 'u' ? 'Units kWh' : 'Fuel litres')));
    const line = DATA.months.map((_, i) => {
      let a = 0, b = 0; X.forEach(r => { const v = r[ser][i]; if (v != null) { a += v * (fam === 'f' ? FUEL30[i] : 1); b += r[pre]; } });
      if (!b) return null; const c = a / b - 1; return +((fam === 'r' ? c : -c) * 100).toFixed(2);
    });
    return { line, name: fam === 'r' ? 'Revenue vs before' : fam === 'u' ? 'Electricity saving vs before' : 'Fuel saving vs before' };
  }
  function gauge(rows) {
    const k = rows[0].kpi, ev = rows.filter(r => r.perf), cellK = k === 'Cell availability %';
    let v;
    if (cellK) { const c = ev.filter(r => r.cr != null); v = c.length ? sum(c, 'cr') / c.length : null; }
    else {
      const [p, q] = { 'Units kWh': ['up', 'ur'], 'Fuel litres': ['fp', 'fr'], 'Revenue PKR': ['rp', 'rr'] }[k] || ['rp', 'rr'];
      const x = ev.filter(r => r[p] && r[q] != null), c = ratio(sum(x, q), sum(x, p));
      v = c == null ? null : (k === 'Units kWh' || k === 'Fuel litres' ? -c : c);
    }
    const st = v == null ? 'n/a' : cellK ? (v >= 97 ? 'Performing' : v >= 95 ? 'Average' : 'Low') : (v >= .10 ? 'Performing' : v >= .03 ? 'Average' : 'Low');
    const perf = { p: 0, a: 0, l: 0 }; rows.forEach(r => { const q = PERF[r.perf]; if (q) perf[q]++; });
    return { act: rows[0].act, init: rows[0].init, kpi: k, cellK, v, st, ev: ev.length, perf, tg: sum(rows, 'tg'), tn: sum(rows, 'tn'),
      pct: v == null ? 0 : cellK ? Math.max(0, Math.min(100, (v - 90) * 10)) : Math.max(0, Math.min(100, (v * 100 + 10) / 40 * 100)) };
  }
  /* KPI before / after the fix date: sites used in the KPI views of the workbook (each site once) */
  const KV = [
    { k: 'cell', n: 'Cell availability', u: '%', f: 'kc', p: 'cp', q: 'cr', po: 'cpo', s: 'sc', x: 'xc', col: '#14B870', pts: true },
    { k: 'data', n: 'Data traffic', u: 'GB', f: 'kd', p: 'dp', q: 'dr', po: 'dpo', s: 'sd', x: 'xd', col: '#2563EB' },
    { k: 'voice', n: 'Voice traffic', u: 'Erl', f: 'kv', p: 'vp', q: 'vr', po: 'vpo', s: 'sv', x: 'xv', col: '#8B5CF6' },
    { k: 'rev', n: 'Revenue', u: 'PKR', f: 'kr2', p: 'rp', q: 'rr', po: 'rpo', s: 'sr', x: 'xr', col: '#0D9488' },
    { k: 'units', n: 'Electricity', u: 'kWh', f: 'ku', p: 'up', q: 'ur', po: 'upo', s: 'su', x: 'xu', col: '#CA8A04', low: true },
    { k: 'fuel', n: 'Fuel', u: 'litres', f: 'kf', p: 'fp', q: 'fr', po: 'fpo', s: 'sf', x: 'xf', col: '#EA580C', low: true },
  ];
  const OFFS = [-6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6];
  function kvStats(rows, K) {
    const X = rows.filter(r => r[K.f] && r[K.p] != null && r[K.q] != null), n = X.length;
    if (!n) return { K, n: 0 };
    const b = sum(X, K.p) / n, a = sum(X, K.q) / n, po = sum(X, K.po) / n;
    const line = OFFS.map(k => {
      let A = 0, B = 0, c = 0;
      X.forEach(r => { const s = r[K.s]; if (!s || !r[K.x]) return; const i = r[K.x] - 1 + k; if (i >= 0 && i < s.length && s[i] != null) { A += s[i] * (K.k === 'fuel' ? FUEL30[i] : 1); B += r[K.p]; c++; } });
      return c >= 20 && B ? +((A / B - 1) * 100).toFixed(2) : null;
    });
    const chg = K.pts ? a - b : a / b - 1;
    return { K, n, b, a, po, line, chg, good: K.low ? chg <= 0 : chg >= 0, pts: X.map(r => [r[K.p], r[K.q]]) };
  }

  /* ---------------- ApexCharts ---------------- */
  function base(h, type) {
    return {
      chart: { type, height: h, fontFamily: css('--font') || 'inherit', foreColor: css('--muted') || '#64748B', toolbar: { show: false }, background: 'transparent',
        animations: { enabled: true, easing: 'easeinout', speed: 600 }, zoom: { enabled: false }, parentHeightOffset: 0 },
      theme: { mode: dark() ? 'dark' : 'light' },
      grid: { borderColor: dark() ? 'rgba(255,255,255,.07)' : 'rgba(20,70,30,.08)', strokeDashArray: 3, padding: { left: 6, right: 8, top: -6 } },
      legend: { fontWeight: 700, fontSize: '12px', markers: { width: 9, height: 9, radius: 9 } }, tooltip: { theme: dark() ? 'dark' : 'light' }, dataLabels: { enabled: false },
      states: { hover: { filter: { type: 'lighten', value: .06 } } },
    };
  }
  const merge = (h, type, o) => { const b = base(h, type); return Object.assign(b, o, { chart: Object.assign(b.chart, o.chart || {}), grid: Object.assign(b.grid, o.grid || {}) }); };
  function draw(id, opt) {
    const el = document.getElementById(id); if (!el || !window.ApexCharts) return;
    const ch = new ApexCharts(el, opt); ch.render(); charts.push(ch);
  }
  const ink = () => css('--ink') || (dark() ? '#E8F2EA' : '#0F172A');
  /* value labels above each point of a line (point annotations: they stay above the point whatever the bars do) */
  const ptLab = (cats, v, fmt, color, yi) => (vals() ? cats.map((x, i) => (v[i] == null ? null : { x, y: v[i], yAxisIndex: yi || 0, marker: { size: 0 },
    label: { text: fmt(v[i]), borderWidth: 0, offsetY: -6, style: { background: 'transparent', color, fontSize: '10.5px', fontWeight: 800 } } })).filter(Boolean) : []);
  function q3Oct(labels) {
    const has = l => labels.includes(l);
    return { xaxis: [
      ...(has('Jul-26') && has('Sep-26') ? [{ x: 'Jul-26', x2: 'Sep-26', fillColor: '#8B5CF6', opacity: .08, label: { text: 'Q3', borderWidth: 0, style: { background: 'transparent', color: '#8B5CF6', fontWeight: 800 } } }] : []),
      ...(has('Oct-26') ? [{ x: 'Oct-26', x2: 'Oct-26', fillColor: '#00B8A9', opacity: .12, borderColor: '#00B8A9', label: { text: 'Oct', borderWidth: 0, style: { background: 'transparent', color: '#00B8A9', fontWeight: 800 } } }] : []),
    ] };
  }
  function hbar(id, items, o = {}) {      /* items: [label, value, color?] */
    if (!items.length) { const e = document.getElementById(id); if (e) e.innerHTML = '<div class="empty-note">Nothing in this selection</div>'; return; }
    const vs = items.map(e => +e[1]), hi = Math.max(0, ...vs), lo = Math.min(0, ...vs), span = (hi - lo) || 1;
    draw(id, merge(o.h || Math.max(120, items.length * 30 + 30), 'bar', {
      series: [{ name: o.name || 'Value', data: items.map(e => +(+e[1]).toFixed(o.d == null ? 2 : o.d)) }],
      xaxis: { categories: items.map(e => trunc(e[0], o.cut || 30)), min: lo ? lo - span * .22 : 0, max: hi + span * .26, labels: { show: false }, axisBorder: { show: false }, axisTicks: { show: false } },
      yaxis: { labels: { style: { fontSize: '12px', fontWeight: 700 }, maxWidth: o.lw || 190 } },
      plotOptions: { bar: { horizontal: true, borderRadius: 5, borderRadiusApplication: 'end', barHeight: '64%', distributed: true, dataLabels: { position: 'top' } } },
      colors: items.map(e => e[2] || o.color || COL.el), legend: { show: false },
      fill: { type: 'gradient', gradient: { shade: 'light', type: 'horizontal', opacityFrom: .7, opacityTo: 1 } },
      dataLabels: { enabled: vals(), formatter: o.fmt || (v => v), textAnchor: 'start', offsetX: 8, style: { fontSize: '11.5px', fontWeight: 800, colors: [ink()] }, background: { enabled: false } },
      grid: { show: false, padding: { top: -18, bottom: -8, left: 0, right: o.pr || 16 } },
      tooltip: { y: { formatter: o.fmt || (v => v), title: { formatter: () => '' } } },
    }));
  }

  /* ---------------- hero cards ---------------- */
  function heroCards(C, a) {
    const from = 10, lab = DATA.months.slice(from);
    const cum = []; a.mt.t.reduce((s, v, i) => { s += v; if (i >= from) cum.push(+M(s).toFixed(2)); return s; }, 0);
    C.kpis([
      { l: 'Activities closed', v: fI(a.n), tone: 't-blue',
        spark: a.closed.slice(from), sparkLabels: lab, sparkName: 'Closed in month', sparkColor: '#2563EB', sparkFmt: fI },
      { l: 'Net saved per month', v: fM(a.tn), unit: 'PKR M', sub: `Gross ${fM(a.tg, 1)} M`, tone: 't-green', sparkColor: '#16A34A', progress: a.tg ? a.tn / a.tg * 100 : null },
      { l: 'Net realised so far', v: fM(a.sn, 1), unit: 'PKR M', sub: `Gross ${fI(M(a.sg))} M`, tone: 't-teal',
        spark: cum, sparkLabels: lab, sparkName: 'Gross realised, running total (PKR M)', sparkColor: '#0D9488', sparkFmt: v => v.toFixed(1) },
      { l: 'Net per year', v: fI(M(a.tn * 12)), unit: 'PKR M', sub: `Gross ${fI(M(a.tg * 12))} M`, tone: 't-mint', sparkColor: '#059669', progress: a.tg ? a.tn / a.tg * 100 : null },
      { l: 'Unique closed sites', v: fI(a.uniq), sub: `${a.uniq ? (a.n / a.uniq).toFixed(2) : '–'} activities / site`, tone: 't-gold', sparkColor: '#CA8A04' },
      { l: 'Net per site / month', v: fI(a.uniq ? a.tn / a.uniq : null), unit: 'PKR', sub: `Gross ${fI(a.uniq ? a.tg / a.uniq : null)}`, tone: 't-coral', sparkColor: '#EA580C' },
    ]);
  }

  /* ================= Overview ================= */
  const sec = (t, hint) => `<div class="ctr-sec"><h3>${t}</h3>${hint ? `<span>${hint}</span>` : ''}</div>`;
  function rankList(by) {   /* by: [activity, gross PKR per month], biggest first */
    const top = by.slice(0, 5), max = Math.max(1, ...top.map(e => Math.abs(e[1])));
    if (!top.length) return '<div class="empty-note">Nothing in this selection</div>';
    return `<ol class="ctr-rank">${top.map((e, i) => `<li class="${e[1] < 0 ? 'neg' : ''}" title="${esc(e[0])}"><i>${i + 1}</i><span>${esc(e[0])}</span><b>${M(e[1]).toFixed(2)} M</b><u><s style="width:${Math.max(2, Math.abs(e[1]) / max * 100)}%"></s></u></li>`).join('')}</ol>`;
  }
  function ovHtml(rows, a, acts) {
    const c = cats(rows), p = a.perf;
    const big = (v, u, x) => `<div class="ctr-big"><b>${v}</b><span>${u}</span>${x ? `<em>${x}</em>` : ''}</div>`;
    return `
    ${sec('Where the saving comes from', 'top 5 activities, gross PKR per month')}
    <section class="grid">
      ${card('c4 ctr-cat el', 'Electricity saved', big(fI(c.el.kwh), 'kWh / month', 'PKR ' + fM(c.el.g) + ' M')  + rankList(c.el.by), [fI(c.el.n) + ' activities'])}
      ${card('c4 ctr-cat fu', 'Fuel saved', big(fI(c.fu.l), 'litres / month', 'PKR ' + fM(c.fu.g) + ' M')  + rankList(c.fu.by), [fI(c.fu.n) + ' activities'])}
      ${card('c4 ctr-cat rev', 'Revenue improved', big(fM(c.rv.g), 'PKR M / month', fI(M(c.rv.g * 12)) + ' M / year')  + rankList(c.rv.by), [fI(c.rv.n) + ' activities'])}
    </section>
    ${sec('Monthly performance')}
    <section class="grid">
      ${card('c8', 'Saving achieved each month (PKR M)', '<div class="chart" id="ctr-mon"></div>')}
      ${card('c4', 'Performance of rated activities', '<div class="chart" id="ctr-perf"></div>' + legend([['Performing ' + fI(p.p), COL.g], ['Average ' + fI(p.a), COL.a], ['Low ' + fI(p.l), COL.l]]))}
    </section>
    <section class="grid">
      ${card('c6', 'Closed per month and KPI vs before', '<div class="chart" id="ctr-combo"></div>')}
      ${card('c3', 'Revenue and cost change', '<div class="chart" id="ctr-chg"></div>')}
      ${card('c3', 'KPI change after the fix', '<div class="chart" id="ctr-kpi"></div>', a.c97b != null ? [`97%+ sites ${Math.round(a.c97b * 100)}% → ${Math.round(a.c97r * 100)}%`, 'green'] : null)}
    </section>
    ${sec('Activity health', 'click a gauge to filter the page')}
    <section class="grid">
      ${card('c12', 'Activity speedometers', legend([['Performing', COL.g], ['Average', COL.a], ['Low', COL.l]]) + gaugesHtml(acts), ['click to filter'])}
    </section>`;
  }
  function ovDraw(rows, a, acts) {
    const c = cats(rows);

    const from = 10, lab = DATA.months.slice(from), mm = arr => arr.slice(from).map(v => +M(v).toFixed(2));
    draw('ctr-mon', merge(300, 'bar', {
      chart: { stacked: true },
      series: [{ name: 'Electricity', type: 'column', data: mm(a.mt.u) }, { name: 'Fuel', type: 'column', data: mm(a.mt.f) }, { name: 'Revenue', type: 'column', data: mm(a.mt.v) },
        { name: 'Total', type: 'line', data: mm(a.mt.t) }],
      colors: [COL.el, COL.fu, '#14B870', dark() ? '#E8F2EA' : '#0F3D22'], stroke: { width: [0, 0, 0, 2.5], curve: 'smooth' },
      plotOptions: { bar: { columnWidth: '56%', borderRadius: 3 } }, markers: { size: [0, 0, 0, 3.5], strokeWidth: 0 },
      xaxis: { categories: lab, labels: { rotate: -90, rotateAlways: true, hideOverlappingLabels: false, trim: false, style: { fontSize: '11px' } }, axisTicks: { show: false } },
      yaxis: (() => { const T = mm(a.mt.t), neg = Math.min(0, ...lab.map((_, i) => Math.min(0, mm(a.mt.u)[i]) + Math.min(0, mm(a.mt.f)[i]) + Math.min(0, mm(a.mt.v)[i]))), hi = Math.max(1, ...T);
        const st = [1, 2, 5, 10, 20, 25, 50, 100].find(x => hi * 1.12 / x <= 6) || 200, lo = neg < 0 ? -Math.ceil(-neg / st) * st : 0, top = Math.ceil(hi * 1.12 / st) * st;
        return { min: lo, max: top, tickAmount: Math.round((top - lo) / st), labels: { formatter: v => v.toFixed(0), style: { fontSize: '11px' } } }; })(),
      annotations: Object.assign(q3Oct(lab), { points: ptLab(lab, mm(a.mt.t), v => v.toFixed(1), dark() ? '#E8F2EA' : '#0F3D22') }), legend: { position: 'top', horizontalAlign: 'left' },
      tooltip: { shared: true, intersect: false, y: { formatter: v => (v == null ? '–' : 'PKR ' + v.toFixed(2) + ' M') } },
    }));
    const p = a.perf;
    draw('ctr-perf', merge(250, 'donut', {
      series: [p.p, p.a, p.l], labels: ['Performing', 'Average', 'Low'], colors: [COL.g, COL.a, COL.l], legend: { show: false },
      stroke: { width: 2, colors: [css('--card') || '#fff'] },
      plotOptions: { pie: { donut: { size: '68%', labels: { show: true, value: { fontSize: '24px', fontWeight: 800, color: ink(), formatter: v => fI(+v) },
        total: { show: true, label: 'rated', fontSize: '12px', color: css('--muted'), formatter: () => fI(p.p + p.a + p.l) } } } } },
      dataLabels: { enabled: vals(), formatter: v => Math.round(v) + '%', style: { fontSize: '12px', fontWeight: 800 }, dropShadow: { enabled: false } },
    }));

    const k = kpiLine(rows), f2 = 9, lab2 = DATA.months.slice(f2);
    draw('ctr-combo', merge(280, 'line', {
      series: [{ name: 'Activities closed', type: 'column', data: a.closed.slice(f2).map(v => v || null) }, { name: k.name, type: 'line', data: k.line.slice(f2) }],
      colors: ['#2563EB', '#16A34A'], stroke: { width: [0, 3], curve: 'smooth' },
      plotOptions: { bar: { columnWidth: '58%', borderRadius: 4 } },
      fill: { type: ['gradient', 'solid'], gradient: { shade: 'light', type: 'vertical', opacityFrom: .95, opacityTo: .5 } }, markers: { size: [0, 3], strokeWidth: 0 },
      dataLabels: { enabled: vals(), enabledOnSeries: [0], formatter: v => (v || ''), offsetY: -6, style: { fontSize: '10px', fontWeight: 800, colors: [dark() ? '#BFDBFE' : '#1E3A8A'] }, background: { enabled: false } },
      xaxis: { categories: lab2, labels: { rotate: -90, rotateAlways: true, hideOverlappingLabels: false, trim: false, style: { fontSize: '11px' } }, axisTicks: { show: false } },
      yaxis: [{ labels: { formatter: v => fI(v), style: { fontSize: '11px' } }, min: 0 },
        { opposite: true, labels: { formatter: v => (v == null ? '' : v.toFixed(0) + '%'), style: { fontSize: '11px' } } }],
      annotations: Object.assign(q3Oct(lab2), { yaxis: [{ y: 0, yAxisIndex: 1, borderColor: '#94A3B8', strokeDashArray: 4 }] }),
      legend: { position: 'top', horizontalAlign: 'left' },
      tooltip: { shared: true, intersect: false, y: [{ formatter: v => (v == null ? '–' : fI(v)) }, { formatter: v => (v == null ? '–' : (v >= 0 ? '+' : '') + v.toFixed(1) + '%') }] },
    }));
    const pv = v => (v == null ? null : +(v * 100).toFixed(1));
    const sg = v => (v == null ? '–' : (v >= 0 ? '+' : '') + v + '%');
    draw('ctr-chg', merge(280, 'bar', {
      series: [{ name: 'Revenue', data: [pv(a.revLM), pv(a.revLY)] }, { name: 'Cost', data: [pv(a.costLM), pv(a.costLY)] }],
      colors: ['#14B870', '#EA580C'], plotOptions: { bar: { columnWidth: '62%', borderRadius: 5, dataLabels: { position: 'top' } } },
      dataLabels: { enabled: vals(), formatter: v => (v == null ? '' : sg(v)), offsetY: -18, style: { fontSize: '11px', fontWeight: 800, colors: [ink()] } },
      xaxis: { categories: ['vs last month', 'vs last year'], axisTicks: { show: false } }, yaxis: { labels: { formatter: v => v.toFixed(0) + '%' } },
      annotations: { yaxis: [{ y: 0, borderColor: '#94A3B8' }] }, legend: { position: 'top' }, tooltip: { y: { formatter: sg } },
    }));
    const kv = [['Cell', a.cellChg == null ? null : +a.cellChg.toFixed(2)], ['Data', pv(a.dataChg)], ['Voice', pv(a.voiceChg)], ['Revenue', pv(a.revChg)]];
    draw('ctr-kpi', merge(280, 'bar', {
      series: [{ name: 'Change', data: kv.map(e => e[1]) }], colors: kv.map(e => (e[1] == null || e[1] >= 0 ? '#14B870' : '#E11D48')),
      plotOptions: { bar: { distributed: true, columnWidth: '58%', borderRadius: 5, dataLabels: { position: 'top' } } }, legend: { show: false },
      dataLabels: { enabled: vals(), formatter: v => (v == null ? '' : sg(v)), offsetY: -18, style: { fontSize: '11px', fontWeight: 800, colors: [ink()] } },
      xaxis: { categories: kv.map(e => e[0]), axisTicks: { show: false } }, yaxis: { labels: { formatter: v => v.toFixed(0) + '%' } },
      annotations: { yaxis: [{ y: 0, borderColor: '#94A3B8' }] },
      tooltip: { y: { formatter: (v, o) => (v == null ? '–' : (v >= 0 ? '+' : '') + v + (o && o.dataPointIndex === 0 ? ' points' : '%')) } },
    }));
    acts.forEach((g, i) => drawGauge('ctr-g-' + i, g));
  }
  function gaugesHtml(list) {
    return `<div class="ctr-gauges">${list.map((g, i) => {
      const col = g.st === 'Performing' ? 'var(--g)' : g.st === 'Average' ? 'var(--a)' : g.st === 'Low' ? 'var(--l)' : '#94A3B8';
      const cls = F.act === g.act ? ' sel' : (F.act !== 'All' ? ' dim' : '');
      const tip = `${g.act} · ${g.init}\n${g.ev} rated: ${g.perf.p} performing, ${g.perf.a} average, ${g.perf.l} low\nGross PKR ${fM(g.tg)} M · net ${fM(g.tn)} M / month`;
      return `<div class="ctr-g${cls}" style="--sc:${col}" data-act="${esc(g.act)}" title="${esc(tip)}">
        <h4>${esc(g.act)}</h4><div class="gch" id="ctr-g-${i}"></div>
        <div class="gf"><span class="st">${g.st}</span><span class="gr">${fI(g.ev)} rated</span></div></div>`; }).join('')}</div>`;
  }
  function drawGauge(id, g) {
    const col = g.st === 'Performing' ? css('--g') : g.st === 'Average' ? css('--a') : g.st === 'Low' ? css('--l') : '#94A3B8';
    draw(id, merge(150, 'radialBar', {
      chart: { sparkline: { enabled: true } }, series: [+g.pct.toFixed(1)], colors: [col],
      plotOptions: { radialBar: { startAngle: -110, endAngle: 110, hollow: { size: '58%' },
        track: { background: dark() ? 'rgba(255,255,255,.08)' : 'rgba(15,23,42,.07)', strokeWidth: '100%', margin: 0 },
        dataLabels: { name: { show: true, offsetY: 18, fontSize: '10.5px', fontWeight: 700, color: css('--muted') },
          value: { offsetY: -18, fontSize: '18px', fontWeight: 800, color: ink(), formatter: () => (g.v == null ? 'n/a' : g.cellK ? g.v.toFixed(2) + '%' : pc(g.v)) } } } },
      labels: [g.cellK ? 'Availability' : g.kpi === 'Units kWh' ? 'Electricity' : g.kpi === 'Fuel litres' ? 'Fuel' : 'Revenue'],
      fill: { type: 'gradient', gradient: { shade: 'dark', type: 'horizontal', gradientToColors: [col], stops: [0, 100], opacityFrom: .75, opacityTo: 1 } },
      stroke: { lineCap: 'round' }, tooltip: { enabled: false },
    }));
  }

  /* ================= Before & After ================= */
  function quarters(t) {
    const q = {}; DATA.months.forEach((m, i) => { const [mo, yy] = m.split('-'); const k = `Q${Math.floor(MON12.indexOf(mo) / 3) + 1}-${yy}`; q[k] = (q[k] || 0) + t[i]; });
    return Object.entries(q).filter(e => e[1]);
  }
  function baHtml(rows, S) {
    const c = cats(rows), opex = c.el.net + c.fu.net, rv = c.rv.net;
    const mini = s => {
      const v = s.n ? (s.K.pts ? (s.chg >= 0 ? '+' : '') + s.chg.toFixed(2) + '%' : pc(s.chg)) : '–';
      return `<div class="ctr-mini"><div class="mh"><span>${s.K.n}</span><b class="${s.n ? (s.good ? 'up' : 'dn') : ''}">${v}</b></div>
        <div class="mchart" id="ctr-fx-${s.K.k}"></div><div class="ms">${fI(s.n)} sites${s.n ? ` · ${kfmt(s.K, s.b)} → ${kfmt(s.K, s.a)} ${s.K.u}` : ''}</div></div>`;
    };
    const mini2 = (s, pre) => `<div class="ctr-mini"><div class="mh"><span>${s.K.n}</span><em>${s.K.u}</em></div><div class="mchart" id="ctr-${pre}-${s.K.k}"></div></div>`;
    return `
    <section class="grid">
      ${card('c4', 'Net saved per month', '<div class="chart" id="ctr-split"></div>' + legend([['OPEX ' + fM(opex, 1) + ' M', COL.fu], ['Revenue ' + fM(rv, 1) + ' M', '#14B870']]))}
      ${card('c4', 'Net per month by sub-region (PKR M)', '<div class="chart" id="ctr-regstk"></div>')}
      ${card('c4', 'Gross saving by quarter (PKR M)', '<div class="chart" id="ctr-qtr"></div>')}
    </section>
    <section class="grid">
      ${card('c12', 'Each KPI by month from the fix date', `<div class="ctr-mini6">${S.map(mini).join('')}</div>`, ['before level = 0%'])}
    </section>
    <section class="grid">
      ${card('c6', 'Change after vs before by initiative', '<div class="chart" id="ctr-init"></div>', ['typical site'])}
      ${card('c6', 'Revenue change vs cell availability', '<div class="chart" id="ctr-quad"></div>' + legend([['Availability & Revenue sites', '#0D9488'], ['Revenue sites', '#2563EB']]))}
    </section>
    <section class="grid">
      ${card('c12', 'Before vs after, every site', `<div class="ctr-mini6">${S.map(s => mini2(s, 'sc')).join('')}</div>`, ['above the line = higher after'])}
    </section>
    <section class="grid">
      ${card('c12', 'Pre · Post · Recent, average per site', `<div class="ctr-mini6">${S.map(s => mini2(s, 'pp')).join('')}</div>` + legend([['Pre', '#94A3B8'], ['Post', '#60A5FA'], ['Recent', '#14B870']]))}
    </section>`;
  }
  function kfmt(K, v) {
    if (v == null || !isFinite(v)) return '–';
    if (K.k === 'rev') return (v / 1e3).toLocaleString('en-US', { maximumFractionDigits: 0 }) + 'K';
    if (K.k === 'cell') return v.toFixed(1);
    return v.toLocaleString('en-US', { maximumFractionDigits: v < 100 ? 1 : 0 });
  }
  function baDraw(rows, S) {
    const c = cats(rows), opex = c.el.net + c.fu.net, rv = c.rv.net;
    draw('ctr-split', merge(250, 'donut', {
      series: [Math.max(0, +M(opex).toFixed(2)), Math.max(0, +M(rv).toFixed(2))], labels: ['OPEX saving', 'Revenue gain'], colors: [COL.fu, '#14B870'], legend: { show: false },
      stroke: { width: 2, colors: [css('--card') || '#fff'] },
      plotOptions: { pie: { donut: { size: '68%', labels: { show: true, value: { fontSize: '22px', fontWeight: 800, color: ink(), formatter: v => (+v).toFixed(1) + ' M' },
        total: { show: true, label: 'PKR / month', fontSize: '12px', color: css('--muted'), formatter: () => fM(opex + rv, 1) + ' M' } } } } },
      dataLabels: { enabled: vals(), formatter: v => Math.round(v) + '%', style: { fontSize: '12px', fontWeight: 800 }, dropShadow: { enabled: false } },
      tooltip: { y: { formatter: v => 'PKR ' + v.toFixed(2) + ' M' } },
    }));
    const R = noReg();
    draw('ctr-regstk', merge(270, 'bar', {
      chart: { stacked: true },
      series: MAINS.map(m => ({ name: MAINS_SHORT[m], data: REGS.map(g => +M(sum(R.filter(r => r.reg === g && r.main === m), 'tn')).toFixed(2)) })),
      colors: MAINC, plotOptions: { bar: { columnWidth: '58%', borderRadius: 3 } },
      xaxis: { categories: REGS.map(g => g.replace('Central-', 'C')), axisTicks: { show: false } }, yaxis: { labels: { formatter: v => v.toFixed(0) } },
      legend: { position: 'bottom', fontSize: '11px', offsetY: 4 }, tooltip: { shared: true, intersect: false, y: { formatter: v => 'PKR ' + v.toFixed(2) + ' M' } },
    }));
    const a = agg(rows), qs = quarters(a.mt.t), qv = qs.map(e => +M(e[1]).toFixed(1));
    draw('ctr-qtr', merge(270, 'bar', {
      series: [{ name: 'Gross saving', data: qv }], colors: ['#14B870'],
      plotOptions: { bar: { columnWidth: '56%', borderRadius: 5, dataLabels: { position: 'top' } } },
      fill: { type: 'gradient', gradient: { shade: 'light', type: 'vertical', opacityFrom: 1, opacityTo: .6 } },
      dataLabels: { enabled: vals(), formatter: v => v.toFixed(0), offsetY: -18, style: { fontSize: '11px', fontWeight: 800, colors: [ink()] } },
      xaxis: { categories: qs.map(e => e[0]), axisTicks: { show: false } }, yaxis: { labels: { formatter: v => v.toFixed(0) } },
      tooltip: { y: { formatter: (v, o) => { const i = o.dataPointIndex, pv = i > 0 ? qv[i - 1] : null; return 'PKR ' + v.toFixed(1) + ' M' + (pv ? ' · ' + pc(v / pv - 1, 0) + ' vs previous' : ''); } } },
    }));
    const lab = OFFS.map(k => (k > 0 ? '+' + k : '' + k));
    S.forEach(s => {
      if (!s.n) { const e = document.getElementById('ctr-fx-' + s.K.k); if (e) e.innerHTML = '<div class="empty-note">No sites</div>'; return; }
      draw('ctr-fx-' + s.K.k, merge(190, 'area', {
        series: [{ name: s.K.n + ' vs before', data: s.line }], colors: [s.K.col], stroke: { width: 2.5, curve: 'smooth' },
        fill: { type: 'gradient', gradient: { opacityFrom: .35, opacityTo: .02 } }, markers: { size: 3, strokeWidth: 0, hover: { size: 5 } },
        dataLabels: { enabled: vals(), formatter: v => (v == null ? '' : v.toFixed(1)), offsetY: -7, style: { fontSize: '9.5px', fontWeight: 800, colors: [s.K.col] }, background: { enabled: false } },
        grid: { padding: { top: 6, right: 24, left: 10 } },
        xaxis: { categories: lab, labels: { style: { fontSize: '10px' } }, axisTicks: { show: false }, tooltip: { enabled: false } },
        yaxis: { tickAmount: 3, labels: { formatter: v => (v == null ? '' : v.toFixed(0) + '%'), style: { fontSize: '10px' } } },
        annotations: { yaxis: [{ y: 0, borderColor: '#94A3B8', strokeDashArray: 4 }], xaxis: [{ x: '-1', x2: '+1', fillColor: '#94A3B8', opacity: .1 }] },
        tooltip: { x: { formatter: v => 'Month ' + v }, y: { formatter: v => (v == null ? '–' : (v >= 0 ? '+' : '') + v.toFixed(1) + '%') } },
      }));
    });
    /* typical (median) main-KPI change of the rated activities in each initiative */
    const inits = {}; rows.forEach(r => { if (r.perf && r.chg != null) (inits[r.init] = inits[r.init] || []).push(r.chg); });
    const ii = Object.entries(inits).map(([k, v]) => [k, median(v) * 100]).sort((x, y) => y[1] - x[1]);
    hbar('ctr-init', ii.map(e => [e[0], e[1], e[1] >= 0 ? '#14B870' : COL.l]), { fmt: v => (v >= 0 ? '+' : '') + (+v).toFixed(1) + '%', name: 'Typical change', d: 1, cut: 34 });
    const Q = rows.filter(r => r.qx != null && r.qy != null && Math.abs(r.qx) < 3);
    const pts = q => Q.filter(r => r.qa === q).map(r => [+(r.qx * 100).toFixed(1), +(r.qy * 100).toFixed(2)]);
    draw('ctr-quad', merge(300, 'scatter', {
      series: [{ name: 'Availability & Revenue sites', data: pts(1) }, { name: 'Revenue sites', data: pts(0) }], colors: ['#0D9488', '#2563EB'],
      markers: { size: 3.5, strokeWidth: 0, fillOpacity: .55, hover: { size: 6 } }, legend: { show: false },
      xaxis: { type: 'numeric', tickAmount: 8, title: { text: 'Revenue change %', style: { fontSize: '11px', fontWeight: 700 } }, labels: { formatter: v => (+v).toFixed(0) + '%' } },
      yaxis: { min: 80, max: 100, tickAmount: 4, title: { text: 'Cell availability now %', style: { fontSize: '11px', fontWeight: 700 } }, labels: { formatter: v => v.toFixed(0) } },
      annotations: { xaxis: [{ x: 0, borderColor: '#94A3B8', strokeDashArray: 4 }], yaxis: [{ y: 97, borderColor: COL.g, strokeDashArray: 4, label: { text: '97%', borderWidth: 0, style: { background: 'transparent', color: COL.g, fontWeight: 800 } } }] },
      tooltip: { custom: ({ seriesIndex, dataPointIndex, w }) => { const p = w.config.series[seriesIndex].data[dataPointIndex]; return `<div style="padding:5px 10px"><b>${w.config.series[seriesIndex].name}</b><br>Revenue ${p[0] >= 0 ? '+' : ''}${p[0]}% · availability ${p[1]}%</div>`; } },
    }));
    S.forEach(s => {
      if (!s.n) return;
      const P = s.pts.filter(p => p[0] != null && p[1] != null), xs = P.map(p => p[0]).concat(P.map(p => p[1])).sort((x, y) => x - y);
      const lo = s.K.k === 'cell' ? 85 : 0, hi = xs[Math.floor(xs.length * .99)] || 1;
      draw('ctr-sc-' + s.K.k, merge(190, 'line', {
        series: [{ name: 'Site', type: 'scatter', data: P.filter(p => p[0] <= hi && p[1] <= hi && p[0] >= lo && p[1] >= lo).map(p => [+p[0].toFixed(2), +p[1].toFixed(2)]) },
          { name: 'Same as before', type: 'line', data: [[lo, lo], [hi, hi]] }],
        colors: [s.K.col, '#94A3B8'], stroke: { width: [0, 1.5], dashArray: [0, 5] }, markers: { size: [2.6, 0], strokeWidth: 0, fillOpacity: .45 }, legend: { show: false },
        xaxis: { type: 'numeric', min: lo, max: hi, tickAmount: 4, labels: { formatter: v => kfmt(s.K, +v), style: { fontSize: '10px' } }, tooltip: { enabled: false } },
        yaxis: { min: lo, max: hi, tickAmount: 4, labels: { formatter: v => kfmt(s.K, v), style: { fontSize: '10px' } } },
        tooltip: { shared: false, intersect: true, custom: ({ seriesIndex, dataPointIndex, w }) => { if (seriesIndex) return ''; const p = w.config.series[0].data[dataPointIndex]; return `<div style="padding:5px 10px">Before <b>${kfmt(s.K, p[0])}</b> → after <b>${kfmt(s.K, p[1])}</b> ${s.K.u}</div>`; } },
      }));
      draw('ctr-pp-' + s.K.k, merge(170, 'bar', {
        series: [{ name: s.K.n, data: [s.b, s.po, s.a].map(v => +v.toFixed(2)) }], colors: ['#94A3B8', '#60A5FA', '#14B870'],
        plotOptions: { bar: { distributed: true, columnWidth: '56%', borderRadius: 5, dataLabels: { position: 'top' } } }, legend: { show: false },
        dataLabels: { enabled: vals(), formatter: v => kfmt(s.K, v), offsetY: -16, style: { fontSize: '10.5px', fontWeight: 800, colors: [ink()] } },
        xaxis: { categories: ['Pre', 'Post', 'Recent'], axisTicks: { show: false }, labels: { style: { fontSize: '10.5px' } } },
        yaxis: { min: s.K.k === 'cell' ? 90 : 0, tickAmount: 3, labels: { formatter: v => kfmt(s.K, v), style: { fontSize: '10px' } } },
        tooltip: { y: { formatter: v => kfmt(s.K, v) + ' ' + s.K.u } },
      }));
    });
  }

  /* ================= Insights ================= */
  function bandsOf(items, edges) {    /* items: [change, availability change] */
    const out = edges.slice(0, -1).map((lo, i) => ({ lo, hi: edges[i + 1], n: 0, av: [] }));
    items.forEach(([c, av]) => { const b = out.find(x => c >= x.lo && c < x.hi); if (b) { b.n++; if (av != null) b.av.push(av); } });
    return out.map(b => ({ n: b.n, av: b.av.length ? b.av.reduce((s, v) => s + v, 0) / b.av.length : null }));
  }
  const EDGES = [-Infinity, -.2, -.1, -.03, .03, .1, .2, .5, Infinity], ELAB = ['< −20%', '−20 to −10', '−10 to −3', '±3%', '3 to 10', '10 to 20', '20 to 50', '> 50%'];
  function insights(rows) {
    const av = r => (r.cp != null && r.cr != null ? r.cr - r.cp : null);
    const rev = rows.filter(r => r.kr2 && r.rp > 0 && r.rr != null).map(r => [r.rr / r.rp - 1, av(r)]);
    const en = rows.filter(r => r.ku && r.up > 0 && r.ur != null).map(r => [-(r.ur / r.up - 1), av(r)])
      .concat(rows.filter(r => r.kf && r.fp > 0 && r.fr != null).map(r => [-(r.fr / r.fp - 1), av(r)]));
    const byK = (k, v) => { const m = {}; rows.forEach(r => { m[r[k]] = (m[r[k]] || 0) + (r[v] || 0); }); return Object.entries(m).sort((a, b) => b[1] - a[1]); };
    return { rev, en, revT: median(rev.map(x => x[0])), enT: median(en.map(x => x[0])), mains: byK('main', 'tn'), acts: byK('act', 'tn'), inits: byK('init', 'tn'), regs: byK('reg', 'tn') };
  }
  function miHtml(rows, a) {
    const I = insights(rows), tot = a.tn || 1;
    const t = (lbl, name, val, col) => `<div class="ctr-it" style="--ic:${col}"><span>${lbl}</span><b title="${esc(name)}">${esc(trunc(name, 34))}</b><em>${val}</em></div>`;
    const best = I.mains[0], ta = I.acts[0], wa = I.acts[I.acts.length - 1], wi = I.inits[I.inits.length - 1], br = I.regs[0], lr = I.regs[I.regs.length - 1];
    const p = a.perf, rated = p.p + p.a + p.l || 1;
    const tiles = [
      best && t('Biggest contributor', best[0], `${fM(best[1])} M · ${Math.round(best[1] / tot * 100)}%`, '#0D9488'),
      ta && t('Top activity', ta[0], `${fM(ta[1])} M / month`, '#16A34A'),
      wa && I.acts.length > 1 && t(wa[1] < 0 ? 'Activity to review' : 'Smallest activity', wa[0], `${fM(wa[1])} M / month`, wa[1] < 0 ? '#E11D48' : '#F59E0B'),
      wi && I.inits.length > 1 && t('Initiative to watch', wi[0], `${fM(wi[1])} M / month`, '#F59E0B'),
      br && t('Best sub-region', br[0], `${fM(br[1])} M / month`, '#2563EB'),
      lr && I.regs.length > 1 && t('Lowest sub-region', lr[0], `${fM(lr[1])} M / month`, '#8B5CF6'),
      t('Performing', `${Math.round(p.p / rated * 100)}% of rated`, `Low ${Math.round(p.l / rated * 100)}%`, '#16A34A'),
      t('Net share of gross', `${a.tg ? Math.round(a.tn / a.tg * 100) : '–'}%`, `excluded ${fM(a.tg - a.tn, 1)} M`, '#EA580C'),
    ].filter(Boolean).join('');
    return `
    <section class="grid"><div class="c12 ctr-its">${tiles}</div></section>
    <section class="grid">
      ${card('c6', 'Revenue change vs cell availability', '<div class="chart" id="ctr-bd-rev"></div>', I.revT == null ? null : ['typical site ' + pc(I.revT), I.revT >= 0 ? 'green' : 'orange'])}
      ${card('c6', 'Energy saving vs cell availability', '<div class="chart" id="ctr-bd-en"></div>', I.enT == null ? null : ['typical site ' + pc(I.enT), I.enT >= 0 ? 'green' : 'orange'])}
    </section>
    <section class="grid">
      ${card('c4', 'Revenue side vs OPEX side (PKR M / month)', '<div class="chart" id="ctr-side"></div>')}
      ${card('c8', 'Gross vs net by main project (PKR M / month)', '<div class="chart" id="ctr-gn"></div>')}
    </section>
    <section class="grid">
      ${card('c7', 'Net per month by activity (PKR M)', '<div class="chart" id="ctr-actnet"></div>')}
      ${card('c5', 'Gross vs net by KPI (PKR M / year)', '<div class="chart" id="ctr-gnk"></div>')}
    </section>`;
  }
  function miDraw(rows) {
    const I = insights(rows);
    const band = (id, items, col, name) => {
      const B = bandsOf(items, EDGES);
      draw(id, merge(280, 'line', {
        series: [{ name, type: 'column', data: B.map(b => b.n) }, { name: 'Availability change (points)', type: 'line', data: B.map(b => (b.av == null ? null : +b.av.toFixed(2))) }],
        colors: [col, '#8B5CF6'], stroke: { width: [0, 3], curve: 'smooth' }, markers: { size: [0, 4], strokeWidth: 0 },
        plotOptions: { bar: { columnWidth: '62%', borderRadius: 4, dataLabels: { position: 'center' } } },
        fill: { type: ['gradient', 'solid'], gradient: { shade: 'light', type: 'vertical', opacityFrom: 1, opacityTo: .7 } },
        dataLabels: { enabled: vals(), enabledOnSeries: [0], formatter: v => (v || ''), style: { fontSize: '11px', fontWeight: 800, colors: ['#fff'] }, background: { enabled: false }, dropShadow: { enabled: true, top: 1, left: 0, blur: 2, opacity: .35 } },
        xaxis: { categories: ELAB, labels: { rotate: -90, rotateAlways: true, hideOverlappingLabels: false, trim: false, style: { fontSize: '10.5px' } }, axisTicks: { show: false } },
        yaxis: [{ labels: { formatter: v => fI(v) } }, { opposite: true, labels: { formatter: v => (v == null ? '' : v.toFixed(1)) }, max: m => m + Math.max(.2, Math.abs(m) * .25) }],
        annotations: { points: ptLab(ELAB, B.map(b => (b.av == null ? null : +b.av.toFixed(2))), v => (v >= 0 ? '+' : '') + v.toFixed(2), '#8B5CF6', 1) },
        legend: { position: 'top', horizontalAlign: 'left' }, tooltip: { shared: true, intersect: false },
      }));
    };
    band('ctr-bd-rev', I.rev, '#0D9488', 'Revenue sites');
    band('ctr-bd-en', I.en, COL.fu, 'Electricity and fuel sites');
    const revSide = rows.filter(r => r.main !== 'OPEX Savings'), opx = rows.filter(r => r.main === 'OPEX Savings');
    draw('ctr-side', merge(270, 'bar', {
      series: [{ name: 'Gross', data: [+M(sum(revSide, 'tg')).toFixed(2), +M(sum(opx, 'tg')).toFixed(2)] }, { name: 'Net', data: [+M(sum(revSide, 'tn')).toFixed(2), +M(sum(opx, 'tn')).toFixed(2)] }],
      colors: ['#94A3B8', '#14B870'], plotOptions: { bar: { columnWidth: '60%', borderRadius: 5, dataLabels: { position: 'top' } } },
      dataLabels: { enabled: vals(), formatter: v => v.toFixed(1), offsetY: -18, style: { fontSize: '11px', fontWeight: 800, colors: [ink()] } },
      xaxis: { categories: [`Revenue · ${fI(revSide.length)}`, `OPEX · ${fI(opx.length)}`], axisTicks: { show: false } },
      yaxis: { labels: { formatter: v => v.toFixed(0) } }, legend: { position: 'top' }, tooltip: { y: { formatter: v => 'PKR ' + v.toFixed(2) + ' M' } },
    }));
    const ms = MAINS.filter(m => rows.some(r => r.main === m));
    draw('ctr-gn', merge(250, 'bar', {
      series: [{ name: 'Gross', data: ms.map(m => +M(sum(rows.filter(r => r.main === m), 'tg')).toFixed(2)) }, { name: 'Net', data: ms.map(m => +M(sum(rows.filter(r => r.main === m), 'tn')).toFixed(2)) }],
      colors: ['#94A3B8', '#14B870'], plotOptions: { bar: { horizontal: true, barHeight: '70%', borderRadius: 4, dataLabels: { position: 'top' } } },
      dataLabels: { enabled: vals(), formatter: v => v.toFixed(1), offsetX: 26, style: { fontSize: '11px', fontWeight: 800, colors: [ink()] } },
      xaxis: { categories: ms.map(m => MAINS_SHORT[m]), labels: { formatter: v => (+v).toFixed(0) } }, yaxis: { labels: { style: { fontSize: '12px', fontWeight: 700 }, maxWidth: 200 } },
      legend: { position: 'top', horizontalAlign: 'left' }, grid: { padding: { right: 30 } },
      tooltip: { shared: true, intersect: false, y: { formatter: (v, o) => { const g = o.w.config.series[0].data[o.dataPointIndex]; return 'PKR ' + v.toFixed(2) + ' M' + (o.seriesIndex === 1 && g ? ` · ${Math.round(v / g * 100)}% of gross` : ''); } } },
    }));
    const iniCol = {}, pal = ['#0D9488', '#2563EB', '#EA580C', '#8B5CF6', '#CA8A04', '#F0558A'];
    [...new Set(DATA.rows.map(r => r.init))].sort().forEach((k, i) => { iniCol[k] = pal[i % pal.length]; });
    const actInit = {}; rows.forEach(r => { actInit[r.act] = r.init; });
    hbar('ctr-actnet', I.acts.map(e => [e[0], M(e[1]), e[1] < 0 ? COL.l : iniCol[actInit[e[0]]]]), { fmt: v => (+v).toFixed(2), name: 'Net PKR M / month', cut: 34, lw: 230 });
    const K = [['Electricity', 'ug', 'un'], ['Fuel', 'fg', 'fn'], ['Revenue', 'rg', 'rn']];
    draw('ctr-gnk', merge(290, 'bar', {
      series: [{ name: 'Gross / year', data: K.map(k => +M(sum(rows, k[1]) * 12).toFixed(1)) }, { name: 'Net / year', data: K.map(k => +M(sum(rows, k[2]) * 12).toFixed(1)) }],
      colors: ['#94A3B8', '#14B870'], plotOptions: { bar: { columnWidth: '62%', borderRadius: 5, dataLabels: { position: 'top' } } },
      dataLabels: { enabled: vals(), formatter: v => v.toFixed(0), offsetY: -18, style: { fontSize: '11px', fontWeight: 800, colors: [ink()] } },
      xaxis: { categories: K.map(k => k[0]), axisTicks: { show: false } }, yaxis: { labels: { formatter: v => v.toFixed(0) } }, legend: { position: 'top' },
      tooltip: { shared: true, intersect: false, y: { formatter: v => 'PKR ' + v.toFixed(1) + ' M' } },
    }));
  }

  /* ================= Sub-regions ================= */
  function regsHtml(R) {
    const by = {}; REGS.forEach(k => { by[k] = { tn: 0, tg: 0, n: 0 }; });
    R.forEach(r => { const b = by[r.reg]; if (b) { b.tn += r.tn || 0; b.tg += r.tg || 0; b.n++; } });
    const mx = Math.max(...REGS.map(k => Math.abs(by[k].tn)), 1);
    return `<div class="ctr-regs">${REGS.map(k => `<div class="ctr-r${F.reg === k ? ' sel' : ''}" style="--rc:${REGC[k]}" data-reg="${k}" title="Gross PKR ${fM(by[k].tg)} M · ${fI(by[k].n)} activities">
      <span>${k}</span><b>${fM(by[k].tn)}<small>M</small></b><em>${fI(by[k].n)} activities</em><div class="rbar"><i style="width:${Math.max(0, by[k].tn) / mx * 100}%"></i></div></div>`).join('')}</div>`;
  }
  const rcRows = R => R.filter(r => r.rc1 && BANDS.includes(r.rcb) && BANDS.includes(r.rcn));
  function rcMatrix(R) {
    const RC = rcRows(R), mat = BANDS.map(b => BANDS.map(n => RC.filter(r => r.rcb === b && r.rcn === n).length));
    const mx = Math.max(1, ...mat.flat()), tot = RC.length || 1;
    const cell = (v, bi, ni) => { if (!v) return '<td class="z"></td>'; const c = ni > bi ? '22,163,74' : ni < bi ? '225,29,72' : '37,99,235';
      return `<td style="background:rgba(${c},${(.18 + .82 * Math.sqrt(v / mx)).toFixed(2)})" title="${BANDS[bi]} → ${BANDS[ni]}: ${v} sites (${Math.round(v / tot * 100)}%)">${v}</td>`; };
    return `<div class="ctr-mx"><table><thead><tr><th class="ax">Before ↓ · Now →</th>${BANDS.map(b => `<th>${b}</th>`).join('')}</tr></thead><tbody>${
      BANDS.map((b, bi) => `<tr><th>${b}</th>${mat[bi].map((v, ni) => cell(v, bi, ni)).join('')}</tr>`).join('')}</tbody></table></div>`;
  }
  function srHtml() {
    const R = noReg();
    return `
    <section class="grid">
      ${card('c5', 'Net saved per month by sub-region (PKR M)', regsHtml(R), ['click to filter'])}
      ${card('c7', 'Net per month by sub-region and main project (PKR M)', '<div class="chart" id="ctr-sr-stk"></div>')}
    </section>
    <section class="grid">
      ${card('c6', 'Performance by sub-region', '<div class="chart" id="ctr-sr-perf"></div>')}
      ${card('c6', 'Gross per month: sub-region × initiative (PKR M)', '<div class="chart" id="ctr-sr-heat"></div>')}
    </section>
    <section class="grid">
      ${card('c6', 'Revenue category: before → now (sites)', rcMatrix(R) + legend([['Moved up', '#16A34A'], ['Same band', '#2563EB'], ['Moved down', '#E11D48']]))}
      ${card('c6', 'Revenue band movement by sub-region', '<div class="chart" id="ctr-rc-reg"></div>')}
    </section>`;
  }
  function srDraw() {
    const R = noReg();
    draw('ctr-sr-stk', merge(290, 'bar', {
      chart: { stacked: true },
      series: MAINS.map(m => ({ name: MAINS_SHORT[m], data: REGS.map(g => +M(sum(R.filter(r => r.reg === g && r.main === m), 'tn')).toFixed(2)) })),
      colors: MAINC, plotOptions: { bar: { columnWidth: '56%', borderRadius: 3 } },
      dataLabels: { enabled: vals(), formatter: v => (Math.abs(v) >= 1.5 ? v.toFixed(1) : ''), style: { fontSize: '10.5px', fontWeight: 800 } },
      xaxis: { categories: REGS, axisTicks: { show: false } }, yaxis: { labels: { formatter: v => v.toFixed(0) } },
      legend: { position: 'top', horizontalAlign: 'left' }, tooltip: { shared: true, intersect: false, y: { formatter: v => 'PKR ' + v.toFixed(2) + ' M' } },
    }));
    const P = REGS.map(g => { const p = { p: 0, a: 0, l: 0 }; R.filter(r => r.reg === g).forEach(r => { const k = PERF[r.perf]; if (k) p[k]++; }); return p; });
    draw('ctr-sr-perf', merge(290, 'bar', {
      chart: { stacked: true, stackType: '100%' },
      series: [{ name: 'Performing', data: P.map(p => p.p) }, { name: 'Average', data: P.map(p => p.a) }, { name: 'Low', data: P.map(p => p.l) }],
      colors: [COL.g, COL.a, COL.l], plotOptions: { bar: { horizontal: true, barHeight: '62%', borderRadius: 3 } },
      dataLabels: { enabled: vals(), formatter: v => (v >= 8 ? Math.round(v) + '%' : ''), style: { fontSize: '11px', fontWeight: 800 } },
      xaxis: { categories: REGS, labels: { formatter: v => v + '%' } }, legend: { position: 'top', horizontalAlign: 'left' },
      tooltip: { shared: true, intersect: false, y: { formatter: v => fI(v) + ' activities' } },
    }));
    const inits = [...new Set(R.map(r => r.init))].sort();
    const hv = REGS.map(g => inits.map(i => +M(sum(R.filter(r => r.reg === g && r.init === i), 'tg')).toFixed(2)));
    const hmax = Math.max(1, ...hv.flat());
    draw('ctr-sr-heat', merge(300, 'heatmap', {
      series: REGS.map((g, gi) => ({ name: g, data: inits.map((i, ii) => ({ x: trunc(i, 20), y: hv[gi][ii] })) })).reverse(),
      plotOptions: { heatmap: { radius: 4, enableShades: false, colorScale: { ranges: [
        { from: -1e9, to: -0.0001, color: '#FB7185', name: 'loss' }, { from: 0, to: hmax * .1, color: dark() ? '#1F3B2A' : '#DCFCE7', name: 'low' },
        { from: hmax * .1, to: hmax * .35, color: '#86EFAC', name: 'mid' }, { from: hmax * .35, to: hmax * .7, color: '#22C55E', name: 'high' }, { from: hmax * .7, to: 1e9, color: '#15803D', name: 'top' }] } } },
      dataLabels: { enabled: vals(), formatter: v => (v ? (+v).toFixed(1) : ''), style: { fontSize: '11px', fontWeight: 800, colors: [dark() ? '#E8F2EA' : '#0F2A18'] } },
      stroke: { width: 2, colors: [css('--card') || '#fff'] }, legend: { show: false },
      xaxis: { labels: { rotate: -90, rotateAlways: true, hideOverlappingLabels: false, trim: false, style: { fontSize: '10.5px' } } }, tooltip: { y: { formatter: v => 'PKR ' + (+v).toFixed(2) + ' M / month' } },
    }));
    const RC = rcRows(R);
    const mv = REGS.map(g => { const X = RC.filter(r => r.reg === g); let u = 0, d = 0; X.forEach(r => { const a = BANDS.indexOf(r.rcb), b = BANDS.indexOf(r.rcn); if (b > a) u++; else if (b < a) d++; }); return { u, d, n: X.length }; });
    draw('ctr-rc-reg', merge(300, 'line', {
      series: [{ name: 'Moved up a band', type: 'column', data: mv.map(m => m.u) }, { name: 'Moved down a band', type: 'column', data: mv.map(m => -m.d) }, { name: 'Net uplift', type: 'line', data: mv.map(m => m.u - m.d) }],
      chart: { stacked: true }, colors: [COL.g, COL.l, '#2563EB'], stroke: { width: [0, 0, 3], curve: 'smooth' }, markers: { size: [0, 0, 4], strokeWidth: 0 },
      plotOptions: { bar: { columnWidth: '52%', borderRadius: 3 } },
      dataLabels: { enabled: vals(), enabledOnSeries: [0, 1], formatter: v => (v ? Math.abs(v) : ''), style: { fontSize: '10.5px', fontWeight: 800 } },
      xaxis: { categories: REGS, axisTicks: { show: false } }, yaxis: { labels: { formatter: v => Math.abs(v).toFixed(0) } },
      legend: { position: 'top', horizontalAlign: 'left' },
      tooltip: { shared: true, intersect: false, y: { formatter: (v, o) => (v == null ? '–' : Math.abs(v) + ' sites' + (o.seriesIndex === 0 && mv[o.dataPointIndex].n ? ` of ${mv[o.dataPointIndex].n}` : '')) } },
    }));
  }

  /* ---------------- page ---------------- */
  const selHtml = (key, label) => `<label class="ctr-f"><span>${label}</span><select data-k="${key}" class="${F[key] !== 'All' ? 'on' : ''}">${options(key).map(o =>
    `<option value="${esc(o)}"${o === F[key] ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`;
  let lastC = null, lastView = null;
  function render(C, view) {
    lastC = C; lastView = view;
    charts.splice(0).forEach(c => { try { c.destroy(); } catch (e) { /* already gone */ } });
    fixCascade();
    const rows = all(), a = agg(rows);
    heroCards(C, a);
    const gRows = pick('init');
    const acts = [...new Set(gRows.map(r => r.act))].map(act => gauge(gRows.filter(r => r.act === act))).sort((x, y) => y.tg - x.tg);
    const S = CV === 'ba' ? KV.map(K => kvStats(rows, K)) : null;
    const any = Object.keys(F).some(k => F[k] !== 'All');
    const body = !rows.length ? '<div class="empty-note">No closed activity matches these filters.</div>'
      : CV === 'ba' ? baHtml(rows, S) : CV === 'mi' ? miHtml(rows, a) : CV === 'sr' ? srHtml() : ovHtml(rows, a, acts);
    view.innerHTML = `<div class="ctr">
      <div class="ctr-bar">
        <div class="ctr-views">${VIEWS.map(v => `<button type="button" class="vchip${CV === v[0] ? ' on' : ''}" data-cv="${v[0]}">${v[1]}</button>`).join('')}</div>
        <span class="ctr-count"><b>${fI(rows.length)}</b> closed activities</span>
      </div>
      <div class="ctr-fs">${selHtml('main', 'Main project')}${selHtml('init', 'Project initiative')}${selHtml('act', 'CTR activity')}${selHtml('reg', 'Sub-region')}${selHtml('ten', 'RCTO tenure year')}
        <button type="button" class="ctr-reset" id="ctr-reset"${any ? '' : ' disabled'}>Reset</button></div>
      ${body}
      ${window.ProfitTab ? window.ProfitTab.html(typeof CROSS !== 'undefined' ? CROSS : null) : ''}
    </div>`;
    if (rows.length) {
      if (CV === 'ba') baDraw(rows, S); else if (CV === 'mi') miDraw(rows); else if (CV === 'sr') srDraw(); else ovDraw(rows, a, acts);
    }
    view.querySelectorAll('.ctr-f select').forEach(s => s.addEventListener('change', () => { F[s.dataset.k] = s.value; render(C, view); }));
    view.querySelectorAll('[data-cv]').forEach(b => b.addEventListener('click', () => { CV = b.dataset.cv; render(C, view); }));
    const rs = document.getElementById('ctr-reset'); if (rs) rs.onclick = () => { Object.keys(F).forEach(k => { F[k] = 'All'; }); render(C, view); };
    view.querySelectorAll('.ctr-g').forEach(g => g.addEventListener('click', () => {
      const act = g.dataset.act, r = DATA.rows.find(x => x.act === act);
      if (F.act === act) F.act = 'All'; else { F.act = act; if (r) { F.main = r.main; F.init = r.init; } }
      render(C, view);
    }));
    view.querySelectorAll('.ctr-r').forEach(g => g.addEventListener('click', () => { F.reg = F.reg === g.dataset.reg ? 'All' : g.dataset.reg; render(C, view); }));
  }

  function mount(C, view) {
    const url = (document.getElementById('ctr-url') || {}).value || '/cross/api/ctr/';
    if (DATA) return render(C, view);
    view.innerHTML = '<div class="empty-note">Loading the CTR saving activities…</div>';
    loading = loading || fetch(url, { credentials: 'same-origin' }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
    loading.then(d => {
      DATA = d;
      d.months.forEach((m, i) => { const [mo, yy] = m.split('-'); FUEL30[i] = 30 / new Date(2000 + +yy, MON12.indexOf(mo) + 1, 0).getDate(); });
      if (location.hash === '#ctr') render(C, view);
    }).catch(e => { view.innerHTML = '<div class="empty-note">CTR data could not be loaded (' + esc(e.message) + ').</div>'; loading = null; });
  }
  /* Values button and theme switch redraw the page */
  const redraw = () => { if (location.hash === '#ctr' && DATA && lastC && lastView && document.body.contains(lastView)) { const y = window.scrollY; render(lastC, lastView); window.scrollTo(0, y); } };
  document.addEventListener('click', e => { if (e.target.closest('#vals')) setTimeout(redraw, 0); });
  new MutationObserver(() => setTimeout(redraw, 30)).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  window.CtrTab = { mount };
})();
