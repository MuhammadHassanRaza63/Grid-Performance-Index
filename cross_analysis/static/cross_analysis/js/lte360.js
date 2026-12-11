/* 360° Peer & Cluster = LTE Traffic Migration Analysis (impacted sites -> neighbour absorption).
   Data comes from lte_data.js: Oct-26 vs Nov-26 (tools/build_lte_360_octnov.py from LTE_Traffic_Migration_Analysis_Nov26.xlsx).
   With a months{} block the header shows month buttons; the Oct vs Nov build has none. */
(function () {
  'use strict';
  const COL = { loss: '#2A78D6', u1: '#7FB3F0', u2: '#1BAF7A', warn: '#F59E0B', violet: '#8B5CF6', red: '#EF4444' };
  const ASSESS = [['No Observed Uplift', '#2563EB'], ['Low Observed Uplift', '#F59E0B'], ['High Observed Uplift', '#22A870'], ['Moderate Observed Uplift', '#8B5CF6'], ['No traffic loss', '#94A3B8']];
  const TERR = ['Urban', 'Rural', 'Highway', 'Sub urban'];
  const VIEWS = [['overview', 'Overview'], ['terrain', 'Terrain Analysis'], ['subregion', 'Sub-Region Analysis']];   /* Neighbor Detail and Methodology removed */
  const f0 = d3.format(',.0f'), f1 = v => d3.format(',.1f')(Math.round((v + 1e-7) * 10) / 10), f2 = v => d3.format(',.2f')(Math.round((v + 1e-9) * 100) / 100);
  const pc = v => (v === 0 ? '0%' : (v * 100).toFixed(1) + '%');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const kfmt = v => (v >= 1000 ? (v / 1000) + 'K' : String(v));
  const neutral = s => String(s || '').replace(/ASSUMPTION: not in sir's table, treated as Rural/i, 'Assumption: not in the reference table, treated as Rural').replace(/Sir's table \(Suburban\)/i, 'Reference table (Suburban)').replace(/Sir's table/i, 'Reference table').replace(/sir's script/gi, 'the reference script').replace(/sir's thresholds/gi, 'the reference thresholds').replace(/sir's table/gi, 'the reference table');

  const IC = {
    tower: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="9" r="2"/><path d="M7.8 5.2a6 6 0 0 0 0 7.6M16.2 5.2a6 6 0 0 1 0 7.6M4.9 2.9a10 10 0 0 0 0 12.2M19.1 2.9a10 10 0 0 1 0 12.2M12 11v10M9 21h6"/></svg>',
    bars: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="3" y="12" width="4" height="9" rx="1"/><rect x="10" y="4" width="4" height="17" rx="1"/><rect x="17" y="9" width="4" height="12" rx="1"/></svg>',
    trend: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="m7 15 4-5 3 3 5-7"/></svg>',
    down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v16M5 13l7 7 7-7"/></svg>',
    up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20V4M5 11l7-7 7 7"/></svg>',
    people: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="8.5" cy="8" r="3.2"/><circle cx="16.5" cy="8.6" r="2.6"/><path d="M2.5 19c0-3.4 2.7-5.6 6-5.6s6 2.2 6 5.6zM15 14.2c3.2-.3 6.5 1.2 6.5 4.8H16c0-1.9-.4-3.4-1-4.8z"/></svg>',
    db: '<svg viewBox="0 0 24 24" fill="currentColor"><ellipse cx="12" cy="5.5" rx="8" ry="3"/><path d="M4 8.5c0 1.7 3.6 3 8 3s8-1.3 8-3v4c0 1.7-3.6 3-8 3s-8-1.3-8-3zM4 14.5c0 1.7 3.6 3 8 3s8-1.3 8-3v4c0 1.7-3.6 3-8 3s-8-1.3-8-3z"/></svg>',
    growth: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="3" y="13" width="3.6" height="8" rx="1"/><rect x="8.8" y="9" width="3.6" height="12" rx="1"/><rect x="14.6" y="11" width="3.6" height="10" rx="1"/><path d="m4 9 5-4 3 2.4L19.5 2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    mount: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="m2 20 7-12 4 6 2.5-3.5L22 20z"/></svg>',
    pie: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M11 3a9 9 0 1 0 9 9h-9z"/><path d="M13 2.1V11h8.9A9 9 0 0 0 13 2.1z"/></svg>',
    table: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 4v16"/></svg>',
    cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg>',
    info: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1.1 15h-2.2v-6h2.2zM12 9.4a1.3 1.3 0 1 1 0-2.6 1.3 1.3 0 0 1 0 2.6z"/></svg>',
    list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/></svg>'
  };

  let host = null, SITES = null, bound = false, drawFns = [];
  const st = { view: 'overview', sub: 'All', terrain: 'All', assess: 'All', radius: 'initial', nSite: 'All', nZone: 'All', nQ: '' };

  function prep() {
    if (SITES) return;
    SITES = window.LTE_DATA.sites.map(r => ({ id: r[0], sub: r[1], grid: r[2], terrain: r[3], r1: r[4], r2: r[5], q1: r[6], oct: r[7], loss: r[8], n1: r[9], u1: r[10], a1: r[11], n2: r[12], u2: r[13], a2: r[14], assess: r[15] }));
  }
  const DAYS = () => window.LTE_DATA.days || 31;
  const BASE = () => window.LTE_DATA.base || 'Q1';   /* baseline month: Oct-26 (Oct vs Nov build) */
  const filtered = () => SITES.filter(s => (st.sub === 'All' || s.sub === st.sub) && (st.terrain === 'All' || s.terrain === st.terrain) && (st.assess === 'All' || s.assess === st.assess));
  function agg(rows) {
    const a = { sites: rows.length, q1: 0, oct: 0, loss: 0, u1: 0, u2: 0, n1: 0, n2: 0 };
    rows.forEach(s => { a.q1 += s.q1; a.oct += s.oct; a.loss += s.loss; a.u1 += s.u1; a.u2 += s.u2; a.n1 += s.n1; a.n2 += s.n2; });
    a.lossPct = a.q1 ? -a.loss / a.q1 : 0; a.chg = a.q1 ? (a.oct - a.q1) / a.q1 : 0;   /* chg: net traffic change baseline -> month */ a.a1 = a.loss ? a.u1 / a.loss : 0; a.a2 = a.loss ? a.u2 / a.loss : 0;
    a.monthLoss = a.loss * DAYS(); a.monthUp = a.u2 * DAYS();
    return a;
  }
  const group = (rows, key) => d3.group(rows, key);
  const subs = () => Array.from(new Set(SITES.map(s => s.sub))).sort();

  /* ------------------------------------------------------------------ tooltip */
  const tipEl = () => d3.select('#tip');
  function tipShow(html, ev) {
    const t = tipEl(); if (t.empty()) return;
    t.html(html).style('opacity', 1); const n = t.node(), pad = 14;
    let x = ev.clientX + pad, y = ev.clientY + pad;
    if (x + n.offsetWidth > innerWidth - 8) x = ev.clientX - n.offsetWidth - pad;
    if (y + n.offsetHeight > innerHeight - 8) y = ev.clientY - n.offsetHeight - pad;
    t.style('left', x + 'px').style('top', y + 'px');
  }
  const tipHide = () => tipEl().style('opacity', 0);
  const trow = (c, t) => `<div class="row"><i style="background:${c}"></i>${t}</div>`;

  /* ------------------------------------------------------------------ shell */
  const opts = (list, cur) => ['All', ...list].map(v => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(v)}</option>`).join('');
  function header() {
    return `<header class="lte-head"><span class="lte-sp"></span>
      <div class="lte-title"><span class="lte-logo">${IC.tower}</span><div><h1>LTE Traffic Migration Analysis</h1><p>${esc(window.LTE_DATA.region)} • ${window.LTE_DATA.base ? esc(window.LTE_DATA.base) + ' vs ' : ''}${esc(window.LTE_DATA.month)}</p></div></div>
      <div class="lte-actions">${Object.keys(window.LTE_DATA.months || {}).length > 1 ? Object.keys(window.LTE_DATA.months).map(m => `<button type="button" class="lte-chip lte-mon${m === window.LTE_DATA.month ? ' on' : ''}" data-month="${esc(m)}">${IC.cal}${esc(m)}</button>`).join('') : `<span class="lte-chip">${IC.cal}${esc(window.LTE_DATA.month)}</span>`}<button type="button" class="lte-ib" data-act="reset" title="Reset filters">${IC.refresh}</button></div></header>
      <nav class="lte-nav">${VIEWS.map(v => `<button type="button" data-v="${v[0]}" class="${st.view === v[0] ? 'on' : ''}">${v[1]}</button>`).join('')}</nav>`;
  }
  function filters() {
    if (st.view === 'method') return '';
    const terr = Array.from(new Set(SITES.map(s => s.terrain))).sort((a, b) => TERR.indexOf(a) - TERR.indexOf(b));
    const MS = Object.keys(window.LTE_DATA.months || {});
    const mon = MS.length > 1 ? `<span class="lte-months">${MS.map(m => `<button type="button" class="lte-chip lte-mon${m === window.LTE_DATA.month ? ' on' : ''}" data-month="${esc(m)}">${esc(m)}</button>`).join('')}</span>` : '';
    return `<div class="lte-filters">${mon}
      <label>Sub-Region:<select data-f="sub">${opts(subs(), st.sub)}</select></label>
      <label>Terrain:<select data-f="terrain">${opts(terr, st.terrain)}</select></label>
      <label>Assessment:<select data-f="assess">${opts(ASSESS.map(a => a[0]), st.assess)}</select></label>
      <span class="lte-radius">Radius:
        <label class="rd"><input type="radio" name="lte-rad" value="initial"${st.radius === 'initial' ? ' checked' : ''}><i></i>Initial</label>
        <label class="rd"><input type="radio" name="lte-rad" value="extended"${st.radius === 'extended' ? ' checked' : ''}><i></i>Extended</label></span>
      <button type="button" class="lte-ib" data-act="reset" title="Reset filters">${IC.refresh}</button></div>`;
  }
  const card = (cls, icon, title, body, extra) => `<section class="lte-card ${cls || ''}"><div class="lte-h"><span>${IC[icon] || ''}</span><h2>${title}</h2>${extra || ''}</div><div class="lte-b">${body}</div></section>`;
  const legend = items => `<div class="lte-leg">${items.map(i => `<span><i style="background:${i[1]}"></i>${i[0]}</span>`).join('')}</div>`;
  const empty = '<div class="lte-empty">No sites match the selected filters.</div>';

  /* ------------------------------------------------------------------ KPI cards */
  function kpi(cls, icon, label, value, dec, unit, sub, subCls, on) {
    return `<article class="lte-kpi ${cls}${on ? ' sel' : ''}"><span class="ic">${IC[icon]}</span><div><h3>${label}</h3><b><em data-n="${value}" data-d="${dec}">${dec ? f1(value) : f0(value)}</em>${unit ? `<small>${unit}</small>` : ''}</b>${sub ? `<p class="${subCls || ''}">${sub}</p>` : ''}</div></article>`;
  }
  function kpis(a) {
    return `<div class="lte-kpis">
      ${kpi('k-blue', 'tower', 'Impacted Sites', a.sites, 0, '', '')}
      ${kpi('k-green', 'bars', BASE() + ' Baseline Traffic', a.q1, 1, 'GB/day', '')}
      ${kpi('k-violet', 'trend', window.LTE_DATA.month + ' Traffic', a.oct, 1, 'GB/day', '')}
      ${kpi('k-red', 'down', 'Traffic Loss', a.loss, 1, 'GB/day', `<span class="neg">${a.q1 ? (a.lossPct * 100).toFixed(1) : '0.0'}% vs ${esc(BASE())}</span>`)}
      ${kpi('k-mint', 'up', 'Uplift • Initial Radius', a.u1, 1, 'GB/day', `${pc(a.a1)} absorption`, 'pos', st.radius === 'initial')}
      ${kpi('k-teal', 'up', 'Uplift • Extended Radius', a.u2, 1, 'GB/day', `${pc(a.a2)} absorption`, 'pos2', st.radius === 'extended')}</div>
      <div class="lte-strip">
        <div><span>${IC.people}</span>Initial neighbors: <b>${f0(a.n1)}</b></div><div><span>${IC.people}</span>Extended neighbors: <b>${f0(a.n2)}</b></div>
        <div><span>${IC.db}</span>Monthly loss: <b>${f0(a.monthLoss)} GB</b></div><div><span>${IC.growth}</span>Monthly uplift (extended): <b>${f0(a.monthUp)} GB</b></div></div>`;
  }

  /* ------------------------------------------------------------------ tables */
  function terrainRows(rows) {
    const g = group(rows, s => s.terrain);
    return TERR.filter(t => g.has(t)).map(t => Object.assign({ terrain: t }, agg(g.get(t))));
  }
  function terrainTable(rows) {
    const list = terrainRows(rows), tot = agg(rows);
    if (!list.length) return empty;
    return `<div class="lte-scroll"><table class="lte-tbl"><thead><tr><th>Terrain</th><th>Impacted Sites</th><th>Traffic Loss (GB/day)</th><th>Initial Uplift (GB/day)</th><th>Extended Uplift (GB/day)</th><th>Absorption Initial</th><th>Absorption Extended</th></tr></thead><tbody>
      ${list.map(r => `<tr><td>${r.terrain}</td><td>${f0(r.sites)}</td><td>${f2(r.loss)}</td><td>${f2(r.u1)}</td><td>${f2(r.u2)}</td><td>${pc(r.a1)}</td><td>${pc(r.a2)}</td></tr>`).join('')}
      <tr class="tot"><td>Total</td><td>${f0(tot.sites)}</td><td>${f2(tot.loss)}</td><td>${f2(tot.u1)}</td><td>${f2(tot.u2)}</td><td>${pc(tot.a1)}</td><td>${pc(tot.a2)}</td></tr></tbody></table></div>`;
  }
  const foot = () => { const R = window.LTE_DATA.radius; const parts = ['Urban', 'Rural', 'Highway', 'Sub urban'].filter(t => R[t]).map(t => `${t} ${R[t][0]}→${R[t][1]} km`); return `<p class="lte-foot"><span>${IC.info}</span>Monthly equivalent = daily average × ${DAYS()} days. Radius is terrain-based: ${parts.join(', ')}. Highway treated as Rural for radius assumptions.</p>`; };

  /* ------------------------------------------------------------------ charts (d3) */
  function mk(el, w, h) {
    d3.select(el).selectAll('*').remove();
    return d3.select(el).append('svg').attr('viewBox', `0 0 ${w} ${h}`).attr('width', '100%').attr('height', h).style('display', 'block').style('overflow', 'visible');
  }
  const txt = (g, x, y, t, o = {}) => g.append('text').attr('x', x).attr('y', y).attr('text-anchor', o.a || 'start').attr('dy', o.dy || '0.35em').style('font', `${o.w || 500} ${o.s || 12}px var(--font)`).style('fill', o.c || 'var(--ink)').text(t);

  function drawHBars(el, cats, series, o = {}) {      // cats: [label], series:[{name,color,vals[],fmt}]
    d3.select(el).selectAll('*').remove();
    const W = Math.max(300, el.clientWidth), m = { t: 8, r: 76, b: 30, l: o.l || 76 };
    const gh = o.fill ? Math.max(o.gh || 62, Math.min(120, (el.clientHeight - m.t - m.b) / cats.length)) : (o.gh || 62), H = cats.length * gh + m.t + m.b;
    const svg = mk(el, W, H), mx = o.max != null ? o.max : d3.max(series, s => d3.max(s.vals)) || 1;
    const x = d3.scaleLinear().domain([0, mx]).nice(5).range([m.l, W - m.r]);
    const ticks = x.ticks(5);
    ticks.forEach(t => { svg.append('line').attr('x1', x(t)).attr('x2', x(t)).attr('y1', m.t).attr('y2', H - m.b).style('stroke', 'var(--line)').attr('stroke-dasharray', '3 4'); txt(svg, x(t), H - m.b + 16, o.xfmt ? o.xfmt(t) : kfmt(t), { a: 'middle', s: 12, c: 'var(--muted)' }); });
    svg.append('line').attr('x1', m.l).attr('x2', m.l).attr('y1', m.t).attr('y2', H - m.b).style('stroke', 'var(--muted)').attr('opacity', .55);
    const bh = Math.min(13, (gh - 14) / series.length - 2), tot = series.length * bh + (series.length - 1) * 3;
    cats.forEach((c, i) => {
      const y0 = m.t + i * gh + (gh - tot) / 2;
      txt(svg, m.l - 10, m.t + i * gh + gh / 2, c, { a: 'end', s: 13, w: 600 });
      series.forEach((s, j) => {
        const v = s.vals[i], y = y0 + j * (bh + 3);
        const r = svg.append('rect').attr('x', m.l).attr('y', y).attr('height', bh).attr('rx', 3).attr('width', 0).attr('fill', s.color).style('cursor', 'pointer')
          .on('mousemove', ev => tipShow(`<b>${esc(c)}</b>${trow(s.color, `${s.name}: <b>${(s.fmt || f2)(v)}</b>`)}`, ev)).on('mouseleave', tipHide);
        r.transition().duration(750).delay(i * 60 + j * 70).attr('width', Math.max(v > 0 ? 2 : 0, x(v) - m.l));
        txt(svg, x(v) + 7, y + bh / 2, (s.fmt || f2)(v), { s: 12, w: 700 }).attr('opacity', 0).transition().duration(500).delay(i * 60 + j * 70 + 450).attr('opacity', 1);
      });
    });
  }

  function drawColumns(el, cats, series, o = {}) {      // cats: [{l, sub}]
    const W = Math.max(280, el.clientWidth), H = o.h || 270, m = { t: 26, r: 8, b: o.sub ? 50 : 34, l: 46 };
    const nb = (W - m.l - m.r) / cats.length * .72 / series.length; if (nb < 50 && series.length > 1) m.t = 60;
    const svg = mk(el, W, H), top = o.max != null ? o.max : d3.max(series, s => d3.max(s.vals)) || 1;
    const y = d3.scaleLinear().domain([0, top]).nice(5).range([H - m.b, m.t]);
    const fy = o.yfmt || kfmt;
    y.ticks(5).forEach(t => { svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(t)).attr('y2', y(t)).style('stroke', 'var(--line)').attr('stroke-dasharray', '3 4'); txt(svg, m.l - 8, y(t), fy(t), { a: 'end', s: 12, c: 'var(--muted)' }); });
    const x0 = d3.scaleBand().domain(d3.range(cats.length)).range([m.l, W - m.r]).paddingInner(.28).paddingOuter(.12);
    const x1 = d3.scaleBand().domain(d3.range(series.length)).range([0, x0.bandwidth()]).padding(.08);
    const bw = x1.bandwidth(), rot = bw < 50;
    cats.forEach((c, i) => {
      const cx = x0(i) + x0.bandwidth() / 2;
      txt(svg, cx, H - m.b + 16, c.l, { a: 'middle', s: 12.5, w: 600 }); if (o.sub) txt(svg, cx, H - m.b + 31, c.sub(i), { a: 'middle', s: 12, c: 'var(--muted)' });
      series.forEach((s, j) => {
        const v = s.vals[i], bx = x0(i) + x1(j), hh = Math.max(v > 0 ? 2 : 0, y(0) - y(v));
        const r = svg.append('rect').attr('x', bx).attr('width', bw).attr('rx', 3).attr('fill', (s.colors && s.colors[i]) || s.color).attr('y', y(0)).attr('height', 0).style('cursor', 'pointer')
          .on('mousemove', ev => tipShow(`<b>${esc(c.l)}</b>${trow((s.colors && s.colors[i]) || s.color, `${s.name}: <b>${(s.fmt || f2)(v)}</b>`)}`, ev)).on('mouseleave', tipHide);
        r.transition().duration(750).delay(i * 80 + j * 60).attr('y', y(0) - hh).attr('height', hh);
        const t = svg.append('text').attr('class', 'lte-vl').style('font', '700 11.5px var(--font)').style('fill', 'var(--ink)').attr('opacity', 0);
        if (rot) t.attr('transform', `translate(${bx + bw / 2},${y(0) - hh - 6}) rotate(-90)`).attr('dy', '0.35em').text((s.fmt || f2)(v));
        else t.attr('x', bx + bw / 2).attr('y', y(0) - hh - 7).attr('text-anchor', 'middle').text((s.fmt || f2)(v));
        t.transition().duration(500).delay(i * 80 + j * 60 + 500).attr('opacity', 1);
      });
    });
    svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(0)).attr('y2', y(0)).style('stroke', 'var(--muted)').attr('opacity', .6);
  }

  function drawDonut(el, rows) {
    const cnt = ASSESS.map(a => [a[0], a[1], rows.filter(s => s.assess === a[0]).length]);
    const total = rows.length, W = Math.max(280, el.clientWidth), H = 190, R = 88;
    d3.select(el).selectAll('*').remove();
    const wrap = d3.select(el).append('div').attr('class', 'lte-donut');
    const svg = wrap.append('svg').attr('viewBox', '0 0 190 190').attr('width', 190).attr('height', 190);
    const g = svg.append('g').attr('transform', 'translate(95,95)');
    /* same look as the RCTO FOPs donut: rounded segments with a gap, % inside, segment grows on hover */
    const arc = d3.arc().innerRadius(R * .64).outerRadius(R).cornerRadius(7), arcH = d3.arc().innerRadius(R * .62).outerRadius(R + 6).cornerRadius(7);
    const pie = d3.pie().sort(null).padAngle(.02).value(d => d[2])(cnt);
    g.selectAll('path').data(pie).join('path').attr('fill', d => d.data[1]).style('cursor', 'pointer')
      .on('mousemove', function (ev, d) { d3.select(this).attr('d', arcH); tipShow(`<b>${d.data[0]}</b>${trow(d.data[1], `${d.data[2]} sites · <b>${total ? (d.data[2] / total * 100).toFixed(1) : 0}%</b>`)}`, ev); })
      .on('mouseleave', function (ev, d) { d3.select(this).attr('d', arc(d)); tipHide(); })
      .transition().duration(900).attrTween('d', d => { const i = d3.interpolate({ startAngle: d.startAngle, endAngle: d.startAngle }, d); return t => arc(i(t)); });
    g.selectAll('text.pc').data(pie.filter(d => total && d.data[2] / total >= .05)).join('text').attr('class', 'pc').attr('pointer-events', 'none').attr('text-anchor', 'middle').attr('dy', 4)
      .attr('transform', d => `translate(${arc.centroid(d)})`).style('fill', '#fff').style('font', '700 12px var(--font)').text(d => Math.round(d.data[2] / total * 100) + '%');
    g.append('text').attr('text-anchor', 'middle').attr('y', 2).style('font', '800 30px var(--font)').style('fill', 'var(--ink)').text(f0(total));
    g.append('text').attr('text-anchor', 'middle').attr('y', 24).style('font', '700 14px var(--font)').style('fill', 'var(--ink)').text('Sites');
    wrap.append('ul').attr('class', 'lte-dl').selectAll('li').data(cnt).join('li').html(d => `<i style="background:${d[1]}"></i><span>${d[0]}</span><b>${d[2]}</b>`);
  }

  /* ------------------------------------------------------------------ views */
  function overview(rows, a) {
    const g = group(rows, s => s.sub), cats = subs().filter(s => g.has(s)), per = cats.map(c => agg(g.get(c)));
    const tg = terrainRows(rows);
    const L = [['Loss', COL.loss], ['Initial uplift', COL.u1], ['Extended uplift', COL.u2]];
    const html = `<div class="lte-grid">
        ${card('lte-a', 'bars', 'Traffic Loss &amp; Uplift by Sub-Region', rows.length ? `<div id="lte-c1" class="fill"></div>${legend(L)}` : empty)}
        <div class="lte-right">
          ${card('', 'mount', 'Uplift by Terrain (GB/day)', rows.length ? `<div id="lte-c2"></div>${legend(L)}` : empty)}
          <div class="lte-two">
            ${card('', 'pie', `Uplift Assessment • ${f0(a.sites)} Sites`, rows.length ? '<div id="lte-c3"></div>' : empty)}
            ${card('', 'bars', 'Absorption Improvement', rows.length ? '<div id="lte-c4"></div>' : empty)}
          </div>
        </div>
      </div>
      ${card('', 'table', 'Terrain Summary', terrainTable(rows))}${foot()}`;
    drawFns = [() => {
      if (!rows.length) return;
      drawColumns(host.querySelector('#lte-c2'), tg.map(t => ({ l: t.terrain, sub: i => `(${tg[i].sites} site${tg[i].sites === 1 ? '' : 's'})` })), [{ name: 'Loss', color: COL.loss, vals: tg.map(t => t.loss) }, { name: 'Initial uplift', color: COL.u1, vals: tg.map(t => t.u1) }, { name: 'Extended uplift', color: COL.u2, vals: tg.map(t => t.u2) }], { sub: true, h: 262 });
      drawDonut(host.querySelector('#lte-c3'), rows);
      const mx = Math.max(1, Math.ceil(Math.max(a.a1, a.a2) * 4) / 4);
      drawColumns(host.querySelector('#lte-c4'), [{ l: 'Initial' }, { l: 'Extended' }], [{ name: 'Absorption', color: COL.loss, colors: [COL.loss, COL.u2], vals: [a.a1, a.a2], fmt: pc }], { h: 190, max: mx, yfmt: v => Math.round(v * 100) + '%' });
      /* drawn last so it can fill the height the right-hand column has settled on */
      drawHBars(host.querySelector('#lte-c1'), cats, [{ name: 'Loss', color: COL.loss, vals: per.map(p => p.loss) }, { name: 'Initial uplift', color: COL.u1, vals: per.map(p => p.u1) }, { name: 'Extended uplift', color: COL.u2, vals: per.map(p => p.u2) }], { fill: true });
    }];
    return [kpis(a), html];
  }
  function terrainView(rows) {
    const R = window.LTE_DATA.radius, tg = terrainRows(rows), by = new Map(tg.map(t => [t.terrain, t]));
    const cards = TERR.map(t => {
      const r = by.get(t) || agg([]), rad = R[t] || [0, 0], w = v => Math.min(100, v * 100).toFixed(1);
      return `<article class="lte-tcard${r.sites ? '' : ' off'}"><div class="th"><b>${t}</b><span>${rad[0]} → ${rad[1]} km</span></div>
        <div class="tgrid"><div><small>Impacted sites</small><b>${f0(r.sites)}</b></div><div><small>Traffic loss</small><b>${f1(r.loss)}</b><em>GB/day</em></div><div><small>${esc(BASE())} → ${esc(window.LTE_DATA.month)}</small><b>${f0(r.q1)} → ${f0(r.oct)}</b></div><div><small>Change vs ${esc(BASE())}</small><b class="${r.chg < 0 ? 'neg' : 'pos'}">${r.chg > 0 ? '+' : ''}${(r.chg * 100).toFixed(1)}%</b></div></div>
        <div class="bar"><label>Initial absorption <b>${pc(r.a1)}</b></label><i><u style="width:${w(r.a1)}%;background:${COL.u1}"></u></i></div>
        <div class="bar"><label>Extended absorption <b>${pc(r.a2)}</b></label><i><u style="width:${w(r.a2)}%;background:${COL.u2}"></u></i></div></article>`;
    }).join('');
    const L = [['Loss', COL.loss], ['Initial uplift', COL.u1], ['Extended uplift', COL.u2]];
    const html = `<div class="lte-grid2">${card('', 'mount', 'Loss vs Uplift by Terrain (GB/day)', tg.length ? `<div id="lte-t1"></div>${legend(L)}` : empty)}
      ${card('', 'bars', 'Absorption % by Terrain', tg.length ? `<div id="lte-t2"></div>${legend([['Initial', COL.u1], ['Extended', COL.u2]])}` : empty)}</div>
      ${card('', 'table', 'Terrain Summary', terrainTable(rows))}${foot()}`;
    drawFns = [() => {
      if (!tg.length) return;
      drawColumns(host.querySelector('#lte-t1'), tg.map(t => ({ l: t.terrain, sub: i => `(${tg[i].sites} sites)` })), [{ name: 'Loss', color: COL.loss, vals: tg.map(t => t.loss) }, { name: 'Initial uplift', color: COL.u1, vals: tg.map(t => t.u1) }, { name: 'Extended uplift', color: COL.u2, vals: tg.map(t => t.u2) }], { sub: true, h: 280 });
      const mx = Math.max(1, d3.max(tg, t => Math.max(t.a1, t.a2)));
      drawHBars(host.querySelector('#lte-t2'), tg.map(t => t.terrain), [{ name: 'Initial', color: COL.u1, vals: tg.map(t => t.a1), fmt: pc }, { name: 'Extended', color: COL.u2, vals: tg.map(t => t.a2), fmt: pc }], { max: mx, gh: 64, xfmt: v => Math.round(v * 100) + '%' });
    }];
    return [`<div class="lte-tcards">${cards}</div>`, html];
  }

  function subView(rows) {
    const g = group(rows, s => s.sub), cats = subs().filter(s => g.has(s)), per = cats.map(c => Object.assign({ sub: c }, agg(g.get(c))));
    const mixCell = c => { const rs = g.get(c), n = rs.length; return `<div class="mix" title="Assessment mix">${ASSESS.map(a => { const k = rs.filter(s => s.assess === a[0]).length; return k ? `<u style="width:${k / n * 100}%;background:${a[1]}" title="${a[0]}: ${k}"></u>` : ''; }).join('')}</div>`; };
    const top = rows.slice().sort((a, b) => b.loss - a.loss).slice(0, 10);
    const html = `<div class="lte-grid2">${card('', 'bars', 'Traffic Loss by Sub-Region (GB/day)', per.length ? `<div id="lte-s1"></div>${legend([['Loss', COL.loss]])}` : empty)}
      ${card('', 'growth', 'Absorption % by Sub-Region', per.length ? `<div id="lte-s2"></div>${legend([['Initial', COL.u1], ['Extended', COL.u2]])}` : empty)}</div>
      ${card('', 'table', 'Sub-Region Summary', per.length ? `<div class="lte-scroll"><table class="lte-tbl"><thead><tr><th>Sub-Region</th><th>Sites</th><th>${esc(BASE())} (GB/day)</th><th>${esc(window.LTE_DATA.month)} (GB/day)</th><th>Loss (GB/day)</th><th>Change</th><th>Initial Uplift</th><th>Extended Uplift</th><th>Abs. Initial</th><th>Abs. Extended</th><th>Assessment mix</th></tr></thead><tbody>
        ${per.map(r => `<tr><td>${r.sub}</td><td>${r.sites}</td><td>${f2(r.q1)}</td><td>${f2(r.oct)}</td><td>${f2(r.loss)}</td><td class="${r.chg < 0 ? 'neg' : 'pos'}">${r.chg > 0 ? '+' : ''}${(r.chg * 100).toFixed(1)}%</td><td>${f2(r.u1)}</td><td>${f2(r.u2)}</td><td>${pc(r.a1)}</td><td>${pc(r.a2)}</td><td>${mixCell(r.sub)}</td></tr>`).join('')}</tbody></table></div>${legend(ASSESS.map(a => [a[0].replace(' Observed Uplift', ''), a[1]]))}` : empty)}
      ${card('', 'list', 'Top 10 Impacted Sites by Traffic Loss', top.length ? `<div class="lte-scroll"><table class="lte-tbl"><thead><tr><th>Site</th><th>Sub-Region</th><th>Grid</th><th>Terrain</th><th>${esc(BASE())}</th><th>${esc(window.LTE_DATA.month)}</th><th>Loss (GB/day)</th><th>Abs. Initial</th><th>Abs. Extended</th><th>Assessment</th></tr></thead><tbody>
        ${top.map(s => `<tr><td>${s.id}</td><td>${s.sub}</td><td>${s.grid}</td><td>${s.terrain}</td><td>${f2(s.q1)}</td><td>${f2(s.oct)}</td><td>${f2(s.loss)}</td><td>${pc(s.a1)}</td><td>${pc(s.a2)}</td><td><span class="tag" style="--c:${(ASSESS.find(a => a[0] === s.assess) || [0, '#64748b'])[1]}">${s.assess.replace(' Observed Uplift', '')}</span></td></tr>`).join('')}</tbody></table></div>` : empty)}`;
    drawFns = [() => {
      if (!per.length) return;
      drawHBars(host.querySelector('#lte-s1'), cats, [{ name: 'Loss', color: COL.loss, vals: per.map(p => p.loss) }], { gh: 46 });
      const mx = Math.max(1, d3.max(per, p => Math.max(p.a1, p.a2)));
      drawHBars(host.querySelector('#lte-s2'), cats, [{ name: 'Initial', color: COL.u1, vals: per.map(p => p.a1), fmt: pc }, { name: 'Extended', color: COL.u2, vals: per.map(p => p.a2), fmt: pc }], { max: mx, gh: 56, xfmt: v => Math.round(v * 100) + '%' });
    }];
    return ['', html];
  }

  function neighborRows(rows) {
    const ids = new Set(rows.map(s => s.id));
    const q = st.nQ.trim().toLowerCase();
    return window.LTE_DATA.neighbors.filter(n => ids.has(n[0]) && (st.nSite === 'All' || String(n[0]) === st.nSite) && (st.nZone === 'All' || n[6] === st.nZone)
      && (!q || String(n[0]).includes(q) || String(n[2]).includes(q) || String(n[3]).toLowerCase().includes(q))).sort((a, b) => b[11] - a[11] || a[5] - b[5]);
  }
  function neighborTable(rows) {
    const nr = neighborRows(rows), shown = nr.slice(0, 150), up = d3.sum(nr, n => n[11]);
    return `<div class="lte-nsum"><span><b>${f0(nr.length)}</b> neighbor rows</span><span>Allocated uplift <b>${f2(up)}</b> GB/day</span>${nr.length > 150 ? '<span class="muted">showing top 150 by allocated uplift</span>' : ''}</div>
      ${shown.length ? `<div class="lte-scroll tall"><table class="lte-tbl"><thead><tr><th>Impacted Site</th><th>Impacted Terrain</th><th>Neighbor Site</th><th>Grid</th><th>Neighbor Terrain</th><th>Distance (km)</th><th>Zone</th><th>${esc(BASE())} (GB/day)</th><th>${esc(window.LTE_DATA.month)} (GB/day)</th><th>Uplift Raw</th><th>Share Weight</th><th>Uplift Allocated</th></tr></thead><tbody>
      ${shown.map(n => `<tr><td>${n[0]}</td><td>${n[1]}</td><td>${n[2]}</td><td>${n[3]}</td><td>${n[4]}</td><td>${n[5].toFixed(2)}</td><td><span class="tag" style="--c:${n[6] === 'Initial' ? COL.u1 : COL.u2}">${n[6]}</span></td><td>${f2(n[7])}</td><td>${f2(n[8])}</td><td>${f2(n[9])}</td><td>${n[10]}</td><td class="${n[11] > 0 ? 'pos' : ''}">${f2(n[11])}</td></tr>`).join('')}</tbody></table></div>` : empty}`;
  }
  function neighborsView(rows) {
    const ids = rows.map(s => s.id).sort((a, b) => a - b);
    if (st.nSite !== 'All' && !ids.includes(+st.nSite)) st.nSite = 'All';
    const html = `<div class="lte-filters inner">
        <label>Impacted site:<select data-n="nSite"><option value="All">All (${ids.length})</option>${ids.map(i => `<option value="${i}"${String(i) === st.nSite ? ' selected' : ''}>${i}</option>`).join('')}</select></label>
        <label>Zone:<select data-n="nZone">${['All', 'Initial', 'Extended'].map(z => `<option${z === st.nZone ? ' selected' : ''}>${z}</option>`).join('')}</select></label>
        <label class="grow">Search:<input type="search" data-n="nQ" placeholder="Impacted / neighbor site or grid…" value="${esc(st.nQ)}"></label></div>
      ${card('', 'people', 'Neighbor Detail', `<div id="lte-nb">${neighborTable(rows)}</div>`)}`;
    drawFns = [];
    return ['', html];
  }

  function methodView() {
    const D = window.LTE_DATA, R = D.radius;
    const html = `<div class="lte-grid2">
      ${card('', 'info', 'Key Parameters', `<ul class="lte-kv"><li><span>Days in ${esc(D.month)} (monthly equivalent)</span><b>${D.days}</b></li><li><span>High Observed Uplift (extended absorption ≥)</span><b>${pc(D.thresholds.high || 0)}</b></li><li><span>Moderate Observed Uplift (extended absorption ≥)</span><b>${pc(D.thresholds.moderate || 0)}</b></li><li><span>Impacted sites</span><b>${SITES.length}</b></li><li><span>Neighbor rows analysed</span><b>${f0(D.neighbors.length)}</b></li></ul>`)}
      ${card('', 'tower', 'Radius by Terrain', `<table class="lte-tbl"><thead><tr><th>Terrain</th><th>Initial radius</th><th>Extended radius</th><th>Note</th></tr></thead><tbody>${Object.keys(R).map(t => `<tr><td>${esc(t)}</td><td>${R[t][0]} km</td><td>${R[t][1]} km</td><td>${esc(neutral(R[t][2]))}</td></tr>`).join('')}</tbody></table>`)}</div>
      ${card('', 'list', 'Method', `<ol class="lte-steps">${D.method.map(m => `<li>${esc(neutral(m.replace(/^\d+\.\s*/, '')))}</li>`).join('')}</ol>`)}`;
    drawFns = [];
    return ['', html];
  }

  /* ------------------------------------------------------------------ render */
  function countUp() {
    host.querySelectorAll('em[data-n]').forEach(el => {
      const to = +el.dataset.n, d = +el.dataset.d, fm = d ? f1 : f0, t0 = performance.now();
      const step = t => { const k = Math.min(1, (t - t0) / 700), e = 1 - Math.pow(1 - k, 3); el.textContent = fm(to * e); if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
  }
  function render() {
    if (!host || !host.isConnected) return;
    const rows = filtered(), a = agg(rows);
    /* one dashboard: Overview, then Terrain, then Sub-region (no title bar, no view tabs) */
    st.view = 'overview';
    const ov = overview(rows, a), dO = drawFns, tv = terrainView(rows), dT = drawFns, sv = subView(rows), dS = drawFns;
    drawFns = dO.concat(dT, dS);
    const F = foot(), TS = card('', 'table', 'Terrain Summary', terrainTable(rows));
    const sec = (title) => `<h2 class="lte-sec">${title}</h2>`;
    host.innerHTML = `<div class="lte">${ov[0]}${filters()}<div class="lte-body">${ov[1].replace(F, '')}
      ${sec('Terrain')}${tv[0]}${tv[1].replace(TS, '').replace(F, '')}
      ${sec('Sub-region')}${sv[1]}${F}</div></div>`;
    draw();
    countUp();
  }
  function draw() { drawFns.forEach(f => f()); }
  function updateNb() {
    const el = host.querySelector('#lte-nb'); if (!el) return;
    el.innerHTML = neighborTable(filtered());
  }

  function bind() {
    if (bound) return; bound = true;
    document.addEventListener('click', e => {
      if (!host || !host.contains(e.target) || !e.target.closest(".lte")) return;   /* #view is shared with other tabs (3D map uses data-v too) */
      const mb = e.target.closest('[data-month]');
      if (mb) { const D = window.LTE_DATA, m = D.months && D.months[mb.dataset.month]; if (!m || mb.dataset.month === D.month) return;   /* Oct-26 / Nov-26 switch */
        D.month = mb.dataset.month; D.sites = m.sites; D.neighbors = m.neighbors; D.days = m.days; SITES = null; prep(); render(); return; }
      const v = e.target.closest('[data-v]'); if (v) { st.view = v.dataset.v; render(); return; }
      if (e.target.closest('[data-act="reset"]')) { Object.assign(st, { sub: 'All', terrain: 'All', assess: 'All', radius: 'initial', nSite: 'All', nZone: 'All', nQ: '' }); render(); }
    });
    document.addEventListener('change', e => {
      if (!host || !host.contains(e.target) || !e.target.closest(".lte")) return;   /* #view is shared with other tabs (3D map uses data-v too) */
      const t = e.target;
      if (t.dataset.f) { st[t.dataset.f] = t.value; render(); }
      else if (t.name === 'lte-rad') { st.radius = t.value; render(); }
      else if (t.dataset.n && t.tagName === 'SELECT') { st[t.dataset.n] = t.value; updateNb(); }
    });
    document.addEventListener('input', e => {
      if (!host || !host.contains(e.target) || !e.target.closest(".lte")) return;   /* #view is shared with other tabs (3D map uses data-v too) */
      if (e.target.dataset.n === 'nQ') { st.nQ = e.target.value; updateNb(); }
    });
    let tm; window.addEventListener('resize', () => { clearTimeout(tm); tm = setTimeout(() => { if (host && host.isConnected) { draw(); } }, 160); });
  }

  window.LteMigration = {
    mount(el) { host = el; prep(); bind(); render(); }
  };
})();