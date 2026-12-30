(function () {
  const D = CROSS, M = D.meta;
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct'];
  const PN = { all: 'Jan – Oct', h1: 'H1 · Jan – Jun', q3: 'Q3 · Jul – Sep', oct: 'October' };
  const PS = { all: 'Jan–Oct', h1: 'H1', q3: 'Q3', oct: 'Oct' };
  const PC = { all: '#64748B', h1: '#2F6BFF', q3: '#8B5CF6', oct: '#00B8A9' };
  const CC = THEME.complaints, OC = THEME.cuts;
  const fmt = d3.format(','), f1 = d3.format('.1f'), f2 = d3.format('.2f');
  const fmt2 = v => (v == null ? '—' : d3.format(',.2f')(v));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const trunc = (s, n) => (String(s).length > n ? String(s).slice(0, n - 1) + '…' : String(s));
  const st = { per: 'all', mode: 'site', grid: 'all' };
  const TABS = [
    ['executive', 'Insights'],
    ['chain', 'KPI Impact Chain'],
    ['map3d', '3D Network Map'],
    ['cluster360', '360° Peer & Cluster'],
    ['profit', 'Cost to Revenue Profitability'],
    ['ctr', 'CTR Savings'],
    ['alarms', 'Critical Alarms'],
    ['traffic-revenue', 'Traffic & Revenue'],
    ['fuel-cp', 'Fuel & CP']
  ];
  const HEAD = {
    executive: ['', ''],
    chain: ['', ''],
    map3d: ['', ''],
    cluster360: ['', ''],
    profit: ['', ''],
    ctr: ['', ''],
    alarms: ['', ''],
    'traffic-revenue': ['Traffic & Revenue', ''],
    'fuel-cp': ['', ''],
  };

  /* ---------- KPI card helpers: month-by-month sparkline + hover breakdowns ---------- */
  const _yoy = (D.executive && D.executive.ofc_yoy) || [];
  const SER = { compl: D.complaints.monthly_all || D.complaints.monthly,   /* every complaint (Central total) */ cuts: D.ofc.monthly, cuts25: (_yoy.find(y => y.year === 2025) || {}).monthly };
  const GL = D.gridlink || null, RM = (GL && GL.repeat_monthly) || {};
  const spk = (arr, name, color, tone, o = {}) => (arr && arr.filter(v => v != null).length > 1)
    ? { spark: arr, sparkLabels: MON.slice(0, arr.length), sparkFmt: o.f || fmt, sparkName: name, sparkColor: color, sparkPrev: o.prev, sparkPrevName: o.pn, tone }
    : { sparkColor: color, tone };
  const barsOf = (pairs, color, tone, o = {}) => ({ bars: pairs.map(p => ({ l: p[0], v: p[1], extra: p[2] })), barsFmt: o.f, barsBase: o.base, barsName: o.name, tone, sparkColor: color });
  const tipList = (title, items, color) => `<b>${title}</b>` + items.map(i => C_row(color, `${esc(i[0])}: <b>${i[1]}</b>`)).join('');
  const C_row = (color, t) => `<div class="row"><i style="background:${color}"></i>${t}</div>`;
  const perTip = (title, blk, key, color) => `<b>${title}</b>` + [['all', 'Jan–Oct'], ['h1', 'H1'], ['q3', 'Q3'], ['oct', 'October']].map(([q, n]) => C_row(color, `${n}: <b>${fmt(blk.kpi[q][key])}</b>`)).join('');
  const rowsOf = k => D.ranking[k][st.per];
  const subNo = s => { const m = /(\d)/.exec(s || ''); return m ? +m[1] : null; };
  const subCol = s => (subNo(s) ? THEME.teams[subNo(s) - 1] : '#64748B');
  const rangeMonths = p => (p === 'all' ? [0, 10] : p === 'h1' ? [0, 6] : p === 'q3' ? [6, 9] : [9, 10]);

  const fit = pts => { const mx = d3.mean(pts, p => p.x), my = d3.mean(pts, p => p.y); const m = d3.sum(pts, p => (p.x - mx) * (p.y - my)) / d3.sum(pts, p => (p.x - mx) ** 2); return { m, b: my - m * mx }; };
  const card = (cls, title, body, badge) => `<article class="card ${cls}"><div class="head"><div><h2>${title}</h2></div>${badge ? `<span class="badge ${badge[1] || ''}">${badge[0]}</span>` : ''}</div>${body}</article>`;
  const legendHtml = items => `<div class="legend">${items.map(i => `<span><i class="${i[2] || ''}" style="background:${i[1]}"></i>${i[0]}</span>`).join('')}</div>`;

  /* ---------- custom charts built on the shared chart() helper ---------- */
  function gbars(C, el, cats, series, o = {}) {
    /* narrow bars (many series / many categories): value labels are drawn vertically so they always show */
    const _host = document.querySelector(el), _vis = series.filter(s => !s.hidden);
    const _w0 = Math.max(180, _host ? _host.clientWidth : 400) - (o.l || 50) - 10;
    const _b0 = d3.scaleBand().domain(d3.range(cats.length)).range([0, _w0]).padding(0.28);
    const _b1 = d3.scaleBand().domain(d3.range(_vis.length || 1)).range([0, _b0.bandwidth()]).padding(0.1).bandwidth();
    const _maxLen = d3.max(_vis, s => d3.max(s.values, v => (v == null ? 0 : String((s.lfmt || s.fmt || fmt)(v)).length))) || 4;
    const _topM = (window.__vals !== false && _b1 < 26) ? Math.min(96, 14 + Math.ceil(_maxLen * 6.4)) : 22;
    C.chart(el, { h: o.h || 300, m: { t: _topM, r: 10, b: cats.length > 9 ? 58 : 34, l: o.l || 50 } }, (g, w, h, svg, anim) => {
      const rot = cats.length > 9;
      const yf = o.yfmt || fmt;
      const vis = series.filter(s => !s.hidden);
      const x0 = d3.scaleBand().domain(d3.range(cats.length)).range([0, w]).padding(0.28);
      const x1 = d3.scaleBand().domain(d3.range(vis.length)).range([0, x0.bandwidth()]).padding(0.1);
      const loVal = Math.min(0, d3.min(vis, s => d3.min(s.values)) || 0);
      const hiVal = Math.max(0, d3.max(vis, s => d3.max(s.values)) || 1);
      const padHi = hiVal > 0 ? hiVal * 1.16 : 0;
      const padLo = loVal < 0 ? loVal * 1.16 : 0;
      const y = d3.scaleLinear().domain([padLo, padHi || 1]).nice().range([h, 0]);
      y.ticks(4).forEach(t => { g.append('line').attr('x1', 0).attr('x2', w).attr('y1', y(t)).attr('y2', y(t)).style('stroke', 'var(--line)').attr('stroke-dasharray', '2 5');
        g.append('text').attr('class', 'axis').attr('x', -10).attr('y', y(t) + 4).attr('text-anchor', 'end').style('fill', '#66739A').attr('font-size', 11.5).text(yf(t)); });
      if (loVal < 0) {
        g.append('line').attr('x1', 0).attr('x2', w).attr('y1', y(0)).attr('y2', y(0)).style('stroke', 'var(--ink)').attr('opacity', 0.35);
      }
      cats.forEach((c, i) => { const cx = x0(i) + x0.bandwidth() / 2; g.append('text').attr('class', 'axis').attr('x', cx).attr('y', h + (rot ? 14 : 22)).attr('text-anchor', rot ? 'end' : 'middle')
        .attr('transform', rot ? `rotate(-40 ${cx} ${h + 14})` : null).style('fill', '#66739A').attr('font-size', rot ? 11 : 12.5).text(c); });
      vis.forEach((s, j) => {
        const yPos = v => (v >= 0 ? y(v) : y(0));
        const hPos = v => Math.max(1, Math.abs(y(v) - y(0)));
        g.selectAll(null).data(s.values.map((v, i) => ({ v, i }))).join('rect').attr('x', d => x0(d.i) + x1(j)).attr('width', x1.bandwidth()).attr('rx', 4).attr('fill', s.color)
          .attr('y', anim ? y(0) : d => yPos(d.v)).attr('height', anim ? 0 : d => hPos(d.v))
          .call(r => { if (anim) r.transition().delay((d, i) => 150 + i * 60).duration(650).ease(d3.easeCubicOut).attr('y', d => yPos(d.v)).attr('height', d => hPos(d.v)); })
          .on('mousemove', (ev, d) => C.tip.show(`<b>${cats[d.i]}</b>${C.row(s.color, `${s.name}: <b>${(s.fmt || fmt)(d.v)}</b>`)}${s.extra ? s.extra(d.i) : ''}`, ev)).on('mouseleave', C.tip.hide);
        if (window.__vals !== false && x1.bandwidth() < 26) g.selectAll(null).data(s.values.map((v, i) => ({ v, i }))).join('text').attr('class', 'lbl').attr('pointer-events', 'none')
          .style('font-size', x1.bandwidth() < 11 ? '9px' : '10px').attr('dy', '0.35em').attr('text-anchor', d => (d.v >= 0 ? 'start' : 'end'))
          .attr('transform', d => `translate(${x0(d.i) + x1(j) + x1.bandwidth() / 2},${d.v >= 0 ? y(d.v) - 5 : y(d.v) + 5}) rotate(-90)`).text(d => (s.lfmt || s.fmt || fmt)(d.v));
        if (window.__vals !== false && x1.bandwidth() >= 26) g.selectAll(null).data(s.values.map((v, i) => ({ v, i }))).join('text').attr('class', 'lbl').attr('text-anchor', 'middle').style('font-size', '11px')
          .attr('x', d => x0(d.i) + x1(j) + x1.bandwidth() / 2).attr('y', d => (d.v >= 0 ? y(d.v) - 7 : y(d.v) + 14)).text(d => (s.lfmt || s.fmt || fmt)(d.v));
      });
    });
  }

  /* ---------- pages ---------- */
  const pages = {};

  function repeatPart(C, kind) {
    const isC = kind === 'complaints', p = st.per;
    const blk = isC ? D.complaints[st.mode] : D.ofc.section, k = blk.kpi[p];
    const what = isC ? (st.mode === 'site' ? 'sites' : 'customers') : 'fiber sections', one = isC ? (st.mode === 'site' ? 'site' : 'customer') : 'section';
    const monthly = isC ? (D.complaints.monthly_all || D.complaints.monthly) : D.ofc.monthly, col = isC ? CC : OC, noun = isC ? 'complaints' : 'fiber cuts';
    const pct = k.total ? k.repeat_events / k.total * 100 : 0;
    const kpiList = [{ v: fmt(k.total), l: `${noun} · ${PS[p]}`, ...(isC ? spk(monthly, 'Complaints', '#E11D48', 't-rose') : spk(monthly, 'Fiber cuts 2026', '#EA580C', 't-coral', { prev: SER.cuts25, pn: 'Fiber cuts 2025 (register)' })) },
      { v: fmt(k.unique), l: `distinct ${what}`, ...barsOf([['H1', blk.kpi.h1.unique], ['Q3', blk.kpi.q3.unique], ['October', blk.kpi.oct.unique]], '#2563EB', 't-blue', { name: `Distinct ${what}` }) },
      { v: fmt(k.repeat), l: `${what} with 2+ ${noun}`, ...((isC || kind === 'ofc') && RM[isC ? 'complaints' : 'cuts'] ? spk(RM[isC ? 'complaints' : 'cuts'], `${noun} from repeat ${what} (all periods)`, '#CA8A04', 't-gold') : barsOf([['H1', blk.kpi.h1.repeat], ['Q3', blk.kpi.q3.repeat], ['October', blk.kpi.oct.repeat]], '#CA8A04', 't-gold', { name: `Repeat ${what}` })) },
      { v: f1(pct), unit: '%', l: `of ${noun} come from repeat ${what}`, tone: 't-green', sparkColor: '#16A34A', progress: Math.min(100, pct), ...(RM[isC ? 'complaints' : 'cuts'] ? spk(RM[isC ? 'complaints' : 'cuts'].map((v, i) => monthly[i] ? v / monthly[i] * 100 : null), `Share of ${noun} from repeat ${what}`, '#16A34A', 't-green', { f: v => f1(v) + '%' }) : {}) }];
    const list = blk.lists[p];
    C.story([{ c: col, t: `<b>${fmt(blk.chronic_total)}</b> ${what} repeat in <b>all three</b> periods: H1, Q3 and October` },
      { c: PC[p], t: list.length ? `Most repeated in ${PS[p]}: <b>${esc(trunc(list[0].k, 34))}</b> · ${list[0][p]} ${noun}` : `No ${one} repeats in ${PS[p]}` }]);
    const tools = isC ? `<div class="xtool"><span class="glab">View by</span><button type="button" class="vchip${st.mode === 'site' ? ' on' : ''}" data-mode="site">Site</button><button type="button" class="vchip${st.mode === 'customer' ? ' on' : ''}" data-mode="customer">Customer (MSISDN, masked)</button></div>` : '';
    const html =
      `<section class="grid">${card('c7', `${isC ? 'Complaints' : 'Fiber cuts'} per month`, `<div class="chart" id="x-mon-${kind}"></div>` + legendHtml([['H1', PC.h1], ['Q3', PC.q3], ['October', PC.oct]]))}
        ${card('c5', `Repeat ${what}: share of ${noun}`, `<div class="chart" id="x-donut-${kind}"></div><div id="x-donut-lg-${kind}"></div>`)}</section>
       <section class="grid">${card('c6', `Most repeated ${what} · ${PN[p]}`, list.length ? `<div class="chart" id="x-top-${kind}"></div>` : `<div class="empty-note">No ${one} has 2 or more ${noun} in this period.</div>`, [`${list.length} shown`, 'neutral'])}
       ${card('c6', `Chronic ${what}: detail`, `<div class="tscroll xtable"><table class="tbl" id="x-chtbl-${kind}"></table></div>`)}</section>`;
    const draw = () => {
    const ML = MON.concat('Nov', 'Dec').slice(0, monthly.length);   /* complaints and fiber cuts run to Nov */
    C.bars('#x-mon-' + kind, { h: 240, labels: ML, values: monthly, colors: monthly.map((_, i) => (i < 6 ? PC.h1 : i < 9 ? PC.q3 : PC.oct)), vfmt: fmt, yfmt: fmt,
      tip: i => `<b>${ML[i]}</b> · ${fmt(monthly[i])} ${noun}` });
    const rest = k.total - k.repeat_events;
    C.donut('#x-donut-' + kind, { h: 210, labels: [`${what} with 2+`, `${what} with one`], values: [k.repeat_events, rest], colors: [col, '#A9B6CE'], center: noun });
    document.getElementById('x-donut-lg-' + kind).innerHTML = legendHtml([[`Repeat ${what} · ${fmt(k.repeat_events)}`, col], [`One-off ${what} · ${fmt(rest)}`, '#A9B6CE']]);
    const left = isC && st.mode === 'site' ? 90 : isC ? 140 : 250;
    if (list.length) C.hbars('#x-top-' + kind, { left, rowH: 28, items: list.slice(0, 10).map(r => ({ label: trunc(r.k, Math.floor(left / 7.4)), v: r[p], color: p === 'all' ? col : PC[p],
      tip: `<b>${esc(r.k)}</b><br>${esc(r.g)} · ${esc(r.t)}${C.row(PC.h1, `H1: <b>${r.h1}</b>`)}${C.row(PC.q3, `Q3: <b>${r.q3}</b>`)}${C.row(PC.oct, `October: <b>${r.oct}</b>`)}` })) });
    const ch = blk.chronic, mx = d3.max(ch, r => r.all) || 1;
    document.getElementById('x-chtbl-' + kind).innerHTML = `<thead><tr><th>#</th><th>${isC ? (st.mode === 'site' ? 'Site' : 'Customer') : 'Fiber section'}</th><th>${isC ? (st.mode === 'site' ? 'Grid · most common type' : 'Sites · most common type') : 'Grid · sub-region · type · downtime'}</th><th class="num">H1</th><th class="num">Q3</th><th class="num">Oct</th><th class="num">Total</th></tr></thead><tbody>` +
      ch.map((r, i) => `<tr><td>${i + 1}</td><td class="cellname">${esc(r.k)}</td><td>${esc(r.g)}<span class="cellsub">${esc(r.t)}</span></td><td class="num"><span class="pch h1">${r.h1}</span></td><td class="num"><span class="pch q3">${r.q3}</span></td><td class="num"><span class="pch oct">${r.oct}</span></td><td class="num"><b>${r.all}</b><span class="inb"><i style="width:${r.all / mx * 100}%;background:${col}"></i></span></td></tr>`).join('') + '</tbody>';
    };
    return { kpis: kpiList, tools, html, draw };
  }
  /* ---------- KPI Impact Chain: LS -> Availability -> Complaints, Fiber cuts as external shock (chain.js) ---------- */
  pages.chain = function (C) {
    const view = document.getElementById('view');
    if (!window.KpiChain) { view.innerHTML = '<div class="empty-note">KPI chain module did not load. Hard refresh the page.</div>'; return; }
    KpiChain.mount(C, D, view);
  };

  /* ---------- Cost to Revenue Profitability ---------- */
  pages.profit = function (C) {
    document.getElementById('view').innerHTML = window.ProfitTab ? ProfitTab.html(D)
      : '<div class="empty-note">Profitability module did not load. Hard refresh the page.</div>';
  };

  /* ---------- CTR Savings: cost to revenue saving activities, Aug-25 to 2026 (ctr.js) ---------- */
  pages.ctr = function (C) {
    const view = document.getElementById('view');
    if (!window.CtrTab || !window.ApexCharts) { view.innerHTML = '<div class="empty-note">CTR module did not load. Hard refresh the page.</div>'; return; }
    CtrTab.mount(C, view);
  };

  /* ---------- Critical Alarms: weekly Huawei alarms, packet loss, TNL drops (alarms.js) ---------- */
  pages.alarms = function () {
    const view = document.getElementById('view');
    if (!window.AlarmsTab) { view.innerHTML = '<div class="empty-note">Critical Alarms module did not load. Hard refresh the page.</div>'; return; }
    AlarmsTab.mount(view);
  };

  pages['traffic-revenue'] = function () {
    const view = document.getElementById('view');
    if (!window.TrevTab || !window.ApexCharts) { view.innerHTML = '<div class="empty-note">Traffic &amp; Revenue module did not load. Hard refresh the page.</div>'; return; }
    view.innerHTML = TrevTab.html();
    TrevTab.init();
  };

  pages['fuel-cp'] = function () {
    const view = document.getElementById('view');
    const template = document.getElementById('fuel-cp-template');
    if (!template) { view.innerHTML = '<div class="empty-note">Fuel &amp; CP module did not load. Hard refresh the page.</div>'; return; }
    view.innerHTML = template.innerHTML;
    window.dispatchEvent(new CustomEvent('cross:page', { detail: { page: 'fuel-cp' } }));
  };

  /* ---------- 360° Peer & Cluster = LTE Traffic Migration Analysis (replaces the former 360° page) ---------- */
  /* ---------- 3D Network Map: complaint columns x availability + fiber cut arcs ---------- */
  pages.map3d = function (C) {
    const view = document.getElementById('view');
    if (!window.Geo3D) { view.innerHTML = '<div class="empty-note">3D map module did not load. Hard refresh the page.</div>'; return; }
    Geo3D.mount(C, view);
  };

  pages.cluster360 = function (C) {
    const view = document.getElementById('view');
    if (!window.LteMigration || !window.LTE_DATA) { view.innerHTML = '<div class="empty-note">LTE migration module did not load. Hard refresh the page.</div>'; return; }
    LteMigration.mount(view);
  };

  /* ---------- Insights headline cards: same 8 Central KPIs as the Grid Excellence dashboard ---------- */
  function gridKpis() {
    let K = null;
    try { const el = document.getElementById('grid-kpis'); K = el ? JSON.parse(el.textContent) : null; } catch (e) { K = null; }
    if (!K || !K.cen) return [];
    const c = K.cen, dl = K.delta || {}, GM = (K.months && K.months.length) ? K.months : MON;
    const n = v => (v == null || isNaN(v) ? null : Number(v));
    const int = v => (v == null ? '–' : Math.round(v).toLocaleString('en-US'));
    const Y25 = K.y25 || {};
    const sp = (arr, name, color, tone, f, key) => {
      const a = (arr || []).map(n), p = key && Y25[key] ? Y25[key].slice(0, a.length).map(n) : null;
      return a.filter(v => v != null).length > 1 ? { spark: a, sparkLabels: (a.length > GM.length ? MALL : GM).slice(0, a.length), sparkFmt: f, sparkName: `${name} 2026`, sparkColor: color, tone,
        ...(p && p.some(v => v != null) ? { sparkPrev: p, sparkPrevName: `${name} 2025` } : {}) } : { sparkColor: color, tone };
    };
    /* every card: big number = latest month, line under it = YTD, badge = the comparison of site/js/period.js and YoY (same as the Grid page) */
    const MALL = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const lastIx = a => { a = a || []; for (let i = a.length - 1; i >= 0; i--) if (n(a[i]) != null) return i; return -1; };
    const lastOf = a => { a = a || []; for (let i = a.length - 1; i >= 0; i--) if (n(a[i]) != null) return n(a[i]); return null; };
    const NOW = GM[GM.length - 1] || 'Oct';
    /* line under the Oct number: Jan–Oct 2026 monthly average */
    const ytdOf = a => { const v = (a || []).slice(0, GM.length).map(n).filter(x => x != null); return v.length ? v.reduce((x, y) => x + y, 0) / v.length : null; };
    const badge = (key, ser, lowerBetter, yoy) => {
      const o0 = yoy || dl[key] || {};
      const o = { oct25: o0.py !== undefined ? o0.py : o0.oct25, oct26: o0.now !== undefined ? o0.now : o0.oct26 };   /* Grid report: py / now (same month last year / this year) */
      const one = (lab, a, b) => {
        if (a == null || b == null || !a) return `<span><i>${lab}</i>–</span>`;
        const p = (b - a) / Math.abs(a) * 100, up = p >= 0, good = lowerBetter ? !up : up;
        return `<span class="${Math.abs(p) < 0.005 ? '' : good ? 'g' : 'b'}"><i>${lab}</i>${up ? '▲' : '▼'} ${Math.abs(p).toFixed(key === 'avl' ? 2 : 1)}%</span>`;
      };
      const T = Period.of(ser);
      return `<div class="k-dl${T && T.r.quarter ? ' q' : ''}" title="${T ? `${T.r.tag}: ${T.note || T.r.title} · YoY: ${MALL[T.li]}-25 vs ${MALL[T.li]}-26` : ''}">${one(T ? T.r.tag : 'MoM', T && T.a, T && T.b)}${o.oct26 != null ? one('YoY', o.oct25, o.oct26) : ''}</div>`;
    };
    const TG = K.score_target || 90, sc = K.scores || [], n90 = sc.filter(s => s >= TG).length, onT = sc.length ? n90 / sc.length * 100 : 0;
    const fe = K.fe || {};
    const YR = ((/(\d{4})\s*$/.exec((D.meta && D.meta.labels && D.meta.labels.all) || '') || [])[1] || '2026').slice(2);
    const nowOf = ser => (lastIx(ser) >= 0 && MALL[lastIx(ser)] ? MALL[lastIx(ser)] : NOW);   /* units run a month behind: their card names the month they have */
    const avgOf = ser => (lastIx(ser) >= GM.length ? mean_(ser) : ytdOf(ser));
    const mean_ = a => { const v = (a || []).map(n).filter(x => x != null); return v.length ? v.reduce((x, y) => x + y, 0) / v.length : null; };
    const TGT = { fuel: n((K.targets || {}).fuel) || 182, units: n((K.targets || {}).units) || 3425 };
    const row = (key, ser, label, unit, f, color, tone, lowerBetter, sparkF, yoy) => ({
      v: f(lastOf(ser)), unit, l: `${label} ${nowOf(ser)}-${YR}`, sub: `YTD ${f(n(c[key + '_ytd']) != null ? n(c[key + '_ytd']) : avgOf(ser))}${TGT[key] ? ` · target ${f(TGT[key])}` : ''}`,   /* YTD: the Grid report's own YTD (same as the Grid cards); fuel and units also show their target */ delta: badge(key, ser, lowerBetter, yoy), ...sp(ser, label, color, tone, sparkF || f, key) });
    const cpS = (D.complaints && (D.complaints.monthly_all || D.complaints.monthly)) || [],   /* every complaint, with or without a site ID */
    cuS = (D.ofc && D.ofc.monthly) || [];
    /* fiber-cut YoY on the same basis as the card (OFC cuts only); no YoY when the build has no OFC-only 2025 series */
    const c25 = ((((D.executive || {}).ofc_yoy) || []).find(y => y.year === 2025) || {}).ofc_monthly || [];
    if (c25.length) Y25.cuts = c25;   /* OFC cuts per month, 2025: the 2025 line on the Fiber Cuts card */
    const cutYoY = !c25.length ? null : cuS.length >= 11 ? { oct25: n(c25[cuS.length - 1]), oct26: n(cuS[cuS.length - 1]) }   /* report month, last year vs this year */
      : { oct25: n(c25[cuS.length - 1]), oct26: lastOf(cuS) };
    const k1 = v => (v == null ? '–' : f1(v / 1000));
    /* fuel: latest month = the Grid report's own Central value (Nov 145), the trend sheet's other months as they are */
    const fuelS = (fe.fuel || []).slice(), fLi = lastIx(fuelS);
    if (fLi >= 0 && n(c.fuel) != null) fuelS[fLi] = n(c.fuel);
    const fuelYoY = dl.fuel && fLi >= 0 ? { py: dl.fuel.py, now: fuelS[fLi] } : null;
    return [
      ...(!sc.length ? [] : [{ v: `${n90}`, unit: `/ ${sc.length}`, l: `Grids ≥ ${TG}%`, sub: `${Math.round(onT)}% on target`, progress: onT, marker: 90, tone: 't-green', sparkColor: '#16A34A' }]),
      row('avl', c.t_avl, 'Cell Availability%', '%', f2, '#2563EB', 't-blue', 0, v => f2(v) + '%'),
      row('ls', c.t_ls, 'Load Shedding (h)', ' hrs/day', f2, '#CA8A04', 't-gold', 1, v => f2(v) + ' hrs/day'),
      row('fuel', fuelS, 'Fuel Ltrs /site', ' Liter', int, '#16A34A', 't-green', 1, v => int(v) + ' Liter', fuelYoY),
      row('units', fe.units, 'CP Units /site', ' units', int, '#2563EB', 't-blue', 1, v => int(v) + ' units'),
      row('rev', c.t_rev, 'Revenue /site', ' K', k1, '#059669', 't-mint', 0, v => Math.round(v / 1000) + ' K'),
      row('data', c.t_data, 'Data GB /site/d', ' GB', int, '#E11D48', 't-rose', 0, v => Math.round(v) + ' GB'),
      row('voice', c.t_voice, 'Voice Erl /site/d', ' ERL', int, '#EA580C', 't-coral', 0, v => Math.round(v) + ' ERL'),
      row('cp', cpS, 'Customer Complaints', '', int, '#0EA5E9', 't-sky', 1),
      row('cuts', cuS, 'Fiber Cuts', '', int, '#991B1B', 't-red', 1, null, cutYoY),
    ];
  }

  /* ---------- Insights: Top 5 / Bottom 5 grids by customer complaints and by fiber cuts, latest month, MoM chip ---------- */
  function topBottomHtml(rows) {
    const MALL = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const KS = [{ k: 'c', n: 'Customer Complaints', color: '#0EA5E9' }, { k: 'o', n: 'Fiber Cuts', color: '#991B1B' }];
    const card = K => {
      const ix = d3.max(rows, g => { const s = g[K.k] || []; for (let i = s.length - 1; i >= 0; i--) if (s[i] != null) return i; return -1; });
      if (ix == null || ix < 0) return '';
      const PR = Period.rule(ix), LM = PR.to, PM = PR.from, fmt = v => d3.format(',')(PR.quarter ? Math.round(v * 10) / 10 : v);   /* what is compared: site/js/period.js */
      const R = rows.map(g => ({ g, v: Period.mean(g[K.k], PR.cur), p: Period.mean(g[K.k], PR.base) })).filter(r => r.v != null);
      const rate = r => (r.g.sites ? r.v / r.g.sites : 0);
      const best = [...R].sort((a, b) => a.v - b.v || rate(a) - rate(b)).slice(0, 5);
      const worst = [...R].sort((a, b) => b.v - a.v || rate(b) - rate(a)).slice(0, 5);
      const mx = d3.max(R, r => r.v) || 1;
      const chip = r => {
        if (r.p == null || !r.p) return `<span class="kc-chip sm nt" title="${PR.title}">–</span>`;
        const d = (r.v - r.p) / r.p * 100, cl = Math.abs(d) < 0.05 ? 'nt' : d < 0 ? 'g' : 'b';
        return `<span class="kc-chip sm ${cl}" title="${PR.title}: ${fmt(r.p)} → ${fmt(r.v)}">${cl === 'nt' ? '0%' : `${d > 0 ? '▲' : '▼'} ${Math.abs(d).toFixed(1)}%`}</span>`;
      };
      const li = (r, i, tone) => `<li><span class="kc-rk">${i + 1}</span><span class="kc-gn"><b>${esc(r.g.grid)}</b><small>${esc(r.g.sub)} · ${r.g.sites || '–'} sites</small></span>
        <span class="kc-bar"><i class="${tone}" style="width:${Math.max(4, r.v / mx * 100)}%"></i></span><span class="kc-v">${fmt(r.v)}</span>${chip(r)}</li>`;
      return `<article class="card c6 kc-rcard" style="--c:${K.color}"><div class="head"><div><h2>${K.n} · Top / Bottom 5 grids · ${LM}-26</h2></div><span class="badge">${PR.quarter ? '' : 'MoM '}${PM} → ${LM}${PR.quarter ? ' · per month' : ''}</span></div>
        <div class="kc-rank"><div><h4 class="g">Top 5 · fewest</h4><ol>${best.map((r, i) => li(r, i, 'g')).join('')}</ol></div>
        <div><h4 class="b">Bottom 5 · most</h4><ol>${worst.map((r, i) => li(r, i, 'b')).join('')}</ol></div></div></article>`;
    };
    const h = KS.map(card).join('');
    return h ? `<section class="grid">${h}</section>` : '';
  }

  /* ---------- Insights: complaints x fiber cuts, grid by grid, month by month (Grid link plots) ---------- */
  pages.executive = function (C) {
    const G = (D.gridlink && D.gridlink.grids) || [];
    if (!G.length) { document.getElementById('view').innerHTML = '<div class="empty-note">Grid-level monthly data is missing. Run <code>python manage.py build_cross_data</code> to create it.</div>'; return; }
    const GS = D.gridlink.subs || [], codes = {};
    ((D.network && D.network.grid_codes) || []).forEach(r => { codes[r.grid] = r; });
    const rate = (n, sites) => (sites ? n / sites * 100 : 0);
    const rows = [...G].filter(g => g.sites > 0 && (!Object.keys(codes).length || codes[g.grid])).sort((a, b) => b.c_total - a.c_total);
    const sel = st.grid !== 'all' && rows.find(g => g.grid === st.grid) ? st.grid : 'all';
    const one = sel === 'all' ? null : rows.find(g => g.grid === sel);
    const sumM = k => MON.map((_, i) => d3.sum(rows, g => g[k][i]));
    const cM = one ? one.c : sumM('c'), oM = one ? one.o : sumM('o');
    const both = rows.filter(g => g.c_total >= d3.median(rows, x => x.c_total) && g.o_total >= d3.median(rows, x => x.o_total));
    C.story([
      { c: CC, t: `<b>${both.length}</b> grids sit above the median on <b>both</b> complaints and fiber cuts` },
    ]);
    const hasL = window.GridLeague && GridLeague.ok(D), hasT = window.LtePerf && LtePerf.ok(D);
    /* Top / Bottom 5 grids sit under the sub-region scorecard (end of the league block) */
    document.getElementById('view').innerHTML = ((hasL || hasT)
      ? (hasL ? GridLeague.html(D) : '') + topBottomHtml(rows) + (hasT ? LtePerf.html(D) : '')
      : '<div class="empty-note">Grid data is missing. Rebuild the data so <code>network.league</code> and <code>network.grid_metrics</code> are created.</div>');
    if (hasL) GridLeague.draw(C, D);
    if (hasT) { try { LtePerf.draw(C, D); } catch (e) { console.error('LTE performance', e); } }
  };

  /* ---------- shell ---------- */
  function render() {
    let k = (location.hash || '#executive').slice(1); if (!pages[k]) k = 'executive';
    if (render.activePage !== k) {
      if (window.TrafficRevenue) TrafficRevenue.destroy();
      if (window.CeoOverview) CeoOverview.destroy();
      if (window.FuelCp) FuelCp.destroy();
      render.activePage = k;
    }
    document.querySelectorAll('#tabs a').forEach(a => { const on = a.dataset.k === k; a.classList.toggle('on', on); a.setAttribute('aria-current', on ? 'page' : 'false'); });
    document.getElementById('h1').textContent = HEAD[k][0]; document.getElementById('sub').textContent = HEAD[k][1];
    const customPage = k === 'traffic-revenue' || k === 'fuel-cp';
    const _xp = document.querySelector('.xperiod'); if (_xp) _xp.style.display = k === 'cluster360' || customPage ? 'none' : '';
    ['vals', 'pnote'].forEach(id => { const e = document.getElementById(id); if (e) e.style.display = customPage || k === 'map3d' || (id === 'vals' && k === 'cluster360') ? 'none' : ''; });
    const _hero = document.querySelector('.xhero'); if (_hero) _hero.style.display = '';
    document.title = (HEAD[k][0] || (TABS.find(t => t[0] === k) || [])[1] || 'Cross Analysis') + ' · RCTO Central Performance Hub';
    try {
      if (typeof initCharts !== 'function') throw new Error('app.js did not load (initCharts missing). Replace dashboard/static/dashboard/js/app.js with the latest version and hard refresh.');
      const C = initCharts({ theme: THEME, data: D });
      const need = ['chart', 'combo', 'bars', 'hbars', 'donut', 'scatter', 'kpis', 'story', 'withLegend', 'tip', 'row'].filter(n => !C[n]);
      if (need.length) throw new Error('Your app.js is older than this module needs; missing: ' + need.join(', ') + '. Replace dashboard/static/dashboard/js/app.js with the latest version.');
      /* every tab except Profitability, CTR and Critical Alarms shows the same 10 headline cards as Insights (MoM and YoY badges); a page's own kpis() call is ignored.
         Profitability has no headline cards; CTR keeps its own. */
      if (k === 'profit' || k === 'ctr' || k === 'alarms' || customPage) { const kp = document.getElementById('hero-kpis'); if (kp) kp.innerHTML = ''; pages[k](C); }
      else { C.kpis(gridKpis()); pages[k](Object.assign({}, C, { kpis: () => {} })); }
    } catch (err) {
      console.error(err);
      document.getElementById('view').innerHTML = '<div class="card c12" style="padding:24px"><h2>This page could not be drawn</h2><p class="empty-note">' + esc(err.message) + '</p></div>';
    }
  }
  const tabNav = document.getElementById('tabs');
  tabNav.innerHTML = TABS.map(t => `<a href="#${t[0]}" data-k="${t[0]}">${t[1]}</a>`).join('');
  /* keep every tab visible: shrink the buttons to icons, then slim the tabs, and only if still needed give the tabs their own row */
  function fitTabs() {
    const hd = document.querySelector('header.xbar'), tabs = document.getElementById('tabs'); if (!hd || !tabs) return;
    hd.classList.remove('xcompact', 'xtight', 'xwrap');
    const over = () => tabs.scrollWidth > tabs.clientWidth + 1;
    if (over()) { hd.classList.add('xcompact'); }
    if (over()) { hd.classList.add('xtight'); }
    if (over()) { hd.classList.remove('xcompact', 'xtight'); hd.classList.add('xwrap'); }
  }
  window.addEventListener('resize', fitTabs);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitTabs);
  fitTabs();
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-mode]'); if (!b) return;
    if (b.dataset.mode) st.mode = b.dataset.mode; render();
  });
  window.addEventListener('hashchange', () => { window.scrollTo(0, 0); render(); });
  render();
})();