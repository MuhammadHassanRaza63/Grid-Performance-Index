/* Availability & LS page · three extra dashboards (appended BELOW the existing content, nothing existing is touched)
     1. GPI Performance Index        (Availability / LS / FC, sub-region + trend)
     2. LTE Performance Dashboard    (traffic loss, uplift, absorption by sub-region / terrain)
     3. Availability & LS vs Fiber Cuts (RCTO Central, Oct-26, Jan-25 .. Oct-26 trend)
   Data: GPI_DEFAULT below is the Oct-26 snapshot. To feed live numbers later, put an object with the same
   shape in CROSS.gpi_dash (keys: gpi, lte, fc) and it replaces the matching block automatically. */
(function () {
  'use strict';
  const fmt = d3.format(','), f1 = d3.format(',.1f'), f2 = d3.format(',.2f');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const sgn = (v, f) => (v > 0 ? '+' : v < 0 ? '−' : '') + (f || f2)(Math.abs(v));
  const COL = { av: '#2F6BFF', ls: '#FF9A1F', fc: '#14B870', loss: '#1D4ED8', ini: '#60A5FA', ext: '#14B870', purple: '#8B5CF6', rose: '#E11D48' };

  /* ------------------------------------------------------------------ data */
  const MONTHS = (() => {
    const m = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], out = [];
    for (let i = 0; i < 22; i++) out.push(m[i % 12] + '-' + (25 + Math.floor(i / 12)));
    return out;
  })();
  const GPI_DEFAULT = {
    gpi: {
      region: 'Central Region', period: 'Oct-26',
      months: ['May-26', 'Jun-26', 'Jul-26', 'Aug-26', 'Sep-26', 'Oct-26'],
      trend: { avail: [99.21, 99.28, 99.38, 99.41, 99.47, 99.52], ls: [0.79, 0.72, 0.65, 0.59, 0.53, 0.48], fc: [96.80, 96.92, 97.05, 97.12, 97.18, 97.31] },
      kpi: { impacted: 177, fcSites: 172, avail: 99.52, ls: 0.48, fc: 97.31, compliance: 97.2, dAvail: 0.08, dLs: -0.08, dFc: 0.21 },
      subs: [
        { sub: 'Central-1', avail: 99.6, ls: 0.4, fc: 97.5, comp: 97.5 }, { sub: 'Central-2', avail: 99.5, ls: 0.5, fc: 97.2, comp: 97.2 },
        { sub: 'Central-3', avail: 99.4, ls: 0.6, fc: 97.1, comp: 97.1 }, { sub: 'Central-4', avail: 99.3, ls: 0.7, fc: 96.8, comp: 96.8 },
        { sub: 'Central-5', avail: 99.6, ls: 0.4, fc: 97.6, comp: 97.6 }, { sub: 'Central-6', avail: 99.7, ls: 0.3, fc: 97.8, comp: 97.8 }]
    },
    lte: {
      period: 'Oct-26', days: 31, baseline: 188626.4, current: 148072.2, impacted: 177, neighbors: { ini: 778, ext: 2244 },
      subs: [
        { sub: 'Central-1', loss: 3359.67, ini: 750.51, ext: 3863.07 }, { sub: 'Central-2', loss: 8202.56, ini: 212.54, ext: 1623.64 },
        { sub: 'Central-3', loss: 13120.83, ini: 2307.50, ext: 6379.13 }, { sub: 'Central-4', loss: 3059.20, ini: 474.17, ext: 645.68 },
        { sub: 'Central-5', loss: 11048.66, ini: 3342.75, ext: 9308.74 }, { sub: 'Central-6', loss: 1763.26, ini: 7580.36, ext: 13602.59 }],
      terrain: [
        { t: 'Urban', sites: 87, loss: 20655.68, ini: 1518.33, ext: 9918.42 }, { t: 'Rural', sites: 76, loss: 16690.71, ini: 12096.02, ext: 23219.60 },
        { t: 'Highway', sites: 13, loss: 2880.59, ini: 1053.48, ext: 2284.83 }, { t: 'Sub urban', sites: 1, loss: 327.20, ini: 0, ext: 0 }],
      assess: [{ k: 'No Observed Uplift', n: 88, c: '#2F6BFF' }, { k: 'Low Observed Uplift', n: 45, c: '#FF9A1F' }, { k: 'High Observed Uplift', n: 35, c: '#14B870' }, { k: 'Moderate Observed Uplift', n: 9, c: '#8B5CF6' }]
    },
    fc: {
      period: 'Oct-26', region: 'RCTO CENTRAL',
      kpi: { sites: 7335, availSites: 7292, avail: 98.93, lsSites: 7300, ls: 3.55, unique: 614, ofc: 549, nonOfc: 65, b98: 1014, b95: 351 },
      cmp: { avail: [98.22, 98.37], ls: [3.21, 3.71], fc: [4995, 6634], dAvail: 0.14 },
      subs: [
        { sub: 'Central-1', sites: 1207, avail: 99.16, ls: 3.42, fc: 313 }, { sub: 'Central-2', sites: 1510, avail: 98.84, ls: 3.37, fc: 71 },
        { sub: 'Central-3', sites: 1768, avail: 99.08, ls: 3.13, fc: 54 }, { sub: 'Central-4', sites: 821, avail: 99.10, ls: 3.44, fc: 8 },
        { sub: 'Central-5', sites: 1322, avail: 98.57, ls: 3.92, fc: 148 }, { sub: 'Central-6', sites: 664, avail: 98.89, ls: 4.68, fc: 20 }],
      /* monthly series Jan-25 .. Oct-26. PLACEHOLDER shaped to match the totals above (Jan-Oct 2025 = 4,995, Jan-Oct 2026 = 6,634, Oct-26 = 614) */
      approx: true,
      trend: {
        months: MONTHS,
        avail: [98.70, 98.75, 98.88, 99.00, 98.97, 99.04, 99.06, 99.02, 99.05, 99.03, 99.02, 99.04, 99.03, 99.02, 99.04, 99.03, 99.05, 99.01, 99.04, 98.98, 99.06, 98.93],
        fc: [420, 480, 520, 470, 430, 500, 530, 560, 540, 545, 510, 480, 660, 640, 690, 700, 630, 720, 650, 610, 720, 614]
      }
    }
  };

  /* ------------------------------------------------------------------ small UI helpers */
  const tile = (tone, head, val, sub) => `<div class="kpi-ref ${tone}"><div class="k-head">${head}</div><div class="k-val">${val}</div><div class="k-sub">${sub || '&nbsp;'}</div></div>`;
  const delta = (v, unit, goodUp) => {
    if (v == null) return '<span>—</span>';
    const good = goodUp ? v > 0 : v < 0;
    return `<span class="${v === 0 ? '' : good ? 'up' : 'dn'}">${v > 0 ? '▲' : v < 0 ? '▼' : '•'} ${sgn(v)}${unit || ''}</span>`;
  };
  const card = (cls, title, body, badge) => `<article class="card ${cls}"><div class="head"><div><h2>${title}</h2></div>${badge ? `<span class="badge neutral">${badge}</span>` : ''}</div>${body}</article>`;
  const banner = (id, title, sub, period, ctl) => `<div class="gd-banner" id="${id}-top"><div class="gd-bt"><h2>${title}</h2><p>${sub}</p></div>
    <div class="gd-ctl">${ctl || ''}<span class="gd-per"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>${period}</span></div></div>`;
  const sel = (key, label, opts, cur) => `<label class="gd-f"><span>${label}</span><select class="xsearch" data-f="${key}">${opts.map(o => `<option value="${esc(o)}"${o === cur ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`;
  const radio = (key, label, opts, cur) => `<div class="gd-f"><span>${label}</span><div class="gd-seg" data-r="${key}">${opts.map(o => `<button type="button" class="vchip${o === cur ? ' on' : ''}" data-v="${esc(o)}" aria-pressed="${o === cur}">${esc(o)}</button>`).join('')}</div></div>`;
  const insight = (tone, head, val, sub) => `<div class="gd-ins ${tone}"><b>${head}</b><strong>${val}</strong><em>${sub || ''}</em></div>`;

  /* ------------------------------------------------------------------ chart helpers (built on the shared C.chart shell) */
  function gbars(C, el, cats, series, o = {}) {
    const vis = series.filter(s => !s.hidden), showVals = window.__vals !== false;
    const host = document.querySelector(el), wTot = Math.max(200, host ? host.clientWidth : 400) - (o.l || 42) - 10;
    const bw = (wTot / cats.length) * 0.78 / Math.max(1, vis.length);
    const rot = showVals && bw < (o.rotBelow || 30);
    const lf = s => s.lfmt || s.fmt || fmt;
    const maxLen = d3.max(vis, s => d3.max(s.values, v => String(lf(s)(v)).length)) || 4;
    C.chart(el, { h: o.h || 270, m: { t: rot ? Math.min(90, 14 + Math.ceil(maxLen * 6.3)) : 24, r: 10, b: 34, l: o.l || 42 } }, (g, w, h) => {
      const x0 = d3.scaleBand().domain(d3.range(cats.length)).range([0, w]).padding(0.22);
      const x1 = d3.scaleBand().domain(d3.range(vis.length || 1)).range([0, x0.bandwidth()]).padding(0.08);
      const hi = o.max != null ? o.max : (d3.max(vis, s => d3.max(s.values)) || 1) * 1.1;
      const y = d3.scaleLinear().domain([0, hi]).nice().range([h, 0]);
      y.ticks(4).forEach(t => {
        g.append('line').attr('x1', 0).attr('x2', w).attr('y1', y(t)).attr('y2', y(t)).style('stroke', 'var(--line)').attr('stroke-dasharray', '2 5');
        g.append('text').attr('class', 'axis').attr('x', -8).attr('y', y(t) + 4).attr('text-anchor', 'end').style('fill', '#66739A').attr('font-size', 11).text((o.yfmt || fmt)(t));
      });
      cats.forEach((c, i) => {
        const lines = String(c).split('\n');
        lines.forEach((ln, k) => g.append('text').attr('class', 'axis').attr('x', x0(i) + x0.bandwidth() / 2).attr('y', h + 18 + k * 13).attr('text-anchor', 'middle').style('fill', '#66739A').attr('font-size', 12).text(ln));
      });
      vis.forEach((s, j) => {
        g.selectAll(null).data(s.values.map((v, i) => ({ v, i }))).join('rect').attr('x', d => x0(d.i) + x1(j)).attr('width', x1.bandwidth()).attr('rx', 4).attr('fill', s.color)
          .attr('y', d => y(d.v)).attr('height', d => Math.max(d.v > 0 ? 1.5 : 0, h - y(d.v)))
          .on('mousemove', (ev, d) => C.tip.show(`<b>${esc(cats[d.i]).replace('\n', ' · ')}</b>${C.row(s.color, `${esc(s.name)}: <b>${(s.fmt || fmt)(d.v)}</b>`)}${s.extra ? s.extra(d.i) : ''}`, ev)).on('mouseleave', C.tip.hide);
        if (showVals) g.selectAll(null).data(s.values.map((v, i) => ({ v, i }))).join('text').attr('class', 'lbl').attr('pointer-events', 'none')
          .style('font-size', rot ? '9.5px' : '10.5px').attr('text-anchor', rot ? 'start' : 'middle').attr('dy', rot ? '0.35em' : null)
          .attr('transform', d => rot ? `translate(${x0(d.i) + x1(j) + x1.bandwidth() / 2},${y(d.v) - 5}) rotate(-90)` : `translate(${x0(d.i) + x1(j) + x1.bandwidth() / 2},${y(d.v) - 6})`)
          .text(d => lf(s)(d.v));
      });
    });
  }

  function hgbars(C, el, cats, series, o = {}) {
    const vis = series.filter(s => !s.hidden), rowH = o.rowH || 20 * Math.max(1, vis.length) + 18;
    C.chart(el, { h: cats.length * rowH + 28, m: { t: 4, r: 66, b: 22, l: o.l || 74 } }, (g, w) => {
      const y0 = d3.scaleBand().domain(d3.range(cats.length)).range([0, cats.length * rowH]).padding(0.16);
      const y1 = d3.scaleBand().domain(d3.range(vis.length || 1)).range([0, y0.bandwidth()]).padding(0.1);
      const x = d3.scaleLinear().domain([0, (d3.max(vis, s => d3.max(s.values)) || 1) * 1.02]).nice().range([0, w]);
      x.ticks(4).forEach(t => {
        g.append('line').attr('x1', x(t)).attr('x2', x(t)).attr('y1', 0).attr('y2', cats.length * rowH).style('stroke', 'var(--line)').attr('stroke-dasharray', '2 5');
        g.append('text').attr('class', 'axis').attr('x', x(t)).attr('y', cats.length * rowH + 16).attr('text-anchor', 'middle').style('fill', '#66739A').attr('font-size', 11).text(d3.format('~s')(t));
      });
      cats.forEach((c, i) => g.append('text').attr('class', 'lbl').attr('x', -10).attr('text-anchor', 'end').attr('y', y0(i) + y0.bandwidth() / 2 + 4).text(c));
      vis.forEach((s, j) => {
        g.selectAll(null).data(s.values.map((v, i) => ({ v, i }))).join('rect').attr('x', 0).attr('y', d => y0(d.i) + y1(j)).attr('height', y1.bandwidth()).attr('rx', 3).attr('fill', s.color)
          .attr('width', d => Math.max(d.v > 0 ? 2 : 0, x(d.v)))
          .on('mousemove', (ev, d) => C.tip.show(`<b>${esc(cats[d.i])}</b>${C.row(s.color, `${esc(s.name)}: <b>${f2(d.v)} GB/day</b>`)}`, ev)).on('mouseleave', C.tip.hide);
        if (window.__vals !== false) g.selectAll(null).data(s.values.map((v, i) => ({ v, i }))).join('text').attr('class', 'lbl').attr('pointer-events', 'none').style('font-size', '10.5px')
          .attr('x', d => x(d.v) + 6).attr('y', d => y0(d.i) + y1(j) + y1.bandwidth() / 2 + 3.5).text(d => d3.format(',.2f')(d.v));
      });
    });
  }

  /* multi-line, optional right axis (axis:'r'), fixed domains, value labels above/below each point */
  function lineChart(C, el, labels, series, o = {}) {
    const vis = series.filter(s => !s.hidden), n = labels.length;
    C.chart(el, { h: o.h || 270, m: { t: 18, r: o.rdomain ? 46 : 14, b: 30, l: 44 } }, (g, w, h) => {
      const x = d3.scalePoint().domain(d3.range(n)).range([0, w]).padding(0.35);
      const yl = d3.scaleLinear().domain(o.domain).range([h, 0]);
      const yr = o.rdomain ? d3.scaleLinear().domain(o.rdomain).range([h, 0]) : null;
      yl.ticks(o.ticks || 5).forEach(t => {
        g.append('line').attr('x1', 0).attr('x2', w).attr('y1', yl(t)).attr('y2', yl(t)).style('stroke', 'var(--line)').attr('stroke-dasharray', '2 5');
        g.append('text').attr('class', 'axis').attr('x', -8).attr('y', yl(t) + 4).attr('text-anchor', 'end').style('fill', '#66739A').attr('font-size', 11).text((o.yfmt || fmt)(t));
      });
      if (yr) yr.ticks(o.ticks || 5).forEach(t => g.append('text').attr('class', 'axis').attr('x', w + 8).attr('y', yr(t) + 4).style('fill', '#66739A').attr('font-size', 11).text(fmt(t)));
      labels.forEach((l, i) => { if (!o.every || (n - 1 - i) % o.every === 0) g.append('text').attr('class', 'axis').attr('x', x(i)).attr('y', h + 20).attr('text-anchor', 'middle').style('fill', '#66739A').attr('font-size', 11).text(l); });
      const showV = window.__vals !== false && o.labels !== false;
      vis.forEach(s => {
        const yy = s.axis === 'r' && yr ? yr : yl, ln = d3.line().x((d, i) => x(i)).y(d => yy(d)).curve(d3.curveMonotoneX);
        g.append('path').attr('d', ln(s.values)).attr('fill', 'none').attr('stroke', s.color).attr('stroke-width', 2.6).attr('stroke-linecap', 'round');
        g.selectAll(null).data(s.values).join('circle').attr('cx', (d, i) => x(i)).attr('cy', d => yy(d)).attr('r', 3.6).attr('fill', s.color).attr('stroke', 'var(--card)').attr('stroke-width', 1.5);
        if (showV) g.selectAll(null).data(s.values).join('text').attr('class', 'lbl').attr('pointer-events', 'none').style('font-size', '10.5px').style('paint-order', 'stroke').style('stroke', 'var(--card)').style('stroke-width', 3)
          .attr('text-anchor', 'middle').attr('x', (d, i) => x(i)).attr('y', d => yy(d) + (s.pos === 'below' ? 17 : -9)).text(d => (s.fmt || f2)(d) + (s.suffix || ''));
      });
      const guide = g.append('line').attr('y1', 0).attr('y2', h).style('stroke', 'var(--ink)').attr('opacity', 0).attr('stroke-dasharray', '3 4');
      g.append('g').selectAll('rect').data(d3.range(n)).join('rect').attr('x', i => x(i) - x.step() / 2).attr('width', x.step()).attr('height', h).attr('fill', 'transparent')
        .on('mousemove', (ev, i) => { guide.attr('x1', x(i)).attr('x2', x(i)).attr('opacity', 0.25);
          C.tip.show(`<b>${labels[i]}</b>` + vis.map(s => C.row(s.color, `${esc(s.name)}: <b>${(s.fmt || f2)(s.values[i])}${s.suffix || ''}</b>`)).join(''), ev); })
        .on('mouseleave', () => { guide.attr('opacity', 0); C.tip.hide(); });
    });
  }

  /* ================================================================== 1 · GPI Performance Index */
  function drawGpi(C, host, G, st) {
    const subNames = G.subs.map(r => r.sub), one = st.sub === 'All' ? null : G.subs.find(r => r.sub === st.sub);
    const K = G.kpi, cur = one ? { avail: one.avail, ls: one.ls, fc: one.fc, comp: one.comp } : { avail: K.avail, ls: K.ls, fc: K.fc, comp: K.compliance };
    const dd = one ? null : { a: K.dAvail, l: K.dLs, f: K.dFc };
    const tr = G.trend, last = G.months.length - 1;
    const up = a => a.every((v, i) => !i || v >= a[i - 1]), dn = a => a.every((v, i) => !i || v <= a[i - 1]);
    const overall = (up(tr.avail) && dn(tr.ls) && up(tr.fc)) ? `Improving ${G.months.length} months in a row` : 'Mixed movement';
    host.innerHTML = banner('gd-gpi', 'GPI · Performance Index', `${esc(G.region)} · ${esc(G.period)} · Availability, Load Shedding and FC`, esc(G.period),
      sel('sub', 'Sub-Region', ['All', ...subNames], st.sub)) +
      `<div class="gd-kpis">
        ${tile('t-blue', 'Impacted sites', one ? '—' : fmt(K.impacted), one ? 'site split not available by sub-region' : 'sites in scope')}
        ${tile('t-green', `Avail. (${esc(G.period)})`, f2(cur.avail) + '%', dd ? delta(dd.a, '%', true) + ' vs prev. month' : esc(st.sub))}
        ${tile('t-gold', `LS (${esc(G.period)})`, f2(cur.ls) + '%', dd ? delta(dd.l, '%', false) + ' vs prev. month' : esc(st.sub))}
        ${tile('t-coral', `FC (${esc(G.period)})`, f2(cur.fc) + '%', dd ? delta(dd.f, '%', true) + ' vs prev. month' : esc(st.sub))}
        ${tile('t-mint', 'FC sites', one ? '—' : fmt(K.fcSites), one ? 'site split not available by sub-region' : `${fmt(K.impacted - K.fcSites)} fewer than impacted`)}
        ${tile('t-teal', 'FC compliance', f1(cur.comp) + '%', one ? esc(st.sub) : 'FC sites ÷ impacted sites')}
      </div>
      <section class="grid">
        ${card('c6', 'Availability, LS and FC · monthly trend', '<div class="chart" id="gd-g-trend"></div>')}
        ${card('c6', 'Performance comparison by sub-region', '<div class="chart" id="gd-g-sub"></div>')}
      </section>
      <section class="grid">
        ${card('c5', 'Key insights', `<div class="gd-insg">
          ${insight('ok', 'Availability vs FC', `${f2(cur.avail)}% vs ${f2(cur.fc)}%`, `gap ${f2(cur.avail - cur.fc)}%`)}
          ${insight('warn', 'LS trend', f2(cur.ls) + '%', dd ? delta(dd.l, '%', false) + ' vs prev. month' : esc(st.sub))}
          ${insight('info', 'FC sites', one ? '—' : fmt(K.fcSites), one ? '' : `≈ ${f1(K.compliance)}% compliance`)}
          ${insight('ok', 'Overall trend', one ? '—' : overall, one ? '' : `${esc(G.months[0])} → ${esc(G.months[last])}`)}
        </div>`)}
        ${card('c7', 'Detailed metrics', `<div class="table-wrap"><table class="tbl" id="gd-g-met"></table></div>`)}
      </section>
      <section class="grid">${card('c12', 'Sub-region performance', `<div class="table-wrap"><table class="tbl" id="gd-g-subtbl"></table></div>`)}</section>`;

    C.withLegend('#gd-g-trend', [{ key: 'av', label: 'Availability', color: COL.av }, { key: 'ls', label: 'LS', color: COL.ls }, { key: 'fc', label: 'FC', color: COL.fc }], hd =>
      lineChart(C, '#gd-g-trend', G.months, [
        { name: 'Availability', color: COL.av, values: tr.avail, suffix: '%', hidden: hd.has('av') },
        { name: 'LS', color: COL.ls, values: tr.ls, suffix: '%', pos: 'above', hidden: hd.has('ls') },
        { name: 'FC', color: COL.fc, values: tr.fc, suffix: '%', pos: 'below', hidden: hd.has('fc') }], { domain: [0, 100], yfmt: v => v + '%', h: 270 }));
    C.withLegend('#gd-g-sub', [{ key: 'av', label: 'Availability', color: COL.av }, { key: 'ls', label: 'LS', color: COL.ls }, { key: 'fc', label: 'FC', color: COL.fc }], hd =>
      gbars(C, '#gd-g-sub', subNames, [
        { name: 'Availability', color: COL.av, values: G.subs.map(r => r.avail), fmt: v => f1(v) + '%', lfmt: v => f1(v), hidden: hd.has('av') },
        { name: 'LS', color: COL.ls, values: G.subs.map(r => r.ls), fmt: v => f1(v) + '%', lfmt: v => f1(v), hidden: hd.has('ls') },
        { name: 'FC', color: COL.fc, values: G.subs.map(r => r.fc), fmt: v => f1(v) + '%', lfmt: v => f1(v), hidden: hd.has('fc') }],
        { h: 270, max: 100, yfmt: v => v + '%' }));

    document.getElementById('gd-g-met').innerHTML = '<thead><tr><th>Metric</th><th class="num">Availability</th><th class="num">LS</th><th class="num">FC</th></tr></thead><tbody>' + [
      [`${esc(G.period)} value`, f2(cur.avail) + '%', f2(cur.ls) + '%', f2(cur.fc) + '%'],
      ['vs previous month', dd ? sgn(dd.a) + '%' : '—', dd ? sgn(dd.l) + '%' : '—', dd ? sgn(dd.f) + '%' : '—'],
      ['Total sites', one ? '—' : fmt(K.impacted), one ? '—' : fmt(K.impacted), one ? '—' : fmt(K.fcSites)],
      ['Compliance', '–', '–', f1(cur.comp) + '%']].map(r => `<tr><td><b>${r[0]}</b></td><td class="num">${r[1]}</td><td class="num">${r[2]}</td><td class="num">${r[3]}</td></tr>`).join('') + '</tbody>';
    const mx = d3.max(G.subs, r => r.fc);
    document.getElementById('gd-g-subtbl').innerHTML = '<thead><tr><th>Sub-Region</th><th class="num">Availability</th><th class="num">LS</th><th class="num">FC</th><th class="num">FC compliance</th></tr></thead><tbody>' +
      G.subs.map(r => `<tr class="${one && one.sub === r.sub ? 'gd-hl' : ''}"><td class="cellname">${esc(r.sub)}</td><td class="num">${f2(r.avail)}%</td><td class="num">${f2(r.ls)}%</td><td class="num">${f2(r.fc)}%<span class="inb"><i style="width:${r.fc / mx * 100}%;background:${COL.fc}"></i></span></td><td class="num">${f1(r.comp)}%</td></tr>`).join('') + '</tbody>';
  }

  /* ================================================================== 2 · LTE Performance */
  function drawLte(C, host, L, st) {
    const days = L.days, loss = L.baseline - L.current, lossPct = loss / L.baseline * 100;
    const sumK = k => d3.sum(L.terrain, r => r[k]), tIni = sumK('ini'), tExt = sumK('ext'), tLoss = sumK('loss');
    const aIni = tIni / tLoss * 100, aExt = tExt / tLoss * 100, ab = (a, b) => (b ? a / b * 100 : 0);
    const subs = st.sub === 'All' ? L.subs : L.subs.filter(r => r.sub === st.sub);
    const ter = st.terrain === 'All' ? L.terrain : L.terrain.filter(r => r.t === st.terrain);
    const showIni = st.radius !== 'Extended', showExt = st.radius !== 'Initial';
    const tot = L.assess.reduce((a, b) => a + b.n, 0);
    host.innerHTML = banner('gd-lte', 'LTE Performance Dashboard', `${esc('Central Region')} · ${esc(L.period)} · traffic loss vs neighbour uplift`, esc(L.period),
      sel('sub', 'Sub-Region', ['All', ...L.subs.map(r => r.sub)], st.sub) + sel('terrain', 'Terrain', ['All', ...L.terrain.map(r => r.t)], st.terrain) +
      radio('radius', 'Radius', ['Both', 'Initial', 'Extended'], st.radius)) +
      `<div class="gd-kpis">
        ${tile('t-blue', 'Impacted sites', fmt(L.impacted), 'sites with traffic loss')}
        ${tile('t-green', 'Q1 baseline traffic', fmt(Math.round(L.baseline * 10) / 10) , 'GB/day')}
        ${tile('t-teal', `${esc(L.period)} traffic`, fmt(Math.round(L.current * 10) / 10), 'GB/day')}
        ${tile('t-coral', 'Traffic loss', f1(loss), `GB/day · <span class="dn">▼ −${f1(lossPct)}% vs Q1</span>`)}
        ${tile('t-blue', 'Uplift · initial radius', f1(tIni), `GB/day · ${f1(aIni)}% absorption`)}
        ${tile('t-mint', 'Uplift · extended radius', f1(tExt), `GB/day · ${f1(aExt)}% absorption`)}
      </div>
      <div class="gd-strip"><span><b>Initial neighbours:</b> ${fmt(L.neighbors.ini)}</span><span><b>Extended neighbours:</b> ${fmt(L.neighbors.ext)}</span>
        <span><b>Monthly loss:</b> ${fmt(Math.round(loss * days))} GB</span><span><b>Monthly uplift (extended):</b> ${fmt(Math.round(tExt * days))} GB</span></div>
      <section class="grid">
        ${card('c7', 'Traffic loss & uplift by sub-region (GB/day)', '<div class="chart" id="gd-l-sub"></div>')}
        ${card('c5', 'Uplift by terrain (GB/day)', '<div class="chart" id="gd-l-ter"></div>')}
      </section>
      <section class="grid">
        ${card('c7', `Uplift assessment · ${tot} sites`, `<div class="gd-donut"><div class="chart" id="gd-l-don"></div><ul class="gd-lg">${L.assess.map(a => `<li><i style="background:${a.c}"></i><span>${esc(a.k)}</span><b>${a.n}</b></li>`).join('')}</ul></div>`)}
        ${card('c5', 'Absorption improvement', '<div class="chart" id="gd-l-abs"></div>')}
      </section>
      <section class="grid">${card('c12', 'Terrain summary & comparison', '<div class="table-wrap"><table class="tbl" id="gd-l-tbl"></table></div>')}</section>
      <div class="gd-keyline"><b>Key insight:</b> the extended radius provides <b>${f1(aExt)}%</b> absorption, with <b>${fmt(Math.round(tExt * 10) / 10)} GB/day</b> uplift, mitigating the <b>${fmt(Math.round(tLoss * 10) / 10)} GB/day</b> traffic loss (initial radius: ${f1(aIni)}%).</div>`;

    const ser = hd => [
      { name: 'Loss', color: COL.loss, values: subs.map(r => r.loss), hidden: hd.has('l') },
      { name: 'Initial uplift', color: COL.ini, values: subs.map(r => r.ini), hidden: hd.has('i') || !showIni },
      { name: 'Extended uplift', color: COL.ext, values: subs.map(r => r.ext), hidden: hd.has('e') || !showExt }];
    C.withLegend('#gd-l-sub', [{ key: 'l', label: 'Loss', color: COL.loss }, { key: 'i', label: 'Initial uplift', color: COL.ini }, { key: 'e', label: 'Extended uplift', color: COL.ext }], hd =>
      hgbars(C, '#gd-l-sub', subs.map(r => r.sub), ser(hd)));
    const ts = hd => [
      { name: 'Loss', color: COL.loss, values: ter.map(r => r.loss), fmt: f2, hidden: hd.has('l') },
      { name: 'Initial uplift', color: COL.ini, values: ter.map(r => r.ini), fmt: f2, hidden: hd.has('i') || !showIni },
      { name: 'Extended uplift', color: COL.ext, values: ter.map(r => r.ext), fmt: f2, hidden: hd.has('e') || !showExt }];
    C.withLegend('#gd-l-ter', [{ key: 'l', label: 'Loss', color: COL.loss }, { key: 'i', label: 'Initial uplift', color: COL.ini }, { key: 'e', label: 'Extended uplift', color: COL.ext }], hd =>
      gbars(C, '#gd-l-ter', ter.map(r => `${r.t}\n(${r.sites} site${r.sites === 1 ? '' : 's'})`), ts(hd), { h: 290, l: 48, yfmt: d3.format('~s'), rotBelow: 44 }));
    C.donut('#gd-l-don', { h: 210, labels: L.assess.map(a => a.k), values: L.assess.map(a => a.n), colors: L.assess.map(a => a.c), center: 'Sites' });
    const ab2 = [{ l: 'Initial', v: aIni, c: COL.ini }, { l: 'Extended', v: aExt, c: COL.ext }];
    C.bars('#gd-l-abs', { h: 240, labels: ab2.map(a => a.l), values: ab2.map(a => a.v), colors: ab2.map(a => a.c), vfmt: v => f1(v) + '%', yfmt: v => v + '%',
      tip: i => `<b>${ab2[i].l} radius</b> · ${f1(ab2[i].v)}% of lost traffic absorbed` });

    const row = (n, s, lo, ini, ext, hl) => `<tr class="${hl ? 'gd-tot' : ''}"><td class="cellname">${esc(n)}</td><td class="num">${fmt(s)}</td><td class="num">${f2(lo)}</td><td class="num">${f2(ini)}</td><td class="num">${f2(ext)}</td><td class="num">${f1(ab(ini, lo))}%</td><td class="num">${f1(ab(ext, lo))}%</td></tr>`;
    document.getElementById('gd-l-tbl').innerHTML = '<thead><tr><th>Terrain</th><th class="num">Impacted sites</th><th class="num">Traffic loss (GB/day)</th><th class="num">Initial uplift (GB/day)</th><th class="num">Extended uplift (GB/day)</th><th class="num">Absorption initial</th><th class="num">Absorption extended</th></tr></thead><tbody>' +
      ter.map(r => row(r.t, r.sites, r.loss, r.ini, r.ext)).join('') + row('Total', d3.sum(ter, r => r.sites), d3.sum(ter, r => r.loss), d3.sum(ter, r => r.ini), d3.sum(ter, r => r.ext), true) + '</tbody>';
  }

  /* ================================================================== 3 · Availability & LS vs Fiber Cuts */
  function drawFc(C, host, F, st) {
    const K = F.kpi, S = F.subs, T = F.trend, cm = F.cmp;
    const hiFc = [...S].sort((a, b) => b.fc - a.fc), loAv = [...S].sort((a, b) => a.avail - b.avail)[0], hiLs = [...S].sort((a, b) => b.ls - a.ls)[0];
    const fcPct = (cm.fc[1] / cm.fc[0] - 1) * 100;
    const subSites = d3.sum(S, r => r.sites);
    host.innerHTML = banner('gd-fc', 'Availability & LS vs Fiber Cuts', `${esc(F.region)} · ${esc(F.period)} · Jan-25 to Oct-26 comparison`, esc(F.period)) +
      `<div class="gd-kpis gd-kpis8">
        ${tile('t-blue', 'Total sites', fmt(K.sites), 'RCTO Central')}
        ${tile('t-green', `${esc(F.period)} avg availability`, f2(K.avail) + '%', `${fmt(K.availSites)} sites with availability`)}
        ${tile('t-gold', `${esc(F.period)} avg LS`, f2(K.ls), `${fmt(K.lsSites)} sites with LS`)}
        ${tile('t-coral', `${esc(F.period)} unique FC tickets`, fmt(K.unique), 'unique ticket IDs')}
        ${tile('t-teal', 'OFC tickets', fmt(K.ofc), f1(K.ofc / K.unique * 100) + '% of FC tickets')}
        ${tile('t-mint', 'Non-OFC tickets', fmt(K.nonOfc), f1(K.nonOfc / K.unique * 100) + '% of FC tickets')}
        ${tile('t-rose', 'Sites below 98% availability', fmt(K.b98), f1(K.b98 / K.availSites * 100) + '% of sites')}
        ${tile('t-amber', 'Sites below 95% availability', fmt(K.b95), f1(K.b95 / K.availSites * 100) + '% of sites')}
      </div>
      <section class="grid">
        ${card('c5', 'Jan–Oct comparison · 2025 vs 2026', `<div class="gd-cmp">
          <div><span>Avg availability</span><b>${f2(cm.avail[0])}% → ${f2(cm.avail[1])}%</b><em class="up">▲ ${sgn(cm.dAvail)}%</em></div>
          <div><span>Avg LS</span><b>${f2(cm.ls[0])} → ${f2(cm.ls[1])}</b><em class="dn">▲ ${sgn(cm.ls[1] - cm.ls[0])}</em></div>
          <div><span>Unique FC tickets</span><b>${fmt(cm.fc[0])} → ${fmt(cm.fc[1])}</b><em class="dn">▲ ${sgn(fcPct, f1)}%</em></div></div>`)}
        ${card('c7', `${esc(F.period)} sub-region comparison`, '<div class="table-wrap"><table class="tbl" id="gd-f-tbl"></table></div>')}
      </section>
      <section class="grid">
        ${card('c7', 'Monthly trend (Jan-25 – Oct-26)', '<div class="chart" id="gd-f-trend"></div>')}
        ${card('c5', 'FC ticket mix', `<div class="chart" id="gd-f-don"></div><div class="gd-lg2"><span><i style="background:#2F6BFF"></i>OFC <b>${fmt(K.ofc)}</b> (${f1(K.ofc / K.unique * 100)}%)</span><span><i style="background:#FF9A1F"></i>Non-OFC <b>${fmt(K.nonOfc)}</b> (${f1(K.nonOfc / K.unique * 100)}%)</span></div>`)}
      </section>
      <section class="grid">
        ${card('c12', 'Jan–Oct · 2025 vs 2026', '<div class="gd-mini3"><div><h4>Availability</h4><div class="chart" id="gd-f-m1"></div></div><div><h4>LS</h4><div class="chart" id="gd-f-m2"></div></div><div><h4>FC tickets</h4><div class="chart" id="gd-f-m3"></div></div></div>')}
      </section>
      <section class="grid">${card('c12', 'Key insights', `<div class="gd-insg gd-ins4">
        ${insight('ok', `${esc(hiFc[0].sub)}: ${fmt(hiFc[0].fc)} FC tickets`, 'highest', f1(hiFc[0].fc / K.unique * 100) + '% of all unique FC tickets')}
        ${insight('info', `${esc(hiFc[1].sub)}: ${fmt(hiFc[1].fc)} FC tickets`, '2nd highest', f1(hiFc[1].fc / K.unique * 100) + '% of all unique FC tickets')}
        ${insight('warn', `${esc(loAv.sub)}: lowest sub-region average availability`, f2(loAv.avail) + '%', 'vs ' + f2(K.avail) + '% region average')}
        ${insight('purple', `${esc(hiLs.sub)}: highest average LS`, f2(hiLs.ls), 'vs ' + f2(K.ls) + ' region average')}</div>`)}</section>
      <p class="gd-note">Aligned comparison window: Jan-2025 to Oct-2026; FC records dated Nov-2026 excluded. FC counts use unique ticket IDs. Duration totals excluded because source duration values do not consistently reconcile with TT timestamps.${F.approx ? ' The monthly trend line is a placeholder shaped to the Jan–Oct totals shown above until the workbook feed is connected (CROSS.gpi_dash.fc.trend).' : ''}</p>`;

    document.getElementById('gd-f-tbl').innerHTML = '<thead><tr><th>Sub-Region</th><th class="num">Sites with availability</th><th class="num">Avg availability</th><th class="num">Avg LS</th><th class="num">Unique FC tickets</th></tr></thead><tbody>' +
      S.map(r => `<tr><td class="cellname">${esc(r.sub)}</td><td class="num">${fmt(r.sites)}</td><td class="num">${f2(r.avail)}%</td><td class="num">${f2(r.ls)}</td><td class="num">${fmt(r.fc)}<span class="inb"><i style="width:${r.fc / hiFc[0].fc * 100}%;background:${COL.ext}"></i></span></td></tr>`).join('') +
      `<tr class="gd-tot"><td class="cellname">Total</td><td class="num">${fmt(subSites)}</td><td class="num">–</td><td class="num">–</td><td class="num">–</td></tr></tbody>`;

    C.withLegend('#gd-f-trend', [{ key: 'a', label: 'Avg Availability (%)', color: COL.av }, { key: 'f', label: 'Unique FC Tickets', color: COL.fc }], hd =>
      lineChart(C, '#gd-f-trend', T.months, [
        { name: 'Avg Availability (%)', color: COL.av, values: T.avail, suffix: '%', hidden: hd.has('a') },
        { name: 'Unique FC Tickets', color: COL.fc, values: T.fc, fmt: fmt, axis: 'r', hidden: hd.has('f') }],
        { domain: [97.5, 99.5], rdomain: [0, 800], yfmt: v => f1(v) + '%', labels: false, every: 3, h: 290, ticks: 4 }));
    C.donut('#gd-f-don', { h: 200, labels: ['OFC', 'Non-OFC'], values: [K.ofc, K.nonOfc], colors: ['#2F6BFF', '#FF9A1F'], center: 'Total' });
    const mini = (id, vals, f) => C.bars(id, { h: 190, labels: ['2025', '2026'], values: vals, colors: [COL.loss, COL.ini], vfmt: f, yfmt: () => '', small: true, tip: i => `<b>${i ? '2026' : '2025'}</b> · ${f(vals[i])}` });
    mini('#gd-f-m1', cm.avail, v => f2(v) + '%'); mini('#gd-f-m2', cm.ls, f2); mini('#gd-f-m3', cm.fc, fmt);
  }

  /* ------------------------------------------------------------------ mount */
  function mount(C, D, view) {
    const src = D.gpi_dash || {}, G = src.gpi || GPI_DEFAULT.gpi, L = src.lte || GPI_DEFAULT.lte, F = src.fc || GPI_DEFAULT.fc;
    view.insertAdjacentHTML('beforeend',
      `<div class="gd-root" id="gd-root">
        <div class="gd-jump"><span>More dashboards</span>
          <button type="button" data-to="gd-gpi-top">GPI Performance Index</button><button type="button" data-to="gd-lte-top">LTE Performance</button><button type="button" data-to="gd-fc-top">Availability &amp; LS vs Fiber Cuts</button></div>
        <div class="gd-sec" id="gd-s1"></div><div class="gd-sec" id="gd-s2"></div><div class="gd-sec" id="gd-s3"></div></div>`);
    const root = document.getElementById('gd-root');
    const S = { gpi: { sub: 'All' }, lte: { sub: 'All', terrain: 'All', radius: 'Both' }, fc: {} };
    const wire = (host, st, redraw) => {
      host.querySelectorAll('select[data-f]').forEach(s => s.addEventListener('change', () => { st[s.dataset.f] = s.value; redraw(); }));
      host.querySelectorAll('.gd-seg button').forEach(b => b.addEventListener('click', () => { st[b.parentNode.dataset.r] = b.dataset.v; redraw(); }));
    };
    const r1 = () => { const h = document.getElementById('gd-s1'); drawGpi(C, h, G, S.gpi); wire(h, S.gpi, r1); };
    const r2 = () => { const h = document.getElementById('gd-s2'); drawLte(C, h, L, S.lte); wire(h, S.lte, r2); };
    const r3 = () => { drawFc(C, document.getElementById('gd-s3'), F, S.fc); };
    [r1, r2, r3].forEach(fn => { try { fn(); } catch (e) { console.error(e); } });
    root.querySelectorAll('.gd-jump button').forEach(b => b.addEventListener('click', () => { const t = document.getElementById(b.dataset.to); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
  }
  window.GpiDash = { mount, DEFAULT: GPI_DEFAULT };
})();