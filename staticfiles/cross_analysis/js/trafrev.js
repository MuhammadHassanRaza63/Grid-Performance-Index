/* Traffic vs Revenue tab (PPT slides 1-2 + extra comparisons).
   Data: D.traffic_revenue (built by cross_analysis/traffic_revenue_compare.py from the Tracker sheet).
   Pages call TrafRev.ok(D), TrafRev.html(D) and TrafRev.draw(C, D). No correlation coefficients are used. */
(function () {
  const fmt = d3.format(','), f1 = d3.format('.1f'), f2 = d3.format('.2f'), f0 = d3.format('.0f');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const RED = '#E11D48', GRN = '#16A34A', AMB = '#F59E0B', GRY = '#94A3B8', BLU = '#2F6BFF', TEAL = '#00B8A9', AX = '#66739A';
  const GROUPS = [['both_down', 'Both ↓', RED], ['both_up', 'Both ↑', GRN], ['both_flat', 'Both flat', AMB], ['divergent', 'Divergent', GRY]];
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov'];
  const sg = v => (v < 0 ? '−' : '+');
  const rsM = v => `${sg(v)}Rs ${d3.format(',.1f')(Math.abs(v) / 1e6)}M`;
  const kg = (v, d = 1) => `${sg(v)}${d3.format(',.' + d + 'f')(Math.abs(v) / 1e3)}K`;
  const pc = v => (v == null ? '–' : `${sg(v)}${f1(Math.abs(v))}%`);
  const cls = v => (v > 0 ? 'tr-pos' : v < 0 ? 'tr-neg' : '');
  const TR = D => (D && D.traffic_revenue) || null;
  const card = (c, title, body, badge) => `<article class="card ${c}"><div class="head"><div><h2>${title}</h2></div>${badge ? `<span class="badge">${badge}</span>` : ''}</div>${body}</article>`;
  const legend = items => `<div class="legend static">${items.map(i => `<span><i style="background:${i[1]}"></i>${i[0]}</span>`).join('')}</div>`;
  const sec = (t, p) => `<div class="xsec"><h2>${t}</h2></div>`;
  const gLegend = legend(GROUPS.map(g => [g[1], g[2]]));

  function ok(D) { const t = TR(D); return !!(t && t.summary && t.extra && t.categories); }

  /* ---------- derived numbers shared by html() and draw() ---------- */
  function model(D) {
    const t = TR(D), S = t.summary, C = t.categories, R = t.regions, M = t.matrix;
    const aligned = S.aligned_sites, ratio = C.both_down.sites / Math.max(1, C.both_up.sites);
    const regionRows = R.map(r => ({ ...r, divergent_sites: r.sites - r.both_down_sites - r.both_up_sites - r.both_flat_sites }));
    const sum = k => d3.sum(R, r => r[k]);
    const central = {
      sub_region: 'Central', sites: sum('sites'), both_down_sites: sum('both_down_sites'), both_down_delta_revenue_rs_month: sum('both_down_delta_revenue_rs_month'),
      both_up_sites: sum('both_up_sites'), both_up_delta_revenue_rs_month: sum('both_up_delta_revenue_rs_month'), both_flat_sites: sum('both_flat_sites'),
      aligned_delta_revenue_rs_month: sum('aligned_delta_revenue_rs_month'), aligned_delta_traffic_gb_day: sum('aligned_delta_traffic_gb_day'),
      traffic_down_sites: sum('traffic_down_sites'), traffic_down_revenue_up_sites: sum('traffic_down_revenue_up_sites'),
      traffic_down_revenue_flat_sites: sum('traffic_down_revenue_flat_sites'), traffic_down_revenue_down_sites: sum('traffic_down_revenue_down_sites'),
      traffic_down_revenue_up_delta_rs_month: sum('traffic_down_revenue_up_delta_rs_month'),
      traffic_up_revenue_not_up_sites: sum('traffic_up_revenue_not_up_sites'), revenue_down_traffic_flat_sites: sum('revenue_down_traffic_flat_sites')
    };
    central.divergent_sites = central.sites - central.both_down_sites - central.both_up_sites - central.both_flat_sites;
    central.traffic_down_revenue_held_up_pct = (central.traffic_down_revenue_up_sites + central.traffic_down_revenue_flat_sites) / central.traffic_down_sites * 100;
    return { t, S, C, R, M, aligned, ratio, regionRows, central };
  }

  /* ---------- html ---------- */
  function html(D) {
    const m = model(D), { S, C, M } = m;
    const g3 = [['both_down', 'Traffic ↓ &amp; Revenue ↓', RED], ['both_up', 'Traffic ↑ &amp; Revenue ↑', GRN], ['both_flat', 'Traffic &amp; Revenue stagnant', AMB]];
    const stat = (k) => {
      const c = C[k];
      return `<div class="trstat"><div><span>Δ Data</span><b class="${cls(c.delta_traffic_gb_day)}">${kg(c.delta_traffic_gb_day)} GB/d</b><em class="${cls(c.delta_traffic_pct)}">${pc(c.delta_traffic_pct)}</em></div>
        <div><span>Δ Revenue</span><b class="${cls(c.delta_revenue_rs_month)}">${rsM(c.delta_revenue_rs_month)}/mo</b><em class="${cls(c.delta_revenue_pct)}">${pc(c.delta_revenue_pct)}</em></div></div>`;
    };
    /* key = traffic index (0 down, 1 flat, 2 up), revenue index (0 up, 1 flat, 2 down) */
    const mxClass = { '0,0': 'held', '0,1': 'held', '0,2': 'neg', '1,0': 'oneup', '1,1': 'flat', '1,2': 'revdn', '2,0': 'pos', '2,1': 'oneup', '2,2': 'revdn' };
    const tHead = ['Traffic ↓', 'Traffic →', 'Traffic ↑'], rHead = ['Rev ↑', 'Rev →', 'Rev ↓'];
    let mx = '<div class="trmx"><span></span>' + tHead.map(h => `<span class="trmx-h">${h}</span>`).join('');
    for (let ri = 0; ri < 3; ri++) {
      mx += `<span class="trmx-h trmx-r">${rHead[ri]}</span>`;
      for (let ti = 0; ti < 3; ti++) {
        const cell = M[ti].cells[ri], k = ti + ',' + ri;
        const tone = mxClass[k];
        mx += `<div class="trmx-c ${tone}" title="Δ traffic ${kg(cell.delta_traffic_gb_day)} GB/day"><b>${fmt(cell.sites)}</b><small class="${cls(cell.delta_revenue_rs_month)}">${rsM(cell.delta_revenue_rs_month)}</small></div>`;
      }
    }
    mx += '</div>' + legend([['Traffic ↓, rev held / up', TEAL], ['Rev ↓, traffic not ↓', '#EA580C'], ['One up, other flat', '#8B5CF6'], ['Both ↓', RED], ['Both ↑', GRN], ['Both flat', AMB]]);

    const flatTraffic = S.revenue_up_without_traffic_growth_sites - S.traffic_down_revenue_up_sites;
    const upFlat = M[2].cells[1].sites, upDown = M[2].cells[2].sites;
    const callouts = `<div class="trcall"><div><b>${fmt(S.revenue_up_without_traffic_growth_sites)}</b><span>Revenue ↑ without traffic growth</span>
        <small>${fmt(flatTraffic)} flat-traffic + ${fmt(S.traffic_down_revenue_up_sites)} traffic-drop sites · <u class="${cls(S.revenue_up_without_traffic_growth_delta_rs_month)}">${rsM(S.revenue_up_without_traffic_growth_delta_rs_month)}/mo</u></small></div>
      <div><b>${fmt(S.traffic_up_revenue_not_up_sites)}</b><span>Traffic ↑ but revenue not up</span>
        <small>${fmt(upFlat)} rev flat + ${fmt(upDown)} rev down · <u class="${cls(S.traffic_up_revenue_not_up_delta_traffic_gb_day)}">${kg(S.traffic_up_revenue_not_up_delta_traffic_gb_day)} GB/d</u>, <u class="${cls(S.traffic_up_revenue_not_up_delta_revenue_rs_month)}">${rsM(S.traffic_up_revenue_not_up_delta_revenue_rs_month)}/mo</u></small></div></div>`;

    return `
      ${sec(`Traffic and revenue moved together at ${fmt(m.aligned)} sites — losses outweigh gains ${f1(m.ratio)}:1`,
        `Nov-26 vs Q1-26 average · traffic band ±50 GB/day, revenue band ±Rs 50K/month · ${f0(m.aligned / S.analysed_sites * 100)}% of ${fmt(S.analysed_sites)} existing sites`)}
      <section class="grid gl-first">
        ${g3.map(([k, title, col]) => card('c4', title, `${stat(k)}<div class="chart" id="tr-g-${k}"></div><div class="trnote" id="tr-gn-${k}"></div>`,
          `${fmt(C[k].sites)} sites · ${f0(C[k].share_pct)}%`)).join('')}
      </section>
      <section class="grid">
        ${card('c4', 'Sub-region mix · share of sites', gLegend + '<div class="chart" id="tr-mix"></div>')}
        ${card('c8', 'Sub-region · aligned movement', '<div class="tscroll xtable"><table class="tbl" id="tr-t1"></table></div>')}
      </section>

      ${sec(`Traffic fell at ${fmt(S.traffic_down_sites)} sites, yet revenue held or improved at ${f0(S.traffic_down_revenue_held_or_up_pct)}% of them`,
        'Divergence between traffic and revenue · Nov-26 vs Q1-26 average · same ±50 GB/day and ±Rs 50K/month bands')}
      <section class="grid">
        ${card('c6', 'Traffic × revenue matrix · sites and Δ Rev/month', mx)}
        ${card('c6', `Revenue outcome at the ${fmt(S.traffic_down_sites)} traffic-drop sites`, '<div class="chart" id="tr-donut"></div><div class="legend static" id="tr-donut-lg"></div>')}
      </section>
      <section class="grid">
        ${card('c8', 'Jan → Nov-26 trend at traffic-drop sites (Q1 = 100)', '<div class="chart" id="tr-trend2"></div>')}
        ${card('c4', 'Where it diverges', callouts)}
      </section>
      <section class="grid">
        ${card('c12', 'Sub-region · traffic-drop sites and revenue outcome', '<div class="tscroll xtable"><table class="tbl" id="tr-t2"></table></div>')}
      </section>

      ${sec('More comparisons', 'Same sites, bands and Q1-26 baseline as above. Availability and load shedding are cell availability % and LS hours/day from the Tracker; revenue yield = Rs per GB.')}
      <section class="grid">
        ${card('c6', 'Movement mix by site class · share of sites', gLegend + '<div class="chart" id="tr-cls"></div>')}
        ${card('c6', 'Movement mix by terrain · share of sites', gLegend + '<div class="chart" id="tr-ter"></div>')}
      </section>
      <section class="grid">
        ${card('c4', 'Central monthly index · Q1-26 = 100', legend([['Traffic', BLU], ['Revenue', GRN]]) + '<div class="chart" id="tr-ct"></div>')}
        ${card('c4', 'Cell availability · Central monthly', '<div class="chart" id="tr-ca"></div>')}
        ${card('c4', 'Load shedding · Central monthly (h/day)', '<div class="chart" id="tr-cl"></div>')}
      </section>
      <section class="grid">
        ${card('c4', 'Cell availability · Q1-26 → Nov-26', '<div class="chart" id="tr-av"></div>')}
        ${card('c4', 'Sites with availability down ≥ 1%', '<div class="chart" id="tr-avd"></div>')}
        ${card('c4', 'Load shedding · Q1-26 → Oct-26 (h/day)', '<div class="chart" id="tr-ls"></div>')}
      </section>
      <section class="grid">
        ${card('c6', 'Revenue yield by movement group · Rs per GB', '<div class="chart" id="tr-y1"></div>')}
        ${card('c6', 'Revenue yield by sub-region · Rs per GB', '<div class="chart" id="tr-y2"></div>')}
      </section>
      <section class="grid">
        ${card('c6', 'Year on year · Nov-26 vs Nov-25 by sub-region', legend([['Traffic (GB/day)', BLU], ['Revenue (Rs/month)', GRN]]) + '<div class="chart" id="tr-yoy"></div>')}
        ${card('c6', 'Top 10 cities by both-down revenue loss · Rs M/month', '<div class="chart" id="tr-city"></div>')}
      </section>
      <section class="grid">
        ${card('c12', 'Movement mix · site class and terrain', '<div class="tscroll xtable"><table class="tbl" id="tr-t3"></table></div>')}
      </section>`;
  }

  /* ---------- custom charts on the shared chart() shell ---------- */
  function hstack(C, sel, rows) {
    const RH = 34;
    C.chart(sel, { h: rows.length * RH + 8, m: { t: 2, r: 8, b: 6, l: 84 } }, (g, w, h, svg, anim) => {
      rows.forEach((r, i) => {
        const y = i * RH + 4, bh = RH - 10;
        g.append('text').attr('class', 'lbl').attr('x', -10).attr('y', y + bh / 2 + 4).attr('text-anchor', 'end').style('font-weight', r.bold ? 800 : 600).text(r.label);
        let x0 = 0;
        GROUPS.forEach(([k, lab, col]) => {
          const n = r.counts[k] || 0, p = r.sites ? n / r.sites * 100 : 0, wd = w * p / 100;
          g.append('rect').attr('x', x0).attr('y', y).attr('width', anim ? 0 : wd).attr('height', bh).attr('fill', col).attr('rx', 3)
            .call(s => { if (anim) s.transition().delay(150 + i * 50).duration(650).attr('width', wd); })
            .on('mousemove', ev => C.tip.show(`<b>${esc(r.label)}</b>${C.row(col, `${lab}: <b>${fmt(n)}</b> sites · ${f1(p)}%`)}<div style="margin-top:3px;opacity:.7">${fmt(r.sites)} sites in total</div>`, ev))
            .on('mouseleave', C.tip.hide);
          if (wd > 30) g.append('text').attr('class', 'lbl').attr('pointer-events', 'none').attr('x', x0 + wd / 2).attr('y', y + bh / 2 + 4).attr('text-anchor', 'middle')
            .style('fill', col === AMB || col === GRY ? '#0B1220' : '#fff').style('font-size', '11.5px').text(f0(p) + '%');
          x0 += wd;
        });
      });
    });
  }

  /* dumbbell: value at Q1-26 (hollow) vs Nov-26 (filled) per row */
  function pairs(C, sel, rows, o) {
    const RH = 36, n = rows.length;
    C.chart(sel, { h: n * RH + 52, m: { t: 30, r: 58, b: 4, l: o.left || 88 } }, (g, w, h, svg, anim) => {
      const vs = rows.flatMap(r => [r.a, r.b]).filter(v => v != null), lo = d3.min(vs), hi = d3.max(vs), pad = (hi - lo) * 0.2 || 1;
      const x = d3.scaleLinear().domain([lo - pad, hi + pad]).range([0, w]);
      [['Q1-26', 0, false], ['Nov-26', 1, true]].forEach(([nm, k, fill]) => {
        g.append('circle').attr('cx', 6 + k * 70).attr('cy', -18).attr('r', 5).attr('fill', fill ? AX : '#fff').attr('stroke', AX).attr('stroke-width', 2.4);
        g.append('text').attr('class', 'lbl').attr('x', 16 + k * 70).attr('y', -14).text(nm);
      });
      x.ticks(4).forEach(t => g.append('line').attr('x1', x(t)).attr('x2', x(t)).attr('y1', 0).attr('y2', n * RH).style('stroke', 'var(--line)').attr('stroke-dasharray', '2 5'));
      rows.forEach((r, i) => {
        const cy = i * RH + RH / 2;
        g.append('text').attr('class', 'lbl').attr('x', -10).attr('y', cy + 4).attr('text-anchor', 'end').style('font-weight', r.bold ? 800 : 600).text(r.label);
        if (r.a == null || r.b == null) return;
        g.append('line').attr('x1', x(r.a)).attr('x2', x(r.b)).attr('y1', cy).attr('y2', cy).attr('stroke', r.color).attr('stroke-width', 5).attr('stroke-linecap', 'round').attr('opacity', 0.35);
        const aLow = r.a <= r.b;
        const dot = (v, fill, low) => {
          g.append('circle').attr('cx', x(v)).attr('cy', cy).attr('r', 6.5).attr('fill', fill ? r.color : '#fff').attr('stroke', r.color).attr('stroke-width', 2.6);
          g.append('text').attr('class', 'lbl').attr('x', x(v) + (low ? -11 : 11)).attr('y', cy + 4).attr('text-anchor', low ? 'end' : 'start').style('font', '700 11.5px var(--font)').style('fill', r.color).text(o.fmt(v));
        };
        dot(r.a, false, aLow); dot(r.b, true, !aLow);
        g.append('rect').attr('x', -o.left || -88).attr('width', w + (o.left || 88)).attr('y', i * RH).attr('height', RH).attr('fill', 'transparent')
          .on('mousemove', ev => C.tip.show(`<b>${esc(r.label)}</b>${C.row(AX, `Q1-26: <b>${o.fmt(r.a)}</b>`)}${C.row(r.color, `Nov-26: <b>${o.fmt(r.b)}</b>`)}${r.extra ? `<div style="margin-top:3px;opacity:.75">${r.extra}</div>` : ''}`, ev))
          .on('mouseleave', C.tip.hide);
      });
    });
  }

  /* grouped signed columns: two series per category */
  function gcols(C, sel, cats, series, o) {
    C.chart(sel, { h: o.h || 280, m: { t: 22, r: 10, b: 34, l: 46 } }, (g, w, h, svg, anim) => {
      const x0 = d3.scaleBand().domain(d3.range(cats.length)).range([0, w]).padding(0.28);
      const x1 = d3.scaleBand().domain(d3.range(series.length)).range([0, x0.bandwidth()]).padding(0.1);
      const all = series.flatMap(s => s.values.filter(v => v != null));
      const lo = Math.min(0, d3.min(all)), hi = Math.max(0, d3.max(all));
      const y = d3.scaleLinear().domain([lo < 0 ? lo * 1.2 : 0, hi * 1.2 || 1]).nice().range([h, 0]);
      y.ticks(5).forEach(t => {
        g.append('line').attr('x1', 0).attr('x2', w).attr('y1', y(t)).attr('y2', y(t)).style('stroke', 'var(--line)').attr('stroke-dasharray', '2 5');
        g.append('text').attr('x', -10).attr('y', y(t) + 4).attr('text-anchor', 'end').style('fill', AX).attr('font-size', 11.5).text(o.yfmt(t));
      });
      g.append('line').attr('x1', 0).attr('x2', w).attr('y1', y(0)).attr('y2', y(0)).style('stroke', 'var(--ink)').attr('opacity', 0.35);
      cats.forEach((c, i) => g.append('text').attr('x', x0(i) + x0.bandwidth() / 2).attr('y', h + 22).attr('text-anchor', 'middle').style('fill', AX).attr('font-size', 12.5).text(c));
      series.forEach((s, j) => {
        const yy = v => (v >= 0 ? y(v) : y(0)), hh = v => Math.max(1, Math.abs(y(v) - y(0)));
        g.selectAll(null).data(s.values.map((v, i) => ({ v, i })).filter(d => d.v != null)).join('rect')
          .attr('x', d => x0(d.i) + x1(j)).attr('width', x1.bandwidth()).attr('rx', 4).attr('fill', s.color)
          .attr('y', anim ? y(0) : d => yy(d.v)).attr('height', anim ? 0 : d => hh(d.v))
          .call(r => { if (anim) r.transition().delay((d, i) => 150 + i * 60).duration(650).attr('y', d => yy(d.v)).attr('height', d => hh(d.v)); })
          .on('mousemove', (ev, d) => C.tip.show(`<b>${cats[d.i]}</b>${C.row(s.color, `${s.name}: <b>${o.yfmt(d.v)}</b>`)}`, ev)).on('mouseleave', C.tip.hide);
        g.selectAll(null).data(s.values.map((v, i) => ({ v, i })).filter(d => d.v != null)).join('text').attr('class', 'lbl').attr('pointer-events', 'none').attr('text-anchor', 'middle').style('font-size', '11px')
          .attr('x', d => x0(d.i) + x1(j) + x1.bandwidth() / 2).attr('y', d => (d.v >= 0 ? y(d.v) - 6 : y(d.v) + 14)).text(d => o.yfmt(d.v));
      });
    });
  }

  /* ---------- draw ---------- */
  function draw(C, D) {
    const m = model(D), { t, S, C: CAT, M } = m, X = t.extra, months = t.months || MON;
    const subShort = s => String(s).replace('Central-', 'C-');

    /* KPI ribbon */
    const bd = CAT.both_down, bu = CAT.both_up;
    C.kpis([
      { l: 'SITES ANALYSED', v: fmt(S.analysed_sites), sub: `of ${fmt(S.tracker_sites)} Tracker sites · ${fmt(S.excluded_sites)} without full comparison data`, tone: 't-blue', sparkColor: '#2563EB' },
      { l: 'ALIGNED MOVEMENT', v: fmt(S.aligned_sites), sub: `${f1(S.aligned_share_pct)}% · both moved the same way or both within bands`, progress: S.aligned_share_pct, tone: 't-teal', sparkColor: '#1D4ED8' },
      { l: 'BOTH TRAFFIC ↓ &amp; REVENUE ↓', v: fmt(bd.sites), sub: `${kg(bd.delta_traffic_gb_day)} GB/d · ${rsM(bd.delta_revenue_rs_month)}/mo`, progress: bd.share_pct, tone: 't-rose', sparkColor: '#E11D48' },
      { l: 'BOTH TRAFFIC ↑ &amp; REVENUE ↑', v: fmt(bu.sites), sub: `${kg(bu.delta_traffic_gb_day)} GB/d · ${rsM(bu.delta_revenue_rs_month)}/mo`, progress: bu.share_pct, tone: 't-green', sparkColor: '#16A34A' },
      { l: 'REVENUE HELD / UP AT TRAFFIC-DROP SITES', v: f0(S.traffic_down_revenue_held_or_up_pct), unit: '%', sub: `${fmt(S.traffic_down_revenue_held_or_up_sites)} of ${fmt(S.traffic_down_sites)} sites`, progress: S.traffic_down_revenue_held_or_up_pct, tone: 't-mint', sparkColor: '#059669' },
      { l: 'REVENUE ↑ WITHOUT TRAFFIC GROWTH', v: fmt(S.revenue_up_without_traffic_growth_sites), sub: `${rsM(S.revenue_up_without_traffic_growth_delta_rs_month)}/mo`, tone: 't-gold', sparkColor: '#CA8A04' }
    ]);

    /* slide 1 · three group trend cards */
    const AV = X.avail_ls;
    [['both_down', RED], ['both_up', GRN], ['both_flat', AMB]].forEach(([k]) => {
      const tr = t.trends[k];
      C.lines(`#tr-g-${k}`, { h: 190, labels: months, yfmt: f0, noLabels: true, series: [
        { name: 'Traffic idx', color: BLU, values: tr.traffic }, { name: 'Revenue idx', color: GRN, values: tr.revenue }] });
      const a = AV[k];
      document.getElementById(`tr-gn-${k}`).innerHTML = `Q1 = 100 · Avail ${f1(a.avail_q1)}% → ${f1(a.avail_oct)}% · ${fmt(a.avail_drop_sites)} sites (${f0(a.avail_drop_pct)}%) down ≥ 1%`;
    });
    hstack(C, '#tr-mix', m.regionRows.map(r => ({ label: r.sub_region, sites: r.sites, counts: { both_down: r.both_down_sites, both_up: r.both_up_sites, both_flat: r.both_flat_sites, divergent: r.divergent_sites } }))
      .concat([{ label: 'Central', bold: true, sites: m.central.sites, counts: { both_down: m.central.both_down_sites, both_up: m.central.both_up_sites, both_flat: m.central.both_flat_sites, divergent: m.central.divergent_sites } }]));

    const T1 = r => `<tr${r.sub_region === 'Central' ? ' style="font-weight:800"' : ''}><td class="cellname">${esc(r.sub_region)}</td><td class="num">${fmt(r.both_down_sites)}</td><td class="num ${cls(r.both_down_delta_revenue_rs_month)}">${rsM(r.both_down_delta_revenue_rs_month)}</td>
      <td class="num">${fmt(r.both_up_sites)}</td><td class="num ${cls(r.both_up_delta_revenue_rs_month)}">${rsM(r.both_up_delta_revenue_rs_month)}</td><td class="num">${fmt(r.both_flat_sites)}</td>
      <td class="num ${cls(r.aligned_delta_revenue_rs_month)}"><b>${rsM(r.aligned_delta_revenue_rs_month)}</b></td><td class="num ${cls(r.aligned_delta_traffic_gb_day)}">${kg(r.aligned_delta_traffic_gb_day)}</td></tr>`;
    document.getElementById('tr-t1').innerHTML = '<thead><tr><th>Sub-region</th><th class="num" title="Both traffic and revenue down: sites">Both ↓</th><th class="num" title="Both ↓ sites: Δ revenue per month">Δ Rev ↓</th><th class="num" title="Both traffic and revenue up: sites">Both ↑</th><th class="num" title="Both ↑ sites: Δ revenue per month">Δ Rev ↑</th><th class="num" title="Both within bands: sites">Flat</th><th class="num" title="Aligned sites (both ↓, both ↑, flat): net Δ revenue per month">Net Δ Rev</th><th class="num" title="Aligned sites: net Δ traffic, GB/day">Net Δ Data</th></tr></thead><tbody>'
      + m.regionRows.concat([m.central]).map(T1).join('') + '</tbody>';

    /* slide 2 · donut, trend, table */
    const dv = [S.traffic_down_revenue_up_sites, S.traffic_down_revenue_flat_sites, S.traffic_down_revenue_down_sites];
    const dl = ['Revenue ↑', 'Revenue flat', 'Revenue ↓'], dc = [GRN, AMB, RED];
    C.donut('#tr-donut', { h: 250, values: dv, labels: dl, colors: dc, center: 'traffic-drop sites' });
    const dm = [M[0].cells[0], M[0].cells[1], M[0].cells[2]];
    document.getElementById('tr-donut-lg').innerHTML = dl.map((l, i) => `<span><i style="background:${dc[i]}"></i>${l} · <b>${fmt(dv[i])}</b> · <u class="${cls(dm[i].delta_revenue_rs_month)}">${rsM(dm[i].delta_revenue_rs_month)}/mo</u></span>`).join('');

    const tr2 = t.trends, S2 = [
      { key: 't', name: 'Traffic (all drop sites)', color: BLU, values: tr2.traffic_down.traffic },
      { key: 'u', name: 'Rev · rev ↑ group', color: GRN, values: tr2.traffic_down_revenue_up.revenue },
      { key: 'f', name: 'Rev · rev flat group', color: AMB, values: tr2.traffic_down_revenue_flat.revenue },
      { key: 'd', name: 'Rev · rev ↓ group', color: RED, values: tr2.traffic_down_revenue_down.revenue }];
    C.withLegend('#tr-trend2', S2.map(s => ({ key: s.key, label: s.name, color: s.color })), hd =>
      C.lines('#tr-trend2', { h: 290, labels: months, yfmt: f0, series: S2.filter(s => !hd.has(s.key)) }));

    const T2 = r => `<tr${r.sub_region === 'Central' ? ' style="font-weight:800"' : ''}><td class="cellname">${esc(r.sub_region)}</td><td class="num">${fmt(r.traffic_down_sites)}</td><td class="num">${fmt(r.traffic_down_revenue_up_sites)}</td>
      <td class="num">${fmt(r.traffic_down_revenue_flat_sites)}</td><td class="num">${fmt(r.traffic_down_revenue_down_sites)}</td><td class="num"><b>${f0(r.traffic_down_revenue_held_up_pct)}%</b></td>
      <td class="num ${cls(r.traffic_down_revenue_up_delta_rs_month)}">${rsM(r.traffic_down_revenue_up_delta_rs_month)}</td><td class="num">${fmt(r.traffic_up_revenue_not_up_sites)}</td><td class="num">${fmt(r.revenue_down_traffic_flat_sites)}</td></tr>`;
    document.getElementById('tr-t2').innerHTML = '<thead><tr><th>Sub-region</th><th class="num">Traffic ↓ sites</th><th class="num">… rev ↑</th><th class="num">… rev flat</th><th class="num">… rev ↓</th><th class="num">Rev held / up %</th><th class="num">Δ Rev (traffic ↓, rev ↑)</th><th class="num">Traffic ↑, rev not ↑</th><th class="num">Rev ↓, traffic flat</th></tr></thead><tbody>'
      + m.regionRows.concat([m.central]).map(T2).join('') + '</tbody>';

    /* more comparisons */
    const mixRows = arr => arr.map(r => ({ label: r.name, sites: r.sites, counts: { both_down: r.both_down, both_up: r.both_up, both_flat: r.both_flat, divergent: r.divergent } }));
    hstack(C, '#tr-cls', mixRows(X.mix_by_class));
    hstack(C, '#tr-ter', mixRows(X.mix_by_terrain));

    const ct = X.central_trend;
    C.lines('#tr-ct', { h: 230, labels: months, yfmt: f0, noLabels: true, series: [{ name: 'Traffic idx', color: BLU, values: ct.traffic }, { name: 'Revenue idx', color: GRN, values: ct.revenue }] });
    C.lines('#tr-ca', { h: 258, labels: months, yfmt: f2, series: [{ name: 'Cell availability %', color: '#14B870', values: ct.avail }] });
    C.lines('#tr-cl', { h: 258, labels: months, yfmt: f2, series: [{ name: 'Load shedding h/day', color: '#7B61FF', values: ct.ls }] });

    const order = [['both_down', 'Both ↓', RED], ['both_up', 'Both ↑', GRN], ['both_flat', 'Both flat', AMB], ['divergent', 'Divergent', GRY], ['all', 'All sites', '#475569']];
    pairs(C, '#tr-av', order.map(([k, l, c]) => ({ label: l, color: c, a: AV[k].avail_q1, b: AV[k].avail_oct, bold: k === 'all', extra: `${fmt(AV[k].avail_sites)} sites` })), { fmt: f2, left: 78 });
    C.hbars('#tr-avd', { left: 78, rowH: 36, vfmt: v => f1(v) + '%', items: order.map(([k, l, c]) => ({ label: l, v: AV[k].avail_drop_pct, color: c,
      tip: `<b>${l}</b><div>${fmt(AV[k].avail_drop_sites)} of ${fmt(AV[k].avail_sites)} sites · ${f1(AV[k].avail_drop_pct)}%</div><div style="opacity:.7">Nov-26 availability at least 1% below Q1-26 average</div>` })) });
    pairs(C, '#tr-ls', order.map(([k, l, c]) => ({ label: l, color: c, a: AV[k].ls_q1, b: AV[k].ls_oct, bold: k === 'all' })), { fmt: f2, left: 78 });

    const Y = X.yield;
    pairs(C, '#tr-y1', order.map(([k, l, c]) => ({ label: l, color: c, a: Y.groups[k].q1, b: Y.groups[k].oct, bold: k === 'all', extra: `${pc(Y.groups[k].chg_pct)} · ${fmt(Y.groups[k].sites)} sites` })), { fmt: v => 'Rs ' + f1(v), left: 78 });
    const regs = m.R.map(r => r.sub_region);
    pairs(C, '#tr-y2', regs.map((s, i) => ({ label: s, color: ['#2F6BFF', '#00B8A9', '#FFB020', '#8B5CF6', '#F0558A', '#64748B'][i % 6], a: Y.regions[s].q1, b: Y.regions[s].oct, extra: `${pc(Y.regions[s].chg_pct)} · ${fmt(Y.regions[s].sites)} sites` })), { fmt: v => 'Rs ' + f1(v), left: 78 });

    const yc = ['Central'].concat(regs.map(subShort)), yv = k => [X.yoy.central[k]].concat(regs.map(s => X.yoy.regions[s][k]));
    gcols(C, '#tr-yoy', yc, [{ name: 'Traffic (GB/day)', color: BLU, values: yv('traffic_pct') }, { name: 'Revenue (Rs/month)', color: GRN, values: yv('revenue_pct') }], { h: 270, yfmt: v => (v > 0 ? '+' : v < 0 ? '−' : '') + f1(Math.abs(v)) + '%' });

    C.hbars('#tr-city', { left: 150, rowH: 28, vfmt: v => '−' + f1(v) + 'M', items: X.cities.map(c => ({ label: `${c.city} · ${subShort(c.sub_region)}`, v: Math.abs(c.dr) / 1e6, color: RED,
      tip: `<b>${esc(c.city)}</b> · ${esc(c.sub_region)}<div>${fmt(c.both_down_sites)} of ${fmt(c.sites)} sites both ↓ (${f0(c.both_down_pct)}%)</div><div>${rsM(c.dr)}/mo · ${kg(c.dd)} GB/d</div>` })) });

    const T3 = (title, arr) => `<tr class="sub"><td colspan="9"><b>${title}</b></td></tr>` + arr.map(r => `<tr><td class="cellname">${esc(r.name)}</td><td class="num">${fmt(r.sites)}</td>
      <td class="num">${fmt(r.both_down)} <span class="trpc">${f0(r.both_down_pct)}%</span></td><td class="num">${fmt(r.both_up)} <span class="trpc">${f0(r.both_up_pct)}%</span></td><td class="num">${fmt(r.both_flat)} <span class="trpc">${f0(r.both_flat_pct)}%</span></td>
      <td class="num">${fmt(r.divergent)} <span class="trpc">${f0(r.divergent_pct)}%</span></td><td class="num ${cls(r.both_down_dr)}">${rsM(r.both_down_dr)}</td><td class="num ${cls(r.both_up_dr)}">${rsM(r.both_up_dr)}</td><td class="num ${cls(r.net_dr)}"><b>${rsM(r.net_dr)}</b></td></tr>`).join('');
    document.getElementById('tr-t3').innerHTML = '<thead><tr><th>Segment</th><th class="num">Sites</th><th class="num">Both ↓</th><th class="num">Both ↑</th><th class="num">Both flat</th><th class="num">Divergent</th><th class="num">Both ↓ Δ Rev</th><th class="num">Both ↑ Δ Rev</th><th class="num">All sites net Δ Rev</th></tr></thead><tbody>'
      + T3('Site class', X.mix_by_class) + T3('Terrain', X.mix_by_terrain) + '</tbody>';

  }

  window.TrafRev = { ok, html, draw };
})();