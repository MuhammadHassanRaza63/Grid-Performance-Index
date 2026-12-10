/* Leadership Scorecard: 4 interactive plots for the Grid link page.
   Data: D.network.league (per grid monthly score from the Grid report; D.network.league_meta = months and score scale).
   Tiers follow the workbook's score bins: Platinum 105-120 | Gold 100-105 | Silver 95-100 | Critical < 95, target 100
   (files up to Oct-26: 95-108 | 90-95 | 80-90 | < 80, target 90). */
(function () {
  let TIERS = [], MK = [['jul', 'Jul-26'], ['aug', 'Aug-26'], ['sep', 'Sep-26'], ['oct', 'Oct-26']], TARGET = 90, SMAX = 108, NOWL = 'Oct-26';
  const TGT = '#EAB308', AX = '#66739A';
  /* months, score scale and tiers from the data; every row gets r.cur = latest month score */
  function setup(D) {
    const LM = (D && D.network && D.network.league_meta) || {}, sc = LM.score || { target: 90, max: 108, bins: [95, 90, 80] }, b = sc.bins;
    TARGET = sc.target; SMAX = sc.max;
    if (LM.months && LM.months.length) MK = LM.months;
    NOWL = MK[MK.length - 1][1];
    TIERS = [
      { k: 'Platinum', n: 'High Performer', lo: b[0], hi: Infinity, c: '#06B6D4', r: `${b[0]} – ${SMAX}%` },
      { k: 'Gold', n: 'Progressive', lo: b[1], hi: b[0], c: '#F59E0B', r: `${b[1]} – ${b[0]}%` },
      { k: 'Silver', n: 'Improvement Required', lo: b[2], hi: b[1], c: '#94A3B8', r: `${b[2]} – ${b[1]}%` },
      { k: 'Critical', n: 'Transformation Required', lo: -Infinity, hi: b[2], c: '#E11D48', r: `Below ${b[2]}%` }
    ];
    const k = MK[MK.length - 1][0];
    rowsOf(D).forEach(r => { r.cur = r[k]; });
  }
  const f1 = v => (v == null ? '–' : d3.format('.1f')(v));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const tierOf = s => TIERS.find(t => s >= t.lo && s < t.hi) || TIERS[TIERS.length - 1];
  const onFill = t => (t.k === 'Critical' ? '#fff' : '#0B1220');
  const rowsOf = D => (D && D.network && D.network.league) || [];
  const cnt = (L, m) => Object.fromEntries(TIERS.map(t => [t.k, L.filter(r => tierOf(r[m]).k === t.k).length]));

  const card = (cls, title, body, badge) => `<article class="card ${cls}"><div class="head"><div><h2>${title}</h2></div>${badge ? `<span class="badge">${badge}</span>` : ''}</div>${body}</article>`;

  /* impact: average grid score, first month (or Q3 average when the data has Jul–Sep) vs the latest month, change in % */
  const impact = L => {
    if (!L.length) return '';
    const q3 = MK.length >= 4, q = q3 ? d3.mean(L, r => (r.jul + r.aug + r.sep) / 3) : d3.mean(L, r => r[MK[0][0]]), o = d3.mean(L, r => r.cur), d = (o - q) / q * 100;
    const a = q3 ? 'Q3' : MK[0][1].slice(0, 3), z = NOWL.slice(0, 3);
    return `${a} ${f1(q)}% → ${z} ${f1(o)}% <b style="color:${d >= 0 ? '#16A34A' : '#DC2626'}">${d >= 0 ? '▲ +' : '▼ '}${f1(d)}%</b>`;
  };

  function ok(D) { return rowsOf(D).length > 0; }

  function html(D) {
    setup(D);
    const L = rowsOf(D), c = cnt(L, 'cur'), top = c.Platinum + c.Gold;
    return `<section class="grid gl-first">
        ${card('c5', `Leadership scorecard · grids per tier · ${NOWL}`, '<div class="chart" id="lg-donut"></div><div class="legend static" id="lg-donut-lg"></div>', `${top} of ${L.length} at ${TARGET}%+`)}
        ${card('c7', `Leadership Score Cards · ${MK[0][1].slice(0, 3)}–${NOWL.slice(0, 3)} 20${NOWL.slice(-2)}`, '<div class="chart" id="lg-mig"></div>', impact(L))}
      </section>
      <section class="grid">
        ${card('c12', `Leadership ranking · all grids, ${NOWL} score`, '<div id="lg-rank-wrap" class="lg-scroll"><div class="chart" id="lg-rank"></div></div>', `Target ${TARGET}%`)}
      </section>
      <section class="grid">
        ${card('c12', `Leadership scorecard by sub-region · grids per tier · ${NOWL}`, '<div class="chart" id="lg-sub"></div>', 'bold % = average score')}
      </section>`;
  }

  const tierItems = () => TIERS.map(t => ({ key: t.k, label: `${t.k} <small>${t.r}</small>`, color: t.c, title: t.n }));

  /* ---- 1 · donut + static legend ---- */
  function drawDonut(C, L) {
    const c = cnt(L, 'cur');
    C.donut('#lg-donut', { h: 250, values: TIERS.map(t => c[t.k]), colors: TIERS.map(t => t.c), labels: TIERS.map(t => `${t.k} · ${t.n} (${t.r})`), center: 'grids ranked' });
    document.getElementById('lg-donut-lg').innerHTML = TIERS.map(t => `<span title="${esc(t.n)}"><i style="background:${t.c}"></i>${t.k} <small>${t.r}</small> · <b>${c[t.k]}</b></span>`).join('');
  }

  /* ---- 2 · migration: stacked columns Jul..Oct ---- */
  function drawMig(C, L, hd) {
    const BOTTOM = [...TIERS].reverse();
    C.chart('#lg-mig', { h: 320, m: { t: 46, r: 12, b: 36, l: 40 } }, (g, w, h) => {
      const x = d3.scaleBand().domain(MK.map(m => m[0])).range([0, w]).padding(0.42);
      const y = d3.scaleLinear().domain([0, L.length]).range([h, 0]);
      [0, 10, 20, 30, 40].forEach(t => {
        g.append('line').attr('x1', 0).attr('x2', w).attr('y1', y(t)).attr('y2', y(t)).style('stroke', 'var(--line)').attr('stroke-dasharray', '2 5');
        g.append('text').attr('class', 'axis').attr('x', -10).attr('y', y(t) + 4).attr('text-anchor', 'end').style('fill', AX).attr('font-size', 11.5).text(t);
      });
      MK.forEach(([m, lab]) => {
        const c = cnt(L, m), cx = x(m) + x.bandwidth() / 2;
        const top = c.Platinum + c.Gold;
        let acc = 0;
        BOTTOM.forEach(t => {
          const n = c[t.k]; if (!n || hd.has(t.k)) return;
          const y0 = y(acc), y1 = y(acc + n);
          g.append('rect').attr('x', x(m)).attr('width', x.bandwidth()).attr('y', y1).attr('height', Math.max(1, y0 - y1)).attr('rx', 4).attr('fill', t.c)
            .style('stroke', 'var(--card)').style('stroke-width', 2)
            .on('mousemove', ev => C.tip.show(`<b>${lab} · ${t.k}</b>${C.row(t.c, `${t.n} (${t.r}): <b>${n}</b> of ${L.length} grids (${f1(n / L.length * 100)}%)`)}`, ev))
            .on('mouseleave', C.tip.hide);
          const hh = y0 - y1;
          if (hh >= 17) g.append('text').attr('x', cx).attr('y', (y0 + y1) / 2 + 4.5).attr('text-anchor', 'middle').attr('pointer-events', 'none')
            .style('fill', onFill(t)).style('font', '700 13px var(--font)').text(n);
          else g.append('text').attr('x', x(m) + x.bandwidth() + 7).attr('y', (y0 + y1) / 2 + 4.5).attr('pointer-events', 'none')
            .style('fill', t.c).style('font', '700 12.5px var(--font)').text(n);
          acc += n;
        });
        g.append('text').attr('x', cx).attr('y', -22).attr('text-anchor', 'middle').style('fill', 'var(--ink)').style('font', '800 19px var(--font)').text(Math.round(top / L.length * 100) + '%');
        g.append('text').attr('x', cx).attr('y', -8).attr('text-anchor', 'middle').style('fill', AX).style('font', '600 10.5px var(--font)').text(`at ${TARGET}%+`);
        g.append('text').attr('class', 'axis').attr('x', cx).attr('y', h + 22).attr('text-anchor', 'middle').style('fill', 'var(--ink)').style('font', '700 12.5px var(--font)').text(lab);
      });
    });
  }

  /* ---- 3 · ranking: lollipop + 90% dotted yellow target ---- */
  function drawRank(C, L, hd) {
    const S = [...L].sort((a, b) => b.cur - a.cur);
    const avg = d3.mean(L, r => r.cur);
    const lo = Math.min(TIERS[3].hi - 10, Math.floor((d3.min(L, r => r.cur) - 2) / 5) * 5), hi = SMAX + 3;
    C.chart('#lg-rank', { h: 440, minW: 900, m: { t: 18, r: 18, b: 58, l: 112 } }, (g, w, h) => {
      const x = d3.scaleBand().domain(d3.range(S.length)).range([0, w]).padding(0.5);
      const y = d3.scaleLinear().domain([lo, hi]).range([h, 0]);
      const cx = i => x(i) + x.bandwidth() / 2;
      TIERS.forEach(t => {
        const a = Math.max(lo, t.lo), b = Math.min(hi, t.hi);
        g.append('rect').attr('x', 0).attr('width', w).attr('y', y(b)).attr('height', y(a) - y(b)).attr('fill', t.c).attr('opacity', 0.07);
      });
      d3.range(Math.ceil(lo / 5) * 5, hi, 5).filter(t => t !== TARGET).forEach(t => {
        g.append('line').attr('x1', 0).attr('x2', w).attr('y1', y(t)).attr('y2', y(t)).style('stroke', 'var(--line)').attr('stroke-dasharray', '2 5');
        g.append('text').attr('class', 'axis').attr('x', -10).attr('y', y(t) + 4).attr('text-anchor', 'end').style('fill', AX).attr('font-size', 11.5).text(t + '%');
      });
      /* target line + label in the left margin (no overlap with the plot) */
      g.append('line').attr('x1', 0).attr('x2', w).attr('y1', y(TARGET)).attr('y2', y(TARGET)).attr('stroke', TGT).attr('stroke-width', 2.4)
        .attr('stroke-dasharray', '0.1 6').attr('stroke-linecap', 'round');
      g.append('rect').attr('x', -104).attr('y', y(TARGET) - 12).attr('width', 94).attr('height', 24).attr('rx', 8).attr('fill', 'var(--card)').attr('stroke', TGT).attr('stroke-width', 1.4);
      g.append('text').attr('x', -57).attr('y', y(TARGET) + 4.5).attr('text-anchor', 'middle').style('fill', TGT).style('font', '800 11.5px var(--font)').text(`TARGET ${TARGET}%`);
      /* region average */
      g.append('line').attr('x1', 0).attr('x2', w).attr('y1', y(avg)).attr('y2', y(avg)).style('stroke', 'var(--ink)').attr('opacity', 0.45).attr('stroke-dasharray', '1 4');
      g.append('text').attr('x', w - 4).attr('y', y(avg) - 6).attr('text-anchor', 'end').style('fill', AX).style('font', '600 11px var(--font)').text(`Central avg ${f1(avg)}`);

      S.forEach((r, i) => {
        const t = tierOf(r.cur), off = hd.has(t.k), op = off ? 0.1 : 1;
        g.append('line').attr('x1', cx(i)).attr('x2', cx(i)).attr('y1', h).attr('y2', y(r.cur)).attr('stroke', t.c).attr('stroke-width', 3.2).attr('stroke-linecap', 'round').attr('opacity', op * 0.9);
        g.append('circle').attr('cx', cx(i)).attr('cy', y(r.cur)).attr('r', 5.2).attr('fill', t.c).style('stroke', 'var(--card)').style('stroke-width', 1.6).attr('opacity', op);
        if (!off) g.append('text').attr('transform', `translate(${cx(i) + 3.5},${y(r.cur) - 10}) rotate(-90)`).style('fill', 'var(--ink)').style('font', '700 10px var(--font)').text(f1(r.cur));
        g.append('text').attr('class', 'axis').attr('transform', `translate(${cx(i) + 3.5},${h + 10}) rotate(-90)`).attr('text-anchor', 'end').style('fill', AX).attr('font-size', 10.5).attr('opacity', off ? 0.35 : 1).text(r.grid);
        const pad = (x.step() - x.bandwidth()) / 2;
        g.append('rect').attr('x', x(i) - pad).attr('width', x.step()).attr('y', 0).attr('height', h).attr('fill', 'transparent')
          .on('mousemove', ev => C.tip.show(`<b>${esc(r.grid)}</b> · ${esc(r.sub)}`
            + C.row(t.c, `${NOWL.slice(0, 3)} score: <b>${f1(r.cur)}%</b> · ${t.k} (${t.n})`)
            + C.row(TGT, `vs target ${TARGET}%: <b>${r.cur - TARGET >= 0 ? '+' : ''}${f1(r.cur - TARGET)} pts</b>`)
            + (r.q3 != null ? C.row('#64748B', `Q3 avg ${f1(r.q3)}% → ${NOWL.slice(0, 3)} ${f1(r.cur)}%: <b>${r.cur - r.q3 >= 0 ? '+' : ''}${f1(r.cur - r.q3)} pts</b>`) : '')
            + C.row('#64748B', MK.slice(0, -1).map(([k, l]) => `${l.slice(0, 3)} ${f1(r[k])}`).join(' · '))
            + (r.move ? C.row('#64748B', esc(String(r.move).replace(/Last/g, MK.length >= 4 ? 'Q3' : MK[0][1].slice(0, 3)).replace(/Now/g, NOWL.slice(0, 3)))) : ''), ev))
          .on('mouseleave', C.tip.hide);
      });
    });
  }

  /* ---- 4 · tier mix by sub-region: stacked horizontal bars ---- */
  function drawSub(C, L, hd) {
    const SUBS = [...new Set(L.map(r => r.sub))].sort();
    C.chart('#lg-sub', { h: SUBS.length * 48 + 14, m: { t: 6, r: 150, b: 8, l: 96 } }, (g, w, h) => {
      const y = d3.scaleBand().domain(SUBS).range([0, h]).padding(0.3);
      const maxN = d3.max(SUBS, s => L.filter(r => r.sub === s).length);
      const x = d3.scaleLinear().domain([0, maxN]).range([0, w]);
      SUBS.forEach(s => {
        const mem = L.filter(r => r.sub === s), avg = d3.mean(mem, r => r.cur);
        g.append('text').attr('x', -12).attr('y', y(s) + y.bandwidth() / 2 + 5).attr('text-anchor', 'end').style('fill', 'var(--ink)').style('font', '700 13.5px var(--font)').text(s);
        let acc = 0;
        TIERS.forEach(t => {
          const m = mem.filter(r => tierOf(r.cur).k === t.k); if (!m.length || hd.has(t.k)) return;
          g.append('rect').attr('x', x(acc)).attr('width', Math.max(2, x(m.length) - x(0))).attr('y', y(s)).attr('height', y.bandwidth()).attr('rx', 5).attr('fill', t.c)
            .style('stroke', 'var(--card)').style('stroke-width', 2)
            .on('mousemove', ev => C.tip.show(`<b>${s} · ${t.k}</b>${C.row(t.c, `${t.n} (${t.r}): <b>${m.length}</b> of ${mem.length} grids`)}`
              + m.sort((a, b) => b.cur - a.cur).map(r => C.row('#64748B', `${esc(r.grid)}: <b>${f1(r.cur)}%</b>`)).join(''), ev))
            .on('mouseleave', C.tip.hide);
          g.append('text').attr('x', x(acc) + (x(m.length) - x(0)) / 2).attr('y', y(s) + y.bandwidth() / 2 + 5).attr('text-anchor', 'middle').attr('pointer-events', 'none')
            .style('fill', onFill(t)).style('font', '800 13.5px var(--font)').text(m.length);
          acc += m.length;
        });
        g.append('text').attr('x', x(acc) + 12).attr('y', y(s) + y.bandwidth() / 2 + 1).style('fill', 'var(--ink)').style('font', '800 13.5px var(--font)').text(`${f1(avg)}%`)
          .append('tspan').attr('dx', 8).style('fill', AX).style('font', '600 11px var(--font)').text(`· ${mem.length} grids`);
      });
    });
  }

  function draw(C, D) {
    const L = rowsOf(D); if (!L.length) return;
    setup(D);
    drawDonut(C, L);
    C.withLegend('#lg-mig', tierItems(), hd => drawMig(C, L, hd));
    C.withLegend('#lg-rank-wrap', tierItems(), hd => drawRank(C, L, hd));
    C.withLegend('#lg-sub', tierItems(), hd => drawSub(C, L, hd));
  }

  window.GridLeague = { ok, html, draw };
})();
