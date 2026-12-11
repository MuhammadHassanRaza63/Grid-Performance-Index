/* Insights page · LTE Performance (moved from the old Availability & LS tab).
   Flow: Q3 baseline -> Oct traffic -> traffic loss -> neighbour uplift -> net gap, then where it happens
   (sub-region, terrain) and how well neighbours absorb it.
   Data: window.LTE_Q3 (Oct-26 vs Nov-26: baseline Oct-26, loss = max(0, Oct - Nov) per site), else CROSS.gpi_dash.lte / GpiDash.DEFAULT.lte. */
(function () {
  'use strict';
  const fmt = d3.format(','), f1 = d3.format(',.1f');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const k1 = v => (Math.abs(v) >= 1000 ? f1(v / 1000) + 'k' : f1(v));
  const COL = { base: '#64748B', cur: '#2563EB', loss: '#E11D48', ini: '#38BDF8', ext: '#10B981', gap: '#F59E0B' };
  const st = { r: 'ext', m: null };   /* m = compared month ('Oct-26' / 'Nov-26'), null = the latest */

  /* Q3-26 avg vs Oct-26 (tools/build_lte_q3.py, same method as the migration workbook); Q1 snapshot only as fallback */
  const raw = D => window.LTE_Q3 || (D.gpi_dash && D.gpi_dash.lte) || (window.GpiDash && GpiDash.DEFAULT && GpiDash.DEFAULT.lte) || null;
  const data = D => { const L = raw(D); return L && L.months && st.m && L.months[st.m] ? L.months[st.m] : L; };
  const B = () => { const L = data(window.CROSS || {}); return (L && L.base) || 'Q1'; };
  const BA = () => (/^Q\d$/.test(B()) ? B() + ' avg' : B());   /* 'Q3 avg' for a quarter baseline, 'Oct-26' for a month */
  const ok = D => { const L = data(D); return !!(L && L.subs && L.terrain); };

  function calc(L) {
    const loss = d3.sum(L.terrain, r => r.loss), ini = d3.sum(L.terrain, r => r.ini), ext = d3.sum(L.terrain, r => r.ext);
    const up = st.r === 'ext' ? ext : ini;
    return { loss, ini, ext, up, abs: loss ? up / loss * 100 : 0, gap: Math.max(0, loss - up), drop: L.baseline ? (L.baseline - L.current) / L.baseline * 100 : 0 };
  }

  function html(D) { const L = data(D); return L ? `<div id="lp-wrap">${inner(D)}</div>` : ''; }
  function inner(D) {
    const L = data(D), MS = Object.keys((raw(D) || {}).months || {});
    const mchips = MS.length > 1 ? `<div class="xtool kc-stool" id="lp-month">${MS.map(m => `<button type="button" class="vchip${m === L.period ? ' on' : ''}" data-m="${m}">${esc(m)}</button>`).join('')}</div>` : '';
    return `<div class="kc-sec lp-sec" id="lp-top"><span>LTE</span><h3>LTE Performance</h3><em>${BA()} vs ${esc(L.period)} · GB/day</em><i></i>
        ${mchips}<div class="xtool kc-stool" id="lp-radius"><button type="button" class="vchip" data-r="ini">Initial radius</button><button type="button" class="vchip" data-r="ext">Extended radius</button></div></div>
      <section class="grid"><article class="card c12 lp-flowcard"><div class="head"><div><h2>Where the traffic went · ${BA()} → ${esc(L.period)}</h2></div><span class="badge neutral">${fmt(L.impacted)} impacted sites</span></div><div class="lp-flow" id="lp-flow"></div><div class="lp-note" id="lp-note"></div></article></section>
      <section class="grid">
        <article class="card c7"><div class="head"><div><h2>Where the ${B()} traffic is in ${esc(L.period)}</h2></div><span class="badge neutral" id="lp-bridge-b"></span></div><div class="chart" id="lp-bridge"></div><div class="lp-bfoot" id="lp-bfoot"></div></article>
        <article class="card c5"><div class="head"><div><h2>Uplift assessment · ${esc(L.period)}</h2></div><span class="badge neutral">${fmt(d3.sum(L.assess || [], a => a.n))} sites</span></div><div class="lp-don"><div class="chart" id="lp-don"></div><div class="lp-dlist" id="lp-dlist"></div></div></article>
      </section>
      <section class="grid">
        <article class="card c7"><div class="head"><div><h2>Sub-region · loss vs uplift · ${B()} → ${esc(L.period)}</h2></div></div><div class="chart" id="lp-sub"></div>
          <div class="legend static"><span><i style="background:${COL.loss}"></i>Traffic loss</span><span><i id="lp-sub-lg" style="background:${COL.ext}"></i><b id="lp-sub-lgt">Uplift</b></span></div></article>
        <article class="card c5"><div class="head"><div><h2>Terrain · ${B()} → ${esc(L.period)}</h2></div></div><div class="lp-ter" id="lp-ter"></div></article>
      </section>
      <section class="grid"><article class="card c12"><div class="head"><div><h2>Terrain summary · ${B()} → ${esc(L.period)}</h2></div></div><div class="tscroll"><table class="tbl lp-tbl" id="lp-tbl"></table></div></article></section>`;
  }

  function flow(L, K) {
    const rname = st.r === 'ext' ? 'extended' : 'initial';
    const node = (c, lab, val, unit, sub, cls) => `<div class="lp-node ${cls || ''}" style="--c:${c}"><small>${lab}</small><b>${val}<u>${unit || ''}</u></b><em>${sub}</em></div>`;
    const arr = t => `<div class="lp-arr"><span>${t || ''}</span></div>`;
    document.getElementById('lp-flow').innerHTML =
      node(COL.base, `${BA()}`, fmt(Math.round(L.baseline)), ' GB/day', 'LTE traffic, impacted cells') + arr() +
      node(COL.cur, `${esc(L.period)} traffic`, fmt(Math.round(L.current)), ' GB/day', (K.drop >= 0 ? `<span class="lp-dn">▼ ${f1(K.drop)}%</span>` : `<span class="lp-up">▲ ${f1(-K.drop)}%</span>`) + ` vs ${B()}`) + arr() +
      node(COL.loss, 'Traffic loss', fmt(Math.round(K.loss)), ' GB/day', L.dropped != null ? `${fmt(L.dropped)} of ${fmt(L.impacted)} sites dropped` : `${fmt(L.impacted)} impacted sites`, 'lp-hot') + arr(`${fmt(L.neighbors[st.r])}<br>neighbours`) +
      node(st.r === 'ext' ? COL.ext : COL.ini, `Neighbour uplift · ${rname}`, fmt(Math.round(K.up)), ' GB/day', `<span class="lp-up">${f1(K.abs)}% absorbed</span>`) + arr() +
      node(COL.gap, 'Net gap', fmt(Math.round(K.gap)), ' GB/day', `${fmt(Math.round(K.gap * (L.days || 30)))} GB in the month`);
    document.getElementById('lp-note').innerHTML =
      `<span><i style="background:${COL.ini}"></i>Initial radius absorbs <b>${f1(K.ini / K.loss * 100)}%</b></span>` +
      `<span><i style="background:${COL.ext}"></i>Extended radius absorbs <b>${f1(K.ext / K.loss * 100)}%</b></span>` +
      `<span>Monthly loss <b>${fmt(Math.round(K.loss * (L.days || 30)))} GB</b></span>`;
  }

  /* Where baseline traffic is now: kept on the same sites / moved to neighbours / lost (shares of Q1) */
  function bridge(C, L, K) {
    const Q = L.baseline, upC = st.r === 'ext' ? COL.ext : COL.ini;
    const parts = [
      { k: 'kept', n: 'Stayed on the same sites', s: `${L.period} traffic`, v: L.current, c: COL.cur },
      { k: 'moved', n: 'Moved to neighbour sites', s: `${fmt(L.neighbors[st.r])} neighbours · ${st.r === 'ext' ? 'extended' : 'initial'} radius`, v: K.up, c: upC },
      { k: 'lost', n: 'Lost from the network', s: 'not seen anywhere', v: Math.max(0, Q - L.current - K.up), c: COL.gap }];
    const kept = (L.current + K.up) / Q * 100;
    document.getElementById('lp-bridge-b').textContent = `${B()} = ${k1(Q)} GB/day`;
    const host = document.getElementById('lp-bridge');
    host.innerHTML = `<div class="lp-sb"><div class="lp-ring"><svg viewBox="0 0 200 200" id="lp-ring-svg"></svg>
        <div class="lp-rc"><b>${f1(kept)}<u>%</u></b><span>of ${B()} traffic<br>still on the network</span></div></div>
      <div class="lp-rows">${parts.map(p => `<div class="lp-row" style="--c:${p.c}">
          <div class="lp-rt"><i></i><div><b>${p.n}</b><small>${p.s}</small></div><strong>${f1(p.v / Q * 100)}%</strong></div>
          <div class="lp-rb"><s style="width:${Math.max(1, p.v / Q * 100)}%"></s></div>
          <div class="lp-rv">${fmt(Math.round(p.v))} GB/day</div></div>`).join('')}</div></div>`;
    const svg = d3.select('#lp-ring-svg'), R = 88, r = 66, g = svg.append('g').attr('transform', 'translate(100,100)');
    const pie = d3.pie().sort(null).value(p => p.v).padAngle(0.02)(parts);
    const arc = d3.arc().innerRadius(r).outerRadius(R).cornerRadius(7);
    g.append('circle').attr('r', (R + r) / 2).attr('fill', 'none').style('stroke', 'rgba(148,163,184,.12)').attr('stroke-width', R - r);
    g.selectAll('path').data(pie).join('path').attr('fill', d => d.data.c)
      .style('filter', d => d.data.k === 'lost' ? null : `drop-shadow(0 6px 12px ${d.data.c}44)`)
      .each(function (d) { this._e = d.endAngle; })
      .attr('d', d => arc({ ...d, endAngle: d.startAngle }))
      .transition().delay((d, i) => 150 + i * 220).duration(700).ease(d3.easeCubicOut)
      .attrTween('d', d => { const it = d3.interpolate(d.startAngle, d.endAngle); return t => arc({ ...d, endAngle: it(t) }); });
    g.selectAll('path').on('mousemove', (ev, d) => C.tip.show(`<b>${d.data.n}</b>` + C.row(d.data.c, `<b>${fmt(Math.round(d.data.v))}</b> GB/day · ${f1(d.data.v / Q * 100)}% of ${B()}`), ev)).on('mouseleave', C.tip.hide);
    document.getElementById('lp-bfoot').innerHTML =
      `<div style="--c:${COL.loss}"><small>Dropped on impacted sites</small><b>${k1(K.loss)}</b><em>${f1(K.loss / Q * 100)}% of ${B()}</em></div>`
      + `<div style="--c:${upC}"><small>Picked up by neighbours</small><b>${k1(K.up)}</b><em>${f1(K.abs)}% of the drop</em></div>`
      + `<div style="--c:${COL.gap}"><small>Really lost</small><b>${k1(K.gap)}</b><em>${f1(K.gap / Q * 100)}% of ${B()}</em></div>`;
  }

  function donut(C, L) {
    const A = L.assess || [], tot = d3.sum(A, a => a.n) || 1;
    C.donut('#lp-don', { h: 230, labels: A.map(a => a.k), values: A.map(a => a.n), colors: A.map(a => a.c), center: 'sites' });
    document.getElementById('lp-dlist').innerHTML = [...A].sort((a, b) => b.n - a.n).map(a => `<div style="--c:${a.c}"><i></i><span>${esc(a.k.replace(' Observed Uplift', ''))}</span><b>${a.n}</b><em>${f1(a.n / tot * 100)}%</em></div>`).join('');
  }

  function subs(C, L) {
    const key = st.r, col = key === 'ext' ? COL.ext : COL.ini;
    document.getElementById('lp-sub-lg').style.background = col;
    document.getElementById('lp-sub-lgt').textContent = key === 'ext' ? 'Extended uplift' : 'Initial uplift';
    const R = [...L.subs].sort((a, b) => b.loss - a.loss);
    C.chart('#lp-sub', { h: R.length * 52 + 20, m: { t: 6, r: 96, b: 14, l: 84 } }, (g, w, h, svg, anim) => {
      const x = d3.scaleLinear().domain([0, d3.max(R, r => Math.max(r.loss, r[key])) * 1.05]).range([0, w]);
      const y = d3.scaleBand().domain(d3.range(R.length)).range([0, h]).padding(0.2), yi = d3.scaleBand().domain([0, 1]).range([0, y.bandwidth()]).padding(0.12);
      R.forEach((r, i) => {
        const a = r.loss ? r[key] / r.loss * 100 : 0, ac = a >= 100 ? COL.ext : a >= 50 ? COL.gap : COL.loss;
        g.append('text').attr('x', -10).attr('y', y(i) + y.bandwidth() / 2 + 5).attr('text-anchor', 'end').style('fill', 'var(--ink)').style('font', '800 13.5px var(--font)').text(r.sub);
        [[r.loss, COL.loss], [r[key], col]].forEach(([v, c], j) => {
          const b = g.append('rect').attr('x', 0).attr('y', y(i) + yi(j)).attr('height', yi.bandwidth()).attr('rx', 4).attr('fill', c).attr('width', anim ? 0 : x(v));
          if (anim) b.transition().delay(100 + i * 60).duration(600).ease(d3.easeCubicOut).attr('width', x(v));
          b.on('mousemove', ev => C.tip.show(`<b>${r.sub}</b>` + C.row(COL.loss, `Loss: <b>${fmt(Math.round(r.loss))}</b> GB/day`) + C.row(col, `Uplift: <b>${fmt(Math.round(r[key]))}</b> GB/day`) + C.row(ac, `Absorbed: <b>${f1(a)}%</b>`), ev)).on('mouseleave', C.tip.hide);
          g.append('text').attr('x', x(v) + 5).attr('y', y(i) + yi(j) + yi.bandwidth() / 2 + 4).style('fill', 'var(--muted)').style('font', '700 11px var(--font)').text(k1(v));
        });
        g.append('rect').attr('x', w + 22).attr('y', y(i) + y.bandwidth() / 2 - 11).attr('width', 70).attr('height', 22).attr('rx', 11).attr('fill', ac).attr('opacity', 0.16);
        g.append('text').attr('x', w + 57).attr('y', y(i) + y.bandwidth() / 2 + 4.5).attr('text-anchor', 'middle').style('fill', ac).style('font', '800 12px var(--font)').text(f1(a) + '%');
      });
      g.append('text').attr('x', w + 57).attr('y', -0).attr('text-anchor', 'middle').style('fill', 'var(--muted)').style('font', '700 10.5px var(--font)').text('ABSORBED');
    });
  }

  function terrain(L) {
    const key = st.r, col = key === 'ext' ? COL.ext : COL.ini, mx = d3.max(L.terrain, r => Math.max(r.loss, r[key])) || 1;
    document.getElementById('lp-ter').innerHTML = [...L.terrain].sort((a, b) => b.loss - a.loss).map(r => {
      const a = r.loss ? r[key] / r.loss * 100 : 0, ac = a >= 100 ? COL.ext : a >= 50 ? COL.gap : COL.loss;
      return `<div class="lp-tcard"><div class="lp-tt"><b>${esc(r.t)}</b><small>${fmt(r.sites)} site${r.sites === 1 ? '' : 's'}</small><span class="lp-chip" style="--c:${ac}">${f1(a)}% absorbed</span></div>
        <div class="lp-tbar"><span>Loss</span><i><s style="width:${r.loss / mx * 100}%;background:${COL.loss}"></s></i><b>${k1(r.loss)}</b></div>
        <div class="lp-tbar"><span>Uplift</span><i><s style="width:${r[key] / mx * 100}%;background:${col}"></s></i><b>${k1(r[key])}</b></div></div>`;
    }).join('');
  }

  function table(L, K) {
    const ab = (a, b) => (b ? f1(a / b * 100) + '%' : '–');
    const row = (n, s, lo, ini, ext, t) => `<tr${t ? ' class="kc-tot"' : ''}><td><b>${esc(n)}</b></td><td class="num">${fmt(s)}</td><td class="num"><b>${fmt(Math.round(lo))}</b></td><td class="num">${fmt(Math.round(ini))}</td><td class="num">${fmt(Math.round(ext))}</td>`
      + `<td class="num">${ab(ini, lo)}</td><td class="num"><b>${ab(ext, lo)}</b></td><td class="num">${net(lo - ext)}</td></tr>`;
    const net = v => (Math.round(v) < 0 ? `<span class="lp-up">−${fmt(Math.round(-v))}</span>` : fmt(Math.round(v)));
    document.getElementById('lp-tbl').innerHTML = '<thead><tr><th>Terrain</th><th class="num">Impacted sites</th><th class="num">Traffic loss</th><th class="num">Initial uplift</th><th class="num">Extended uplift</th><th class="num">Absorbed · initial</th><th class="num">Absorbed · extended</th><th class="num">Net gap · extended</th></tr></thead><tbody>'
      + [...L.terrain].sort((a, b) => b.loss - a.loss).map(r => row(r.t, r.sites, r.loss, r.ini, r.ext)).join('')
      + row('Total', d3.sum(L.terrain, r => r.sites), K.loss, K.ini, K.ext, true) + '</tbody>';
  }

  function draw(C, D) {
    const L = data(D); if (!L || !document.getElementById('lp-flow')) return;
    const paint = () => {
      const K = calc(L);
      document.querySelectorAll('#lp-radius [data-r]').forEach(b => b.classList.toggle('on', b.dataset.r === st.r));
      flow(L, K); bridge(C, L, K); subs(C, L); terrain(L); table(L, K);
    };
    document.getElementById('lp-radius').onclick = e => { const b = e.target.closest('[data-r]'); if (!b || b.dataset.r === st.r) return; st.r = b.dataset.r; paint(); };
    const mb = document.getElementById('lp-month');
    if (mb) mb.onclick = e => { const b = e.target.closest('[data-m]'); if (!b || b.dataset.m === L.period) return; st.m = b.dataset.m;
      const w = document.getElementById('lp-wrap'); if (!w) return; w.innerHTML = inner(D); draw(C, D); };
    donut(C, L); paint();
  }

  window.LtePerf = { ok, html, draw };
})();
