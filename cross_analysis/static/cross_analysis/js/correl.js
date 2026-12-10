/* Grid correlations: what moves the Leadership Score? (Pearson r across the 47 grids)
   Data: D.network.grid_metrics (one row per grid, from "Grid Performance Dash").
   Pages call GridCorrel.html(D) and GridCorrel.draw(C, D). */
(function () {
  const POS = '#06B6D4', NEG = '#E11D48', AX = '#66739A';
  const M = [
    { k: 'score', l: 'Leadership score', s: 'Score', u: '%', d: 1 },
    { k: 'avail_mtd', l: 'Cell availability · MTD', s: 'Avail MTD', u: '%', d: 2 },
    { k: 'avail_ytd', l: 'Cell availability · YTD-26', s: 'Avail YTD', u: '%', d: 2 },
    { k: 'ls_mtd', l: 'Load shedding · MTD', s: 'LS MTD', u: ' hrs', d: 2 },
    { k: 'voice_mtd', l: 'Voice traffic · Erl/site/day', s: 'Voice', u: '', d: 0 },
    { k: 'data_mtd', l: 'Data traffic · GB/site/day', s: 'Data', u: '', d: 0 },
    { k: 'rev_mtd', l: 'Revenue/site · MTD (K)', s: 'Revenue', u: 'K', d: 0 },
    { k: 'rev_yoy', l: 'Revenue growth · YoY', s: 'Rev YoY', u: '%', d: 1 },
    { k: 'fuel_mtd', l: 'Fuel · MTD', s: 'Fuel MTD', u: '', d: 0 },
    { k: 'units_ytd', l: 'Energy units/site/month · YTD', s: 'Units YTD', u: '', d: 0 },
    { k: 'liion', l: 'Li-ion battery share of sites', s: 'Li-ion share', u: '%', d: 0 },
    { k: 'sites', l: 'Sites in grid', s: 'Sites', u: '', d: 0 },
    { k: 'basics', l: '3 Basics + TXN open issues', s: '3 Basics issues', u: '', d: 0 },
    { k: 'cpm', l: 'Complaints CPM (>5x)', s: 'Complaints', u: '', d: 0 },
    { k: 'crit', l: 'TXN critical alarms', s: 'Crit. alarms', u: '', d: 0 }
  ];
  const BY = Object.fromEntries(M.map(m => [m.k, m]));
  let TIER = [['Platinum', 95, '#06B6D4'], ['Gold', 90, '#F59E0B'], ['Silver', 80, '#94A3B8'], ['Critical', -1e9, '#E11D48']];
  /* tier cut-offs and the month in the labels follow the Grid report (D.network.league_meta) */
  function setup(D) {
    const LM = (D && D.network && D.network.league_meta) || {}, b = (LM.score || {}).bins;
    if (b) TIER = [['Platinum', b[0], '#06B6D4'], ['Gold', b[1], '#F59E0B'], ['Silver', b[2], '#94A3B8'], ['Critical', -1e9, '#E11D48']];
    const now = LM.months && LM.months.length ? LM.months[LM.months.length - 1][1].slice(0, 3) : 'Oct';
    M.forEach(m => { if (/MTD/.test(m.l)) m.l = m.l.replace(/· (\w{3} )?MTD/, `· ${now} MTD`); });
  }
  const tierOf = s => TIER.find(t => s >= t[1]);
  const f2 = d3.format('.2f'), f1 = d3.format('.1f');
  const sgn = r => (r > 0 ? '+' : r < 0 ? '−' : '') + f2(Math.abs(r));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const rowsOf = D => (D && D.network && D.network.grid_metrics) || [];

  function pearson(R, a, b) {
    const p = R.filter(r => r[a] != null && r[b] != null);
    const n = p.length; if (n < 4) return { r: null, n };
    const mx = d3.mean(p, r => r[a]), my = d3.mean(p, r => r[b]);
    let sxy = 0, sxx = 0, syy = 0;
    p.forEach(r => { const dx = r[a] - mx, dy = r[b] - my; sxy += dx * dy; sxx += dx * dx; syy += dy * dy; });
    return { r: sxx && syy ? sxy / Math.sqrt(sxx * syy) : null, n };
  }
  const isSig = (r, n) => r != null && n > 3 && Math.abs(Math.atanh(Math.min(0.9999, Math.abs(r)))) * Math.sqrt(n - 3) >= 1.96;
  const strength = r => { const a = Math.abs(r); return a < 0.2 ? 'very weak' : a < 0.4 ? 'weak' : a < 0.6 ? 'moderate' : a < 0.8 ? 'strong' : 'very strong'; };
  const card = (cls, title, body, badge) => `<article class="card ${cls}"><div class="head"><div><h2>${title}</h2></div>${badge ? `<span class="badge" id="${badge[0]}">${badge[1]}</span>` : ''}</div>${body}</article>`;

  function ok(D) { return rowsOf(D).length >= 10; }

  function html(D) {
    setup(D);
    const opts = sel => M.map(m => `<option value="${m.k}"${m.k === sel ? ' selected' : ''}>${esc(m.l)}</option>`).join('');
    return `<section class="grid gl-first">
        ${card('c12', 'Explore any two KPIs · one dot per grid',
          `<div class="xtool"><label class="glab" for="cr-x">X</label> <select id="cr-x" class="xsearch">${opts('basics')}</select>
           <label class="glab" for="cr-y">Y</label> <select id="cr-y" class="xsearch">${opts('score')}</select></div>
           <div class="chart" id="cr-sc"></div><div class="legend static" id="cr-sc-lg"></div>`)}
      </section>`;
  }

  /* ---- A · drivers of the score ---- */
  function drawDrivers(C, R) {
    const E = M.filter(m => m.k !== 'score').map(m => { const c = pearson(R, 'score', m.k); return { m, r: c.r, n: c.n }; })
      .filter(e => e.r != null).sort((a, b) => Math.abs(b.r) - Math.abs(a.r));
    C.chart('#cr-drv', { h: E.length * 30 + 24, m: { t: 10, r: 52, b: 14, l: 186 } }, (g, w, h) => {
      const x = d3.scaleLinear().domain([-1, 1]).range([0, w]);
      const y = d3.scaleBand().domain(E.map(e => e.m.k)).range([0, h]).padding(0.28);
      [-1, -0.5, 0, 0.5, 1].forEach(t => {
        g.append('line').attr('x1', x(t)).attr('x2', x(t)).attr('y1', 0).attr('y2', h).style('stroke', 'var(--line)').attr('stroke-dasharray', t === 0 ? null : '2 5');
        g.append('text').attr('x', x(t)).attr('y', h + 12).attr('text-anchor', 'middle').style('fill', AX).attr('font-size', 10.5).text(t === 0 ? '0' : sgn(t));
      });
      E.forEach(e => {
        const sig = isSig(e.r, e.n), col = e.r >= 0 ? POS : NEG, yy = y(e.m.k);
        g.append('text').attr('x', -12).attr('y', yy + y.bandwidth() / 2 + 4).attr('text-anchor', 'end').style('fill', 'var(--ink)').attr('opacity', sig ? 1 : 0.6).style('font', '600 12px var(--font)').text(e.m.l.length > 30 ? e.m.s : e.m.l);
        g.append('rect').attr('x', Math.min(x(0), x(e.r))).attr('width', Math.max(2, Math.abs(x(e.r) - x(0)))).attr('y', yy).attr('height', y.bandwidth()).attr('rx', 4)
          .attr('fill', col).attr('opacity', sig ? 0.95 : 0.35)
          .on('mousemove', ev => C.tip.show(`<b>${esc(e.m.l)}</b>${C.row(col, `r = <b>${sgn(e.r)}</b> · ${strength(e.r)} · ${sig ? 'significant' : 'not significant'}`)}`
            + C.row('#64748B', `Grids with higher ${esc(e.m.s)} tend to have a <b>${e.r >= 0 ? 'higher' : 'lower'}</b> score`) + C.row('#64748B', `n = ${e.n} grids`), ev))
          .on('mouseleave', C.tip.hide)
          .on('click', () => { const sx = document.getElementById('cr-x'), sy = document.getElementById('cr-y'); if (sx && sy) { sx.value = e.m.k; sy.value = 'score'; drawScatter(C, R); } });
        g.append('text').attr('x', e.r >= 0 ? x(e.r) + 6 : x(e.r) - 6).attr('y', yy + y.bandwidth() / 2 + 4).attr('text-anchor', e.r >= 0 ? 'start' : 'end')
          .style('fill', 'var(--ink)').style('font', '700 11.5px var(--font)').attr('opacity', sig ? 1 : 0.6).text(sgn(e.r));
      });
    });
    const top = E[0];
    document.getElementById('cr-drv-lg').innerHTML =
      `<span><i style="background:${POS}"></i>Higher KPI → higher score</span><span><i style="background:${NEG}"></i>Higher KPI → lower score</span><span><i style="background:#94A3B8;opacity:.5"></i>Faded = not significant</span>`;
  }

  /* ---- B · scatter explorer ---- */
  function drawScatter(C, R) {
    const kx = document.getElementById('cr-x').value, ky = document.getElementById('cr-y').value;
    const X = BY[kx], Y = BY[ky];
    const P = R.filter(r => r[kx] != null && r[ky] != null);
    const c = pearson(R, kx, ky);
    C.chart('#cr-sc', { h: 400, m: { t: 14, r: 20, b: 52, l: 64 } }, (g, w, h) => {
      const ext = (k) => { const e = d3.extent(P, r => r[k]); const pad = (e[1] - e[0]) * 0.08 || 1; return [e[0] >= 0 ? Math.max(0, e[0] - pad) : e[0] - pad, e[1] + pad]; };
      const x = d3.scaleLinear().domain(ext(kx)).range([0, w]).nice(), y = d3.scaleLinear().domain(ext(ky)).range([h, 0]).nice();
      g.append('g').attr('class', 'axis gridline').call(d3.axisLeft(y).ticks(6).tickSize(-w).tickPadding(8)).select('.domain').remove();
      g.append('g').attr('class', 'axis').attr('transform', `translate(0,${h})`).call(d3.axisBottom(x).ticks(7).tickSize(0).tickPadding(10)).select('.domain').remove();
      g.selectAll('.axis text').style('fill', AX);
      g.append('text').attr('x', w / 2).attr('y', h + 44).attr('text-anchor', 'middle').style('fill', 'var(--ink)').style('font', '600 12px var(--font)').text(X.l);
      g.append('text').attr('transform', `translate(-50,${h / 2}) rotate(-90)`).attr('text-anchor', 'middle').style('fill', 'var(--ink)').style('font', '600 12px var(--font)').text(Y.l);
      if (kx !== ky && c.r != null && P.length > 2) {
        const mx = d3.mean(P, r => r[kx]), my = d3.mean(P, r => r[ky]);
        const sl = d3.sum(P, r => (r[kx] - mx) * (r[ky] - my)) / d3.sum(P, r => (r[kx] - mx) ** 2);
        const [x0, x1] = x.domain();
        g.append('line').attr('x1', x(x0)).attr('x2', x(x1)).attr('y1', y(my + sl * (x0 - mx))).attr('y2', y(my + sl * (x1 - mx)))
          .attr('stroke', c.r >= 0 ? POS : NEG).attr('stroke-width', 2).attr('stroke-dasharray', '6 5').attr('opacity', 0.85);
      }
      const fv = (m, v) => d3.format(',.' + m.d + 'f')(v) + m.u;
      g.selectAll('circle').data(P).join('circle').attr('cx', r => x(r[kx])).attr('cy', r => y(r[ky])).attr('r', 6.5)
        .attr('fill', r => tierOf(r.score)[2]).attr('fill-opacity', 0.9).style('stroke', 'var(--card)').style('stroke-width', 1.6)
        .on('mouseenter', function () { d3.select(this).attr('r', 9); })
        .on('mousemove', (ev, r) => C.tip.show(`<b>${esc(r.grid)}</b> · ${esc(r.sub)}${C.row(tierOf(r.score)[2], `Score: <b>${f1(r.score)}%</b> · ${tierOf(r.score)[0]}`)}`
          + C.row('#64748B', `${esc(X.s)}: <b>${fv(X, r[kx])}</b>`) + (kx === ky ? '' : C.row('#64748B', `${esc(Y.s)}: <b>${fv(Y, r[ky])}</b>`)), ev))
        .on('mouseleave', function () { d3.select(this).attr('r', 6.5); C.tip.hide(); });
    });
    document.getElementById('cr-sc-lg').innerHTML = TIER.map(t => `<span><i style="background:${t[2]}"></i>${t[0]}</span>`).join('');
  }

  /* ---- C · full correlation map ---- */
  function drawHeat(C, R) {
    const K = M.map(m => m.k);
    C.chart('#cr-heat', { h: 130 + K.length * 36, m: { t: 104, r: 70, b: 6, l: 176 } }, (g, w, h) => {
      const x = d3.scaleBand().domain(K).range([0, w]).paddingInner(0.06);
      const y = d3.scaleBand().domain(K).range([0, h]).paddingInner(0.1);
      K.forEach(k => {
        g.append('text').attr('transform', `translate(${x(k) + x.bandwidth() / 2},-10) rotate(-38)`).style('fill', 'var(--ink)').style('font', '600 11.5px var(--font)').text(BY[k].s);
        g.append('text').attr('x', -12).attr('y', y(k) + y.bandwidth() / 2 + 4).attr('text-anchor', 'end').style('fill', 'var(--ink)').style('font', '600 12px var(--font)').text(BY[k].s);
      });
      K.forEach(a => K.forEach(b => {
        const px = x(b), py = y(a);
        if (a === b) { g.append('rect').attr('x', px).attr('y', py).attr('width', x.bandwidth()).attr('height', y.bandwidth()).attr('rx', 6).style('fill', 'var(--line)').attr('opacity', 0.5); return; }
        const c = pearson(R, a, b); if (c.r == null) return;
        const sig = isSig(c.r, c.n), col = c.r >= 0 ? POS : NEG;
        g.append('rect').attr('x', px).attr('y', py).attr('width', x.bandwidth()).attr('height', y.bandwidth()).attr('rx', 6).attr('fill', col)
          .attr('opacity', Math.max(0.05, Math.abs(c.r)) * (sig ? 0.95 : 0.4))
          .on('mousemove', ev => C.tip.show(`<b>${esc(BY[a].l)}</b> × <b>${esc(BY[b].l)}</b>${C.row(col, `r = <b>${sgn(c.r)}</b> · ${strength(c.r)} · ${sig ? 'significant' : 'not significant'}`)}${C.row('#64748B', `n = ${c.n} grids`)}`, ev))
          .on('mouseleave', C.tip.hide)
          .on('click', () => { const sx = document.getElementById('cr-x'), sy = document.getElementById('cr-y'); sx.value = b; sy.value = a; drawScatter(C, R); sx.scrollIntoView({ behavior: 'smooth', block: 'center' }); });
        g.append('text').attr('x', px + x.bandwidth() / 2).attr('y', py + y.bandwidth() / 2 + 4).attr('text-anchor', 'middle').attr('pointer-events', 'none')
          .style('fill', 'var(--ink)').attr('opacity', sig ? 1 : 0.55).style('font', `${sig ? 700 : 500} 11.5px var(--font)`).text(sgn(c.r));
      }));
    });
    document.getElementById('cr-heat-lg').innerHTML =
      `<span><i style="background:${POS}"></i>Positive</span><span><i style="background:${NEG}"></i>Negative</span><span><i style="background:#94A3B8;opacity:.4"></i>Faded = not significant (|r| &lt; 0.29)</span><span>Click a cell to open it in the explorer</span>`;
  }

  function draw(C, D) {
    setup(D);
    const R = rowsOf(D); if (R.length < 10) return;
    drawScatter(C, R);
    ['cr-x', 'cr-y'].forEach(id => { document.getElementById(id).onchange = () => drawScatter(C, R); });
  }

  window.GridCorrel = { ok, html, draw };
})();
