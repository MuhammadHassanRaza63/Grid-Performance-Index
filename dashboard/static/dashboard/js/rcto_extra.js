/* Extra plots for RCTO dashboards 01 (Complaints & Fiber Cuts) and 02 (FOPs C1 to C6), in the style of the
   Grid Excellence report: sub-region wall, biggest movers, KPI heatmap, scorecard and month-by-month rank.
   Runs after the page's own charts (wraps pages.complaints / pages.fops from app.js). */
(function () {
  if (typeof pages === 'undefined') return;
  const GOOD = '#12A15F', BAD = '#E0245E', MUTE = '#8896B8';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = v => (v == null || isNaN(v) ? null : Number(v));
  const mean = a => { const v = (a || []).map(num).filter(x => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
  const pct = (a, b) => (a == null || b == null || !a ? null : (b - a) / Math.abs(a) * 100);
  /* lower is better for complaints and cuts: a fall is green */
  const chip = (lab, p) => p == null ? `<span class="rx-chip"><i>${lab}</i>–</span>`
    : `<span class="rx-chip ${Math.abs(p) < 0.05 ? '' : p < 0 ? 'g' : 'b'}"><i>${lab}</i>${Math.abs(p) < 0.05 ? '◆' : p < 0 ? '▼' : '▲'} ${Math.abs(p).toFixed(1)}%</span>`;
  const idx = (labels, m) => labels.indexOf(m);

  function spark(vals, color, w = 150, h = 34, meta) {
    const v = (vals || []).map(num), pts = v.map((y, i) => (y == null ? null : [i, y])).filter(Boolean);
    if (pts.length < 2) return '';
    const ys = pts.map(q => q[1]), lo = Math.min(...ys), hi = Math.max(...ys);
    const X = i => 2 + i * (w - 4) / Math.max(1, v.length - 1), Y = y => h - 3 - (hi === lo ? 0.5 : (y - lo) / (hi - lo)) * (h - 8);
    const d = pts.map((q, k) => (k ? 'L' : 'M') + X(q[0]).toFixed(1) + ',' + Y(q[1]).toFixed(1)).join('');
    const id = 'rxs' + Math.random().toString(36).slice(2, 8);
    const md = meta ? ` data-v="${esc(JSON.stringify(v))}" data-l="${esc(JSON.stringify(meta.labels || []))}" data-n="${esc(meta.name || '')}" data-c="${color}" style="cursor:crosshair"` : '';
    return `<svg class="rx-spk"${md} viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".35"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>`
      + `<path d="${d}L${X(pts[pts.length - 1][0]).toFixed(1)},${h}L${X(pts[0][0]).toFixed(1)},${h}Z" fill="url(#${id})"/><path d="${d}" fill="none" stroke="${color}" stroke-width="2.2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`;
  }
  /* tooltip on the sparklines that carry their months (data-v / data-l): hover shows the month under the pointer */
  function sparkTips(C, root) {
    (root || document).querySelectorAll('.rx-spk[data-v]').forEach(svg => {
      const v = JSON.parse(svg.dataset.v), lab = JSON.parse(svg.dataset.l), n = v.length;
      svg.addEventListener('mousemove', ev => {
        const r = svg.getBoundingClientRect(), i = Math.max(0, Math.min(n - 1, Math.round((ev.clientX - r.left) / Math.max(1, r.width) * (n - 1))));
        const p = i > 0 && v[i - 1] != null && v[i] != null && v[i - 1] ? (v[i] - v[i - 1]) / v[i - 1] * 100 : null;
        C.tip.show(`<b>${esc(svg.dataset.n)} · ${esc(lab[i] || '')} 2026</b>` + C.row(svg.dataset.c, `<b>${v[i] == null ? 'no data' : C.fmt(v[i])}</b>`)
          + (p == null ? '' : C.row(Math.abs(p) < 0.05 ? MUTE : p < 0 ? GOOD : BAD, `vs ${esc(lab[i - 1])}: <b>${p > 0 ? '+' : ''}${p.toFixed(1)}%</b>`)), ev);
      });
      svg.addEventListener('mouseleave', () => C.tip.hide());
    });
  }
  function section(html) {
    const view = document.getElementById('view'); if (!view) return null;
    const s = document.createElement('section'); s.className = 'grid'; s.innerHTML = html; view.appendChild(s); return s;
  }
  const card = (cls, title, cap, body, badge) => `<article class="card ${cls}"><div class="head"><div><h2>${title}</h2>${cap ? `<p class="cap">${cap}</p>` : ''}</div>${badge ? `<span class="badge neutral">${badge}</span>` : ''}</div>${body}</article>`;

  /* diverging bars: one or two values per row (% change), negative = better */
  function movers(C, sel, rows, series, hide) {
    hide = hide || new Set();
    if (series.some(s => s.color)) return moversPro(C, sel, rows, series, hide);
    const { tip, row } = C, n = rows.length, RH = series.length > 1 ? 44 : 34;
    C.chart(sel, { h: n * RH + 34, m: { t: 8, r: 64, b: 26, l: 64 } }, (g, w, h) => {
      const all = rows.flatMap(r => series.map(s => r[s.k])).filter(v => v != null);
      const mx = Math.max(5, d3.max(all, v => Math.abs(v)) || 5) * 1.1;
      const x = d3.scaleLinear().domain([-mx, mx]).range([0, w]).nice();
      const y = d3.scaleBand().domain(d3.range(n)).range([0, h]).padding(0.22);
      x.ticks(5).forEach(t => {
        g.append('line').attr('x1', x(t)).attr('x2', x(t)).attr('y1', 0).attr('y2', h).style('stroke', 'var(--line)').attr('stroke-dasharray', t === 0 ? null : '2 5');
        g.append('text').attr('class', 'axis').attr('x', x(t)).attr('y', h + 18).attr('text-anchor', 'middle').style('fill', 'var(--muted)').style('font', '600 11.5px var(--font)').text((t > 0 ? '+' : '') + t + '%');
      });
      const sb = d3.scaleBand().domain(d3.range(series.length)).range([0, y.bandwidth()]).padding(0.15);
      rows.forEach((r, i) => {
        g.append('text').attr('class', 'lbl').attr('x', -10).attr('y', y(i) + y.bandwidth() / 2 + 5).attr('text-anchor', 'end').style('fill', r.color).style('font', '800 14px var(--font)').text(r.name);
        series.forEach((s, j) => {
          const v = r[s.k]; if (v == null || hide.has('s' + j) || (v < 0 && hide.has('down')) || (v > 0 && hide.has('up'))) return;
          /* s.color: the bar takes the measure's colour (complaints / OFC cuts) and the ▲ ▼ arrow carries the direction;
             without it the bar is green (down) or red (up) */
          const yy = y(i) + sb(j), dcol = Math.abs(v) < 0.05 ? MUTE : v < 0 ? GOOD : BAD, col = s.color || dcol;
          g.append('rect').attr('x', Math.min(x(0), x(v))).attr('width', Math.max(2, Math.abs(x(v) - x(0)))).attr('y', yy).attr('height', sb.bandwidth()).attr('rx', 4)
            .attr('fill', col).attr('opacity', s.color ? 0.92 : j ? 0.55 : 0.95)
            .on('mousemove', ev => tip.show(`<b>${esc(r.name)} · ${s.name}</b>` + row(col, `${s.from}: <b>${C.fmt(Math.round(r[s.k + 'a']))}</b> → ${s.to}: <b>${C.fmt(Math.round(r[s.k + 'b']))}</b>`) + row(dcol, `Change: <b>${v > 0 ? '+' : ''}${v.toFixed(1)}%</b> · ${Math.abs(v) < 0.05 ? 'no change' : v < 0 ? 'down' : 'up'}`), ev))
            .on('mouseleave', tip.hide);
          const ar = s.color ? (Math.abs(v) < 0.05 ? '◆ ' : v < 0 ? '▼ ' : '▲ ') : '';
          const bw = Math.abs(x(v) - x(0)), inn = bw >= (s.color ? 66 : 52);   /* value inside the bar when it fits, else just past its end */
          g.append('text').attr('class', 'lbl').attr('pointer-events', 'none').attr('y', yy + sb.bandwidth() / 2 + 4)
            .attr('x', inn ? (x(v) + x(0)) / 2 : v >= 0 ? x(v) + 6 : x(v) - 6).attr('text-anchor', inn ? 'middle' : v >= 0 ? 'start' : 'end')
            .style('fill', inn ? '#fff' : (s.color ? dcol : col)).style('font', `800 ${series.length > 1 ? 11.5 : 12.5}px var(--font)`).text(ar + (v > 0 ? '+' : '') + v.toFixed(1) + '%');
        });
      });
    });
  }


  /* the complaints & OFC cuts movers: one band per sub-region, a pink (complaints) and an orange (OFC cuts) bar,
     ▲ / ▼ and the % change at the end of each bar (green = down, red = up) */
  function moversPro(C, sel, rows, series, hide) {
    const { tip, row } = C, n = rows.length, RH = 78;
    C.chart(sel, { h: n * RH + 44, m: { t: 6, r: 78, b: 30, l: 70 } }, (g, w, h, svg, anim) => {
      const all = rows.flatMap(r => series.map(s => r[s.k])).filter(v => v != null);
      const mx = Math.max(10, d3.max(all, v => Math.abs(v)) || 10) * 1.12;
      const x = d3.scaleLinear().domain([-mx, mx]).range([0, w]).nice();
      const y = d3.scaleBand().domain(d3.range(n)).range([0, h]).paddingInner(0.1).paddingOuter(0.04);
      const sb = d3.scaleBand().domain(d3.range(series.length)).range([0, y.bandwidth()]).paddingInner(0.14).paddingOuter(0.12);
      /* bands */
      rows.forEach((r, i) => g.append('rect').attr('x', -66).attr('width', w + 66 + 74).attr('y', y(i)).attr('height', y.bandwidth()).attr('rx', 10)
        .style('fill', i % 2 ? 'transparent' : 'color-mix(in srgb, var(--ink) 3.5%, transparent)'));
      /* grid + axis */
      x.ticks(6).forEach(t => {
        g.append('line').attr('x1', x(t)).attr('x2', x(t)).attr('y1', 0).attr('y2', h).style('stroke', t === 0 ? 'var(--ink)' : 'var(--line)')
          .attr('stroke-width', t === 0 ? 1.6 : 1).attr('opacity', t === 0 ? 0.55 : 1).attr('stroke-dasharray', t === 0 ? null : '3 5');
        g.append('text').attr('x', x(t)).attr('y', h + 20).attr('text-anchor', 'middle').style('fill', 'var(--muted)').style('font', '700 12px var(--font)').text((t > 0 ? '+' : '') + t + '%');
      });
      rows.forEach((r, i) => {
        /* sub-region chip */
        const cy = y(i) + y.bandwidth() / 2;
        g.append('rect').attr('x', -60).attr('y', cy - 13).attr('width', 48).attr('height', 30).attr('rx', 15).style('fill', r.color).attr('opacity', 0.15);
        g.append('text').attr('x', -36).attr('y', cy + 5.5).attr('text-anchor', 'middle').style('fill', r.color).style('font', '800 15px var(--font)').text(r.name);
        series.forEach((s, j) => {
          const v = r[s.k]; if (v == null || hide.has('s' + j) || (v < 0 && hide.has('down')) || (v > 0 && hide.has('up'))) return;
          const yy = y(i) + sb(j), bh = sb.bandwidth(), dcol = Math.abs(v) < 0.05 ? MUTE : v < 0 ? GOOD : BAD;
          const x0 = x(0), x1 = x(v), bw = Math.max(3, Math.abs(x1 - x0)), bx = v < 0 ? x0 - bw : x0;
          const bar = g.append('rect').attr('y', yy).attr('height', bh).attr('rx', Math.min(7, bh / 2)).style('fill', s.color).attr('opacity', 0.95)
            .attr('x', anim ? x0 : bx).attr('width', anim ? 0 : bw);
          if (anim) bar.transition().delay(150 + i * 70 + j * 40).duration(650).ease(d3.easeCubicOut).attr('x', bx).attr('width', bw);
          bar.on('mousemove', ev => tip.show(`<b>${esc(r.name)} · ${s.name}</b>` + row(s.color, `${s.from}: <b>${C.fmt(Math.round(r[s.k + 'a']))}</b> → ${s.to}: <b>${C.fmt(Math.round(r[s.k + 'b']))}</b>`)
              + row(dcol, `Change: <b>${v > 0 ? '+' : ''}${v.toFixed(1)}%</b> · ${Math.abs(v) < 0.05 ? 'no change' : v < 0 ? 'down' : 'up'}`), ev))
            .on('mouseleave', tip.hide);
          /* value at the end of the bar, in a soft pill */
          const ar = Math.abs(v) < 0.05 ? '◆' : v < 0 ? '▼' : '▲', txt = `${ar} ${v > 0 ? '+' : ''}${v.toFixed(1)}%`, tw = txt.length * 7.8 + 14;
          const lx = v < 0 ? bx - 6 - tw : bx + bw + 6;
          const lab = g.append('g').attr('pointer-events', 'none');
          lab.append('rect').attr('x', lx).attr('y', yy + bh / 2 - 11).attr('width', tw).attr('height', 22).attr('rx', 11).style('fill', dcol).attr('opacity', 0.12);
          lab.append('text').attr('x', lx + tw / 2).attr('y', yy + bh / 2 + 4.5).attr('text-anchor', 'middle').style('fill', dcol).style('font', '800 13px var(--font)').text(txt);
        });
      });
    });
  }

  /* ============ 01 · Complaints & Fiber Cuts ============ */
  function complaintsExtra(C) {
    const D = C.D, T = C.T;
    let L = D.labels || [], subs = D.subs || [];
    if (!subs.length || L.length < 2) return;
    /* complaints (cx) and OFC cuts (ofc) both run past the main months (Nov): move the whole section to the last month */
    const X = D.cx, LO = (D.ofc && D.ofc.labels) || L;
    if (X && X.labels && X.labels.length > L.length && D.ofc && D.ofc.subs && LO.length >= X.labels.length) {
      L = X.labels;
      subs = subs.map(s => { const c = (X.subs[s.team] || []).slice(0, L.length), o = (D.ofc.subs[s.team] || []).slice(0, L.length);
        return Object.assign({}, s, { complaints: c, cuts: o, total: c.reduce((t, v) => t + (num(v) || 0), 0), cuts_total: o.reduce((t, v) => t + (num(v) || 0), 0) }); });
    }
    const io = L.length - 1, is = io - 1, q3 = ['Jul', 'Aug', 'Sep'].map(m => idx(L, m)).filter(i => i >= 0);
    const q4 = ['Oct', 'Nov', 'Dec'].map(m => idx(L, m)).filter(i => i >= 0), MN = q4.length >= 2 ? L[io] : null;
    const R = subs.map(s => {
      const c = s.complaints || [], o = s.cuts || [];
      const r = { name: 'C' + s.team, color: (T.teams || [])[s.team - 1] || '#64748B', c, o,
        cO: num(c[io]), cS: num(c[is]), oO: num(o[io]), oS: num(o[is]),
        cQ: q3.length === 3 ? mean(q3.map(i => c[i])) : null, oQ: q3.length === 3 ? mean(q3.map(i => o[i])) : null, cT: s.total, oT: s.cuts_total };
      r.cm = pct(r.cS, r.cO); r.om = pct(r.oS, r.oO); r.cq = pct(r.cQ, r.cO); r.oq = pct(r.oQ, r.oO);
      r.cma = r.cS; r.cmb = r.cO; r.oma = r.oS; r.omb = r.oO;
      r.per = r.oO ? r.cO / r.oO : null;
      /* Q4 = monthly average of the Q4 months in the data (Oct + Nov), against Q3 */
      r.cN = MN ? mean(q4.map(i => c[i])) : null; r.cnq = r.cN == null ? null : pct(r.cQ, r.cN);
      r.oN = MN ? mean(q4.map(i => o[i])) : null; r.onq = r.oN == null ? null : pct(r.oQ, r.oN);
      return r;
    });
    const M = L[io], P = L[is];

    // ---- sub-region wall (Grid report: sub-region score cards)
    const wall = [...R].sort((a, b) => (b.cO || 0) - (a.cO || 0)).map((r, i) => `
      <div class="rx-wcard" style="--c:${r.color}">
        <div class="rx-wtop"><b>${r.name}</b><em>${M} 2026</em></div>
        <div class="rx-wrow"><span>Complaints</span><strong>${C.fmt(r.cO)}</strong>${chip(P + '→' + M, r.cm)}</div>
        ${spark(r.c, T.complaints, 150, 34, { labels: L, name: r.name + ' · Complaints' })}
        <div class="rx-wrow"><span>OFC cuts</span><strong>${C.fmt(r.oO)}</strong>${chip(P + '→' + M, r.om)}</div>
        ${spark(r.o, T.cuts, 150, 34, { labels: L, name: r.name + ' · OFC cuts' })}
        <div class="rx-wfoot"><span>Jan–${M}: <b>${C.fmt(r.cT)}</b> complaints · <b>${C.fmt(r.oT)}</b> cuts</span></div>
      </div>`).join('');
    const ws = section(card('c12', `Sub-region wall · ${M} 2026`, 'Ranked by complaints this month · hover a line for each month', `<div class="rx-wall">${wall}</div>`, `${R.length} sub-regions`));
    sparkTips(C, ws);

    // ---- biggest movers + KPI heatmap
    const s = section(card('c12', `Biggest movers · complaints &amp; OFC cuts by sub-region · ${P} → ${M}`, `% change per sub-region, ${P} 2026 to ${M} 2026`, '<div class="chart" id="rx-mov"></div>')
      + card('c12', `Central A vs Central B · complaints &amp; OFC cuts · Jan–${M} 2026`, `Big region · ${P} vs ${M}`, '<div class="chart" id="rx-big"></div><div id="rx-bigt"></div>'));
    if (!s) return;
    /* each row has two bars: pink = complaints, orange = OFC cuts; ▲ up / ▼ down. Legend hides a measure or a direction */
    const MR = [...R].sort((a, b) => (a.cm ?? 0) - (b.cm ?? 0)), MS = [{ k: 'cm', name: 'Complaints', short: 'C', from: P, to: M, color: T.complaints }, { k: 'om', name: 'OFC cuts', short: 'F', from: P, to: M, color: T.cuts }];
    C.withLegend('#rx-mov', [{ key: 's0', label: 'Complaints', color: T.complaints }, { key: 's1', label: 'OFC cuts', color: T.cuts },
      { key: 'down', label: '▼ Down', color: '#CBD5E1' }, { key: 'up', label: '▲ Up', color: '#CBD5E1' }], hd => movers(C, '#rx-mov', MR, MS, hd));
    bigRegion(C, R, L, io, q3, MN, q4);
  }


  /* Central A vs Central B: the sub-regions grouped by the Big Region column of the complaint file (BIGMAP from the server).
     Bars = complaints per month for each big region; table = previous month vs latest month, share, OFC cuts, complaints per cut. */
  function bigRegion(C, R, L, io, q3, MN, q4) {
    const host = document.getElementById('rx-big'); if (!host) return;
    const BM = window.BIGMAP;
    if (!BM || !Object.keys(BM).length) { host.innerHTML = '<p class="cap">Big region not loaded: run python manage.py load_integrated</p>'; return; }
    const COL = ['#2F6BFF', '#F0558A', '#00B8A9', '#FFB020'], M = L[io], P = L[io - 1];
    const G = Object.keys(BM).map((name, gi) => {
      const rs = R.filter(r => BM[name].includes(+r.name.slice(1)));
      const add = k => L.map((_, i) => rs.reduce((t, r) => t + (num(r[k][i]) || 0), 0));
      const c = add('c'), o = add('o');
      return { name, color: COL[gi % COL.length], subs: rs.map(r => r.name), c, o,
        cO: c[io], oO: o[io], cP: io > 0 ? c[io - 1] : null, oP: io > 0 ? o[io - 1] : null, cT: c.slice(0, io + 1).reduce((a, b) => a + b, 0) };
    }).filter(g => g.subs.length);
    if (!G.length) return;
    const octAll = G.reduce((t, g) => t + g.cO, 0), totAll = G.reduce((t, g) => t + g.cT, 0);
    const { tip, row } = C;
    C.withLegend('#rx-big', G.map((g, j) => ({ key: String(j), label: `${g.name} · ${g.subs.join(', ')}`, color: g.color })), hd =>
    C.chart('#rx-big', { h: 300, m: { t: 26, r: 10, b: 28, l: 44 } }, (g, w, h) => {
      const x = d3.scaleBand().domain(L.slice(0, io + 1)).range([0, w]).padding(0.22);
      const xi = d3.scaleBand().domain(d3.range(G.length)).range([0, x.bandwidth()]).padding(0.08);
      const y = d3.scaleLinear().domain([0, d3.max(G, gg => d3.max(gg.c.slice(0, io + 1))) * 1.16]).nice().range([h, 0]);
      /* previous month (blue) and latest month (green) highlighted */
      [[io - 1, '#2563EB', 'rgba(37,99,235,.10)'], [io, '#12A15F', 'rgba(18,161,95,.13)']].forEach(([i, tc, bg]) => {
        if (i < 0) return;
        g.append('rect').attr('x', x(L[i]) - 4).attr('width', x.bandwidth() + 8).attr('y', -18).attr('height', h + 18).attr('rx', 8).style('fill', bg);
        g.append('text').attr('x', x(L[i]) + x.bandwidth() / 2).attr('y', -6).attr('text-anchor', 'middle').style('fill', tc).style('font', '800 11px var(--font)').text(L[i]);
      });
      y.ticks(5).forEach(tk => {
        g.append('line').attr('x1', 0).attr('x2', w).attr('y1', y(tk)).attr('y2', y(tk)).style('stroke', 'var(--line)').attr('stroke-dasharray', '2 5');
        g.append('text').attr('x', -8).attr('y', y(tk) + 4).attr('text-anchor', 'end').style('fill', 'var(--muted)').style('font', '600 11px var(--font)').text(C.fmt(tk));
      });
      L.slice(0, io + 1).forEach((m, i) => {
        g.append('text').attr('x', x(m) + x.bandwidth() / 2).attr('y', h + 18).attr('text-anchor', 'middle').style('fill', i === io ? 'var(--ink)' : 'var(--muted)').style('font', `${i === io ? 800 : 600} 11.5px var(--font)`).text(m);
        G.forEach((gg, j) => {
          if (hd.has(String(j))) return;
          const v = gg.c[i];
          g.append('rect').attr('x', x(m) + xi(j)).attr('width', xi.bandwidth()).attr('y', y(v)).attr('height', h - y(v)).attr('rx', 3)
            .attr('fill', gg.color).attr('opacity', i === io ? 1 : 0.72)
            .on('mousemove', ev => tip.show(`<b>${m} 2026</b>` + G.map(q => row(q.color, `${q.name}: <b>${C.fmt(q.c[i])}</b> complaints · ${C.fmt(q.o[i])} OFC cuts`)).join('')
              + row('var(--muted)', `${gg.name} share: <b>${(100 * v / G.reduce((t, q) => t + q.c[i], 0)).toFixed(1)}%</b>`), ev))
            .on('mouseleave', tip.hide);
          /* value written vertically in the middle of the bar; font sized to the bar (width and height), above the bar only when even 8px cannot fit */
          const tx = C.fmt(v), cx = x(m) + xi(j) + xi.bandwidth() / 2, bh = h - y(v);
          const fs = Math.min(16, xi.bandwidth() * 0.72, (bh - 8) / (tx.length * 0.6)), inn = fs >= 8;
          g.append('text').attr('transform', `translate(${cx},${inn ? y(v) + bh / 2 : y(v) - 5}) rotate(-90)`).attr('dy', '0.35em')
            .attr('text-anchor', inn ? 'middle' : 'start').attr('pointer-events', 'none')
            .style('fill', inn ? '#fff' : gg.color).style('font', `800 ${inn ? fs.toFixed(1) : 11}px var(--font)`).text(tx);
        });
      });
    }));
    const ch = p => chip('', p).replace('<i></i>', '');
    document.getElementById('rx-bigt').innerHTML = `<div class="tscroll"><table class="tbl rx-bigtbl"><thead><tr><th>Big region</th><th class="num">Complaints ${P}</th><th class="num">Complaints ${M}</th><th class="num">${P} → ${M}</th>`
      + `<th class="num">Share ${M}</th><th class="num">OFC cuts ${P}</th><th class="num">OFC cuts ${M}</th><th class="num">${P} → ${M}</th><th class="num">Complaints per cut</th><th class="num">Complaints Jan–${M}</th></tr></thead><tbody>`
      + G.map(g => `<tr><td><b style="color:${g.color}">${g.name}</b></td><td class="num">${C.fmt(g.cP)}</td><td class="num"><b>${C.fmt(g.cO)}</b></td><td class="num">${ch(pct(g.cP, g.cO))}</td>`
        + `<td class="num">${(100 * g.cO / octAll).toFixed(1)}%</td><td class="num">${C.fmt(g.oP)}</td><td class="num"><b>${C.fmt(g.oO)}</b></td><td class="num">${ch(pct(g.oP, g.oO))}</td>`
        + `<td class="num">${g.oO ? (g.cO / g.oO).toFixed(2) : '–'}</td><td class="num">${C.fmt(g.cT)} <span class="cap">(${(100 * g.cT / totAll).toFixed(1)}%)</span></td></tr>`).join('')
      + '</tbody></table></div>';
  }

  /* KPI heatmap (Grid report style): change cells green / red by size, level cells shaded by rank */
  function heatmap(C, sel, R, COLS) {
    const host = document.querySelector(sel); if (!host) return;
    const ext = {}; COLS.forEach(c => { const v = R.map(r => r[c.k]).filter(x => x != null); ext[c.k] = [d3.min(v), d3.max(v), d3.max(v, x => Math.abs(x)) || 1]; });
    const bg = (c, v) => {
      if (v == null) return 'transparent';
      if (c.chg) { const a = Math.min(1, Math.abs(v) / Math.max(10, ext[c.k][2])); return Math.abs(v) < 0.05 ? 'rgba(148,163,184,.12)' : (v < 0 ? `rgba(18,161,95,${0.15 + a * 0.6})` : `rgba(224,36,94,${0.15 + a * 0.6})`); }
      const [lo, hi] = ext[c.k], t = hi > lo ? (v - lo) / (hi - lo) : 0.5;   // more = worse
      return `rgba(224,36,94,${0.06 + t * 0.42})`;
    };
    host.innerHTML = `<div class="rx-hwrap"><table class="rx-heat"><thead><tr><th></th>${COLS.map(c => `<th>${c.h}</th>`).join('')}</tr></thead><tbody>`
      + R.map(r => `<tr><td class="rx-hn" style="color:${r.color}">${r.name}</td>${COLS.map(c => { const v = r[c.k];
        return `<td style="background:${bg(c, v)}">${v == null ? '–' : c.chg ? (v > 0 ? '+' : '') + v.toFixed(1) + '%' : c.f(v)}</td>`; }).join('')}</tr>`).join('')
      + '</tbody></table></div>';
  }

  /* ============ 02 · FOPs C1 to C6 ============ */
  function fopsExtra(C) {
    const D = C.D, T = C.T, teams = D.teams || [];
    let L = D.labels || [], X = D.matrix || [];
    const CX = (typeof DATA !== 'undefined' && DATA.complaints || {}).cx;   /* complaints to the last complaint month (Nov) */
    if (CX && CX.labels && CX.labels.length > L.length && CX.fops) { L = CX.labels; X = teams.map(t => (CX.fops[t] || []).map(v => v || 0)); }
    if (!X.length || L.length < 2) return;
    const io = L.length - 1, is = io - 1, q3 = ['Jul', 'Aug', 'Sep'].map(m => idx(L, m)).filter(i => i >= 0);
    const q4 = ['Oct', 'Nov', 'Dec'].map(m => idx(L, m)).filter(i => i >= 0), Q4 = q4.length >= 2;
    const M = L[io], P = L[is];
    const monthTot = L.map((_, i) => d3.sum(X, r => r[i] || 0));
    const R = teams.map((t, i) => {
      const s = X[i] || [], r = { name: 'C' + t, color: (T.teams || [])[i] || '#64748B', s,
        o: num(s[io]), p: num(s[is]), q: q3.length === 3 ? mean(q3.map(j => s[j])) : null, tot: d3.sum(s) };
      r.mom = pct(r.p, r.o); r.vq = pct(r.q, r.o); r.share = monthTot[io] ? r.o / monthTot[io] * 100 : null;
      r.vqa = r.q; r.vqb = r.o; r.moma = r.p; r.momb = r.o;
      r.n = Q4 ? mean(q4.map(j => s[j])) : null; r.vn = pct(r.q, r.n); r.vna = r.q; r.vnb = r.n;
      return r;
    });

    // ---- scorecard (Grid report: Scorecard / Sub-region score)
    const rows = [...R].sort((a, b) => (b.o || 0) - (a.o || 0)).map((r, i) => `<tr style="--c:${r.color}">
        <td><span class="rx-rk">${i + 1}</span></td><td class="rx-tn"><i></i><b>${r.name}</b></td>
        <td class="num"><b>${C.fmt(r.o)}</b></td><td class="num">${r.share == null ? '–' : r.share.toFixed(1) + '%'}<span class="rx-sh"><i style="width:${Math.min(100, (r.share || 0) * 2.5)}%"></i></span></td>
        <td class="num">${C.fmt(r.p)}</td><td class="num">${chip('', r.mom)}</td>
        <td class="num">${C.fmt(r.tot)}</td><td class="rx-tr">${spark(r.s, r.color, 150, 30)}</td></tr>`).join('');
    section(card('c12', `FOPs scorecard · ${M} 2026`, 'Ranked by complaints this month',
      `<div class="rx-hwrap"><table class="tbl rx-score"><thead><tr><th>#</th><th>Team</th><th class="num">${M}</th><th class="num">Share</th><th class="num">${P}</th><th class="num">${P} → ${M}</th><th class="num">Jan–${M}</th><th>Trend</th></tr></thead><tbody>${rows}</tbody></table></div>`, `${R.length} teams`));

    // ---- rank month by month (Grid ranking trend) + movers, previous month -> latest month
    const s = section(card('c7', 'Team rank, month by month', '1 = most complaints', '<div class="chart" id="rx-bump"></div>')
      + card('c5', `Biggest movers · complaints per FOPs team · ${P} → ${M} (% change)`, '', '<div class="chart" id="rx-mov2"></div>'));
    if (!s) return;
    const rank = L.map((_, i) => { const o = R.map((r, k) => ({ k, v: r.s[i] || 0 })).sort((a, b) => b.v - a.v); const rk = []; o.forEach((x, j) => { rk[x.k] = j + 1; }); return rk; });
    C.chart('#rx-bump', { h: 330, m: { t: 18, r: 54, b: 30, l: 44 } }, (g, w, h) => {
      const x = d3.scalePoint().domain(d3.range(L.length)).range([0, w]).padding(0.3);
      const y = d3.scaleLinear().domain([1, R.length]).range([0, h]);
      if (C.q3oct) C.q3oct(g, L, i => x(i), x.step(), h, false, -6);   /* Oct and Nov highlighted */
      d3.range(1, R.length + 1).forEach(k => {
        g.append('line').attr('x1', 0).attr('x2', w).attr('y1', y(k)).attr('y2', y(k)).style('stroke', 'var(--line)').attr('stroke-dasharray', '2 5');
        g.append('text').attr('class', 'axis').attr('x', -14).attr('y', y(k) + 4).attr('text-anchor', 'end').style('fill', 'var(--muted)').style('font', '700 12px var(--font)').text('#' + k);
      });
      L.forEach((l, i) => g.append('text').attr('class', 'axis').attr('x', x(i)).attr('y', h + 22).attr('text-anchor', 'middle').style('fill', 'var(--muted)').style('font', '600 12px var(--font)').text(l));
      R.forEach((r, k) => {
        const pts = L.map((_, i) => [x(i), y(rank[i][k])]);
        g.append('path').attr('d', d3.line().curve(d3.curveMonotoneX)(pts)).attr('fill', 'none').attr('stroke', r.color).attr('stroke-width', 3.2).attr('stroke-linecap', 'round').attr('opacity', 0.9);
        pts.forEach((p, i) => g.append('circle').attr('cx', p[0]).attr('cy', p[1]).attr('r', i === L.length - 1 ? 7 : 4.5).attr('fill', r.color).style('stroke', 'var(--card)').style('stroke-width', 2)
          .on('mousemove', ev => C.tip.show(`<b>${r.name} · ${L[i]}</b>` + C.row(r.color, `Rank <b>#${rank[i][k]}</b> · ${C.fmt(r.s[i])} complaints`), ev)).on('mouseleave', C.tip.hide));
        g.append('text').attr('class', 'lbl').attr('x', x(L.length - 1) + 12).attr('y', y(rank[L.length - 1][k]) + 5).style('fill', r.color).style('font', '800 13px var(--font)').text(r.name);
      });
    });
    movers(C, '#rx-mov2', [...R].sort((a, b) => (a.mom ?? 0) - (b.mom ?? 0)), [{ k: 'mom', name: 'Complaints', short: '', from: P, to: M }]);
    statusBars(C, 'resolution', 'Resolution status', 'rr');
    statusBars(C, 'closure', 'Closure state', 'rc');
  }

  /* ---- resolution status per sub-region: 100% stacked bars, one dataset at a time (CPM, CRR, CRS, L-3 TAT) */
  function statusBars(C, key, title, id) {
    const RS = (typeof DATA !== 'undefined' && DATA[key]) || C.D[key];
    if (!RS || !RS.sets) return;
    const T = C.T, LAB = RS.labels || [];
    const DS = [['CPM', 'CPM'], ['CRR', 'CRR'], ['CRS', 'CRS'], ['TAT', 'L-3 TAT']].filter(([k]) => RS.sets[k]);
    if (!DS.length) return;
    const COL = { 'Resolved': '#12A15F', 'Future Resolved': '#3B82F6', 'Pending Resolution': '#F59E0B', 'Not Resolved': '#E0245E',
      'Within TAT': '#12A15F', 'Pending Within TAT': '#F59E0B', 'TAT Over': '#E0245E',
      'Closed by System': '#3B5BDB', 'Complaint Closed with Timeline': '#12A15F', 'Closed by Customer': '#F0147F',
      'Issue Resolved - Customer Response Awaited': '#F59E0B', 'Other': '#94A3B8' };
    const s = section(card('c12', title, '% of tickets',
      `<div class="rx-mchips" id="rx-${id}ds"></div><div class="rx-mchips" id="rx-${id}mon"></div><div class="chart" id="rx-${id}"></div><div class="legend static" id="rx-${id}lg"></div>`));
    if (!s) return;
    let ds = DS[0][0], mon = 'all', off = new Set();   /* legend toggle: hidden statuses */
    const hasF = DS.every(([k]) => RS.sets[k].nf), h2 = s.querySelector('h2'), capEl = s.querySelector('.cap');
    let grp = 'geo';
    const head = () => { h2.textContent = title + (grp === 'fops' ? ' by FOPs team' : ' by sub-region'); capEl.textContent = '% of tickets per ' + (grp === 'fops' ? 'FOPs team' : 'sub-region'); };
    const dsEl = s.querySelector(`#rx-${id}ds`), monEl = s.querySelector(`#rx-${id}mon`), lgEl = s.querySelector(`#rx-${id}lg`);
    dsEl.innerHTML = DS.map(([k, n]) => `<button type="button" data-k="${k}"${k === ds ? ' class="on"' : ''}>${n}</button>`).join('');
    const monChips = () => {
      const ms = RS.sets[ds].months || [], last = LAB[ms[ms.length - 1] - 1] || '';
      monEl.innerHTML = `<button type="button" data-m="all"${mon === 'all' ? ' class="on"' : ''}>${ms.length > 1 ? `${LAB[ms[0] - 1]}–${last}` : last}</button>`
        + (ms.length > 1 ? ms.map(m => `<button type="button" data-m="${m}"${String(mon) === String(m) ? ' class="on"' : ''}>${LAB[m - 1]}</button>`).join('') : '');
    };
    const draw = () => {
      const S = RS.sets[ds], st = S.statuses, ms = S.months || [];
      const sum = a => mon === 'all' ? d3.sum(a || []) : (a || [])[mon - 1] || 0;
      const rows = d3.range(1, 7).map(t => {
        const NN = (grp === 'fops' ? S.nf : S.n) || {}, n = NN[t] || NN[String(t)] || {}, v = st.map(k => sum(n[k])), tot = d3.sum(v);
        return { name: 'C' + t, color: (T.teams || [])[t - 1] || '#64748B', v, tot, vt: d3.sum(v.filter((_, j) => !off.has(st[j]))) };
      }).filter(r => r.vt > 0);
      const allTot = st.map((k, i) => d3.sum(rows, r => r.v[i]));
      const GT = d3.sum(allTot) || 1;
      lgEl.innerHTML = st.map((k, i) => `<button type="button" class="lg${off.has(k) ? ' off' : ''}" data-s="${esc(k)}"><i style="background:${COL[k] || MUTE}"></i>${k} · ${(allTot[i] / GT * 100).toFixed(1)}%</button>`).join('');
      const per = mon === 'all' ? (ms.length > 1 ? `${LAB[ms[0] - 1]}–${LAB[ms[ms.length - 1] - 1]}` : LAB[ms[0] - 1]) : LAB[mon - 1];
      C.chart(`#rx-${id}`, { h: Math.max(1, rows.length) * 46 + 34, m: { t: 6, r: 78, b: 26, l: 48 } }, (g, w, h) => {
        if (!rows.length) { g.append('text').attr('x', w / 2).attr('y', h / 2).attr('text-anchor', 'middle').style('fill', 'var(--muted)').text('No tickets'); return; }
        const x = d3.scaleLinear().domain([0, 100]).range([0, w]);
        const y = d3.scaleBand().domain(d3.range(rows.length)).range([0, h]).padding(0.26);
        [0, 25, 50, 75, 100].forEach(t => {
          g.append('line').attr('x1', x(t)).attr('x2', x(t)).attr('y1', 0).attr('y2', h).style('stroke', 'var(--line)').attr('stroke-dasharray', '2 5');
          g.append('text').attr('x', x(t)).attr('y', h + 18).attr('text-anchor', 'middle').style('fill', 'var(--muted)').style('font', '600 11.5px var(--font)').text(t + '%');
        });
        rows.forEach((r, i) => {
          const yy = y(i), bh = y.bandwidth();
          g.append('text').attr('x', -10).attr('y', yy + bh / 2 + 5).attr('text-anchor', 'end').style('fill', r.color).style('font', '800 14px var(--font)').text(r.name);
          let acc = 0;
          r.v.forEach((v, j) => {
            if (!v || off.has(st[j])) return;
            const p = v / r.vt * 100, x0 = x(acc), ww = Math.max(1.5, x(acc + p) - x0), col = COL[st[j]] || MUTE;
            acc += p;
            g.append('rect').attr('x', x0).attr('y', yy).attr('width', ww).attr('height', bh).attr('fill', col)
              .style('stroke', 'var(--card)').style('stroke-width', 1)
              .on('mousemove', ev => C.tip.show(`<b>${grp === 'geo' ? 'Sub-region ' : ''}${r.name} · ${DS.find(d => d[0] === ds)[1]} · ${per}</b>`
                + st.map((k, q) => C.row(COL[k] || MUTE, `${k}: <b>${C.fmt(r.v[q])}</b> (${(r.v[q] / r.tot * 100).toFixed(1)}%)`)).join(''), ev))
              .on('mouseleave', C.tip.hide);
            if (ww >= 44) g.append('text').attr('pointer-events', 'none').attr('x', x0 + ww / 2).attr('y', yy + bh / 2 + 4.5).attr('text-anchor', 'middle')
              .style('fill', '#fff').style('font', '800 12px var(--font)').text(p.toFixed(p >= 99.95 ? 0 : 1) + '%');
          });
          g.append('text').attr('x', w + 10).attr('y', yy + bh / 2 + 5).style('fill', 'var(--ink)').style('font', '800 13px var(--font)').text(C.fmt(r.vt));
        });
      });
    };
    lgEl.onclick = e => { const b = e.target.closest('button'); if (!b) return; const k = b.dataset.s;
      if (off.has(k)) off.delete(k); else if (off.size < RS.sets[ds].statuses.length - 1) off.add(k); draw(); };
    dsEl.onclick = e => { const b = e.target.closest('button'); if (!b) return; ds = b.dataset.k; mon = 'all'; off = new Set();
      dsEl.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); monChips(); draw(); };
    monEl.onclick = e => { const b = e.target.closest('button'); if (!b) return; mon = b.dataset.m === 'all' ? 'all' : +b.dataset.m; monChips(); draw(); };
    if (hasF && typeof grpToggle === 'function') grp = grpToggle(`#rx-${id}`, g => { grp = g; head(); draw(); }) || 'fops';
    head(); monChips(); draw();
  }

  /* ============ 01 · complaint type: share per month (pie) + previous month vs latest month (bars) ============ */
  function typeMix(C) {
    const D = C.D, host = document.getElementById('mix');
    if (!D.mix || !host || !D.monthly) return;
    const CX = D.cx && D.cx.labels && D.cx.labels.length > (D.labels || []).length && D.cx.mix ? D.cx : null;
    const L = CX ? CX.labels : D.labels || [], io = L.length - 1, q3 = ['Jul', 'Aug', 'Sep'].map(m => idx(L, m)).filter(i => i >= 0);
    const PM = L[io - 1], LB = L[io] + ' 2026';
    const BASE = ['Coverage', 'Data speed', 'Call quality'], KEYS = BASE.concat('Other');
    const COLS = ['#F0147F', '#3B5BDB', '#F9A8D4', '#94A3B8'];
    const tot = CX ? CX.complaints : D.monthly.complaints || [], MX = CX ? CX.mix : D.mix;
    const data = {}; BASE.forEach(k => { data[k] = (MX[k] || []).map(v => v || 0); });
    data.Other = L.map((_, i) => Math.max(0, (tot[i] || 0) - d3.sum(BASE, k => data[k][i] || 0)));
    const val = (k, m) => (m === 'all' ? d3.sum(data[k]) : data[k][m] || 0);

    const s = document.createElement('section'); s.className = 'grid';
    const chips = `<div class="rx-mchips" id="rx-pmon"><button type="button" class="on" data-m="all">Jan–${L[io]}</button>${L.map((l, i) => `<button type="button" data-m="${i}">${l}</button>`).join('')}</div>`;
    s.innerHTML = card('c5', 'Complaint type · share', '% of complaints by type', chips + '<div class="rx-pie"><div class="chart" id="rx-pie"></div><div class="rx-plist" id="rx-plist"></div></div>')
      + card('c7', `Complaint type · ${PM} vs ${L[io]}`, `${PM} 2026 vs ${L[io]} 2026`, '<div class="chart" id="rx-tq3"></div>');
    host.closest('section').after(s);

    /* the type list is the legend: click a type to hide / show it in the pie (shares are of the types shown) */
    const off = new Set(); let curM = 'all';
    const drawPie = m => {
      curM = m;
      const on = KEYS.map((k, i) => i).filter(i => !off.has(KEYS[i]));
      const v = KEYS.map(k => val(k, m)), sum = d3.sum(on, i => v[i]) || 1;
      C.donut('#rx-pie', { values: on.map(i => v[i]), colors: on.map(i => COLS[i]), labels: on.map(i => KEYS[i]), h: 250, center: m === 'all' ? `Jan–${L[io]}` : `${L[m]} 2026` });
      document.getElementById('rx-plist').innerHTML = KEYS.map((k, i) => `<div role="button" tabindex="0" data-k="${k}" aria-pressed="${!off.has(k)}" title="Click to hide / show ${k}" style="--c:${COLS[i]};cursor:pointer;${off.has(k) ? 'opacity:.4;' : ''}"><i></i><span>${k}</span><b>${off.has(k) ? '–' : (v[i] / sum * 100).toFixed(1) + '%'}</b><em>${C.fmt(v[i])}</em></div>`).join('');
    };
    const plist = document.getElementById('rx-plist');
    const flip = e => { const d = e.target.closest('[data-k]'); if (!d) return;
      const k = d.dataset.k; if (off.has(k)) off.delete(k); else if (off.size < KEYS.length - 1) off.add(k); drawPie(curM); };
    plist.onclick = flip;
    plist.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(e); } };
    document.getElementById('rx-pmon').onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      s.querySelectorAll('#rx-pmon button').forEach(x => x.classList.toggle('on', x === b));
      drawPie(b.dataset.m === 'all' ? 'all' : +b.dataset.m);
    };
    drawPie('all');

    if (io < 1) return;
    const BK = KEYS.filter(k => d3.sum(data[k]) > 0);
    const R = BK.map(k => { const q = data[k][io - 1], o = data[k][io]; return { k, c: COLS[KEYS.indexOf(k)], q, o, p: pct(q, o) }; });
    C.withLegend('#rx-tq3', [{ key: '0', label: `${PM} 2026`, color: '#94A3B8' }, { key: '1', label: `${L[io]} 2026`, color: '#F0147F' }], hd =>
    C.chart('#rx-tq3', { h: 290, m: { t: 34, r: 10, b: 30, l: 44 } }, (g, w, h, svg, anim) => {
      const x = d3.scaleBand().domain(BK).range([0, w]).padding(0.28), xi = d3.scaleBand().domain([0, 1]).range([0, x.bandwidth()]).padding(0.1);
      const y = d3.scaleLinear().domain([0, d3.max(R, r => Math.max(r.q, r.o)) * 1.15]).nice().range([h, 0]);
      y.ticks(5).forEach(t => {
        g.append('line').attr('x1', 0).attr('x2', w).attr('y1', y(t)).attr('y2', y(t)).style('stroke', 'var(--line)').attr('stroke-dasharray', '2 5');
        g.append('text').attr('x', -8).attr('y', y(t) + 4).attr('text-anchor', 'end').style('fill', 'var(--muted)').style('font', '600 12px var(--font)').text(C.fmt(t));
      });
      R.forEach(r => {
        const x0 = x(r.k), col = r.p == null || Math.abs(r.p) < 0.05 ? MUTE : r.p < 0 ? GOOD : BAD;
        g.append('text').attr('x', x0 + x.bandwidth() / 2).attr('y', h + 21).attr('text-anchor', 'middle').style('fill', 'var(--ink)').style('font', '700 13px var(--font)').text(r.k);
        [[r.q, 0.4], [r.o, 1]].forEach(([v, op], j) => {
          if (hd.has(String(j))) return;
          g.append('rect').attr('x', x0 + xi(j)).attr('width', xi.bandwidth()).attr('rx', 5).attr('fill', j ? r.c : '#94A3B8').attr('opacity', j ? 1 : 0.75)
            .attr('y', anim ? h : y(v)).attr('height', anim ? 0 : h - y(v))
            .call(b => { if (anim) b.transition().delay(120 + j * 120).duration(600).ease(d3.easeCubicOut).attr('y', y(v)).attr('height', h - y(v)); })
            .on('mousemove', ev => C.tip.show(`<b>${r.k}</b>` + C.row('#94A3B8', `${PM} 2026: <b>${C.fmt(Math.round(r.q))}</b>`) + C.row(r.c, `${LB}: <b>${C.fmt(Math.round(r.o))}</b>`)
              + (r.p == null ? '' : C.row(col, `Change: <b>${r.p > 0 ? '+' : ''}${r.p.toFixed(1)}%</b>`)), ev))
            .on('mouseleave', C.tip.hide);
          const inn = h - y(v) >= 24;   /* value inside the bar when it fits */
          g.append('text').attr('x', x0 + xi(j) + xi.bandwidth() / 2).attr('y', inn ? y(v) + 17 : y(v) - 6).attr('text-anchor', 'middle').attr('pointer-events', 'none')
            .style('fill', inn ? '#fff' : 'var(--ink)').attr('opacity', inn || j ? 1 : 0.7)
            .style('font', `800 12px var(--font)`).text(C.fmt(Math.round(v)));
        });
        if (r.p != null && !hd.size) {   /* change badge only while both months are shown */
          const t = `${Math.abs(r.p) < 0.05 ? '◆' : r.p < 0 ? '▼' : '▲'} ${Math.abs(r.p).toFixed(1)}%`, cx = x0 + x.bandwidth() / 2, top = y(Math.max(r.q, r.o)) - 30;
          g.append('rect').attr('x', cx - 34).attr('y', top - 13).attr('width', 68).attr('height', 20).attr('rx', 10).attr('fill', col).attr('opacity', 0.15);
          g.append('text').attr('x', cx).attr('y', top + 1.5).attr('text-anchor', 'middle').style('fill', col).style('font', '800 12px var(--font)').text(t);
        }
      });
    }));
    if (C.year) { C.year('#rx-pie', '2026'); C.year('#rx-tq3', '2026'); }
  }

  /* ============ Fiber Cuts · network type deep dive (last card of the page) ============
     One panel per network type (FTTS / Metro / LH) for the latest OFC month: cuts and change vs the month before,
     share of all cuts vs share of outage minutes, restoration-time bands, cuts per sub-region.
     Every % is a whole number. Legend: hide / show a type panel or a restoration band. */
  function fiberNet(C) {
    const OF = (window.DATA && DATA.complaints && DATA.complaints.ofc) || C.D.ofc;   /* OFC cuts do not change with the CPM / CRR / CRS / TAT switch */
    const NL = OF && OF.net_last, NB = OF && OF.net_by;
    if (!NL || !NL.total || !NL.types || NL.types[0].bands == null) return;
    const MNS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const BN = NL.bands;
    const NC = { FTTS: C.T.cuts, Metro: '#3B5BDB', LH: '#8B5CF6' }, BC = ['#12A15F', '#F5B700', '#FF7A1A', '#E0245E'];
    const TC = (C.T.teams || []);
    /* month buttons: Jan–Nov (all months together), then every month; the latest month (Nov) is selected first */
    const KEYS = NB && NB.blocks ? ['all'].concat(Object.keys(NB.blocks).filter(k => k !== 'all').sort((a, b) => a - b)) : [];
    let sel = NB && NB.blocks ? String(NB.last) : null;
    const blk = () => (sel && NB.blocks[sel]) || { key: MNS[NL.m - 1], prev_label: MNS[NL.m - 2] || '', total: NL.total, prev_total: NL.prev_total, types: NL.types };
    const btns = KEYS.length ? `<div class="rx-ntm" role="group" aria-label="Pick a period">${KEYS.map(k => `<button type="button" data-m="${k}" class="${k === 'all' ? 'all' : ''}${k === sel ? ' on' : ''}" aria-pressed="${k === sel}">${k === 'all' ? NB.blocks.all.key : MNS[+k - 1]}</button>`).join('')}</div>` : '';
    const s = section(card('c12', 'Fiber cuts by network type · the full picture', '&nbsp;', btns + '<div id="rx-nt" class="rx-nt"></div>'));
    if (!s) return;
    /* sits right after "Fiber cuts in each sub-region", ahead of the other extra plots */
    const mn = document.getElementById('minis'), ms = mn && mn.closest('section');
    if (ms && ms.parentNode === s.parentNode) ms.after(s);
    const h2 = s.querySelector('h2'), capEl = s.querySelector('.head .cap');
    let lastHd = new Set();
    const pc = (a, b) => (b ? Math.round(100 * a / b) : 0);   /* whole-number % */
    const chipR = (lab, a, b) => { const p = pct(a, b); if (p == null) return chip(lab, null); const r = Math.round(p);
      return `<span class="rx-chip ${r === 0 ? '' : r < 0 ? 'g' : 'b'}"><i>${lab}</i>${r === 0 ? '◆' : r < 0 ? '▼' : '▲'} ${Math.abs(r)}%</span>`; };
    const draw = hd => {
      lastHd = hd;
      const B = blk(), TY = B.types, OUT = TY.reduce((t, x) => t + x.out_min, 0), ALL = sel === 'all';
      const M = B.key, P = B.prev_label, NL = { total: B.total }, PER = `${B.key} 2026`;
      const CH = ALL ? 'vs 2025' : P.replace(/ \d{4}$/, '') + '→' + M;   /* change chip label */
      const share = vals => { const t = vals.reduce((a, b) => a + b, 0); if (!t) return vals.map(() => 0);
        const raw = vals.map(v => 100 * v / t), fl = raw.map(Math.floor); let left = 100 - fl.reduce((a, b) => a + b, 0);
        raw.map((r, i) => [r - fl[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { fl[i]++; left--; } });
        return fl; };   /* whole-number % that add up to exactly 100 (largest remainder) */
      const SC = share(TY.map(x => x.cuts)), SO = share(TY.map(x => x.out_min)), IX = Object.fromEntries(TY.map((x, i) => [x.net, i]));
      h2.textContent = `Fiber cuts by network type · the full picture · ${PER}`;
      capEl.textContent = `${C.fmt(B.total)} OFC cuts in ${PER} · how many, how long they stayed open, how much outage they caused and where`;
      const host = document.getElementById('rx-nt');
      host.innerHTML = TY.filter(x => !hd.has('t' + x.net)).map(x => {
        const c = NC[x.net] || '#64748B';
        const bands = x.bands.map((n, i) => ({ n, i })).filter(b => !hd.has('b' + b.i));
        const bsum = bands.reduce((t, b) => t + b.n, 0) || 1;
        const smax = Math.max(1, ...Object.values(x.subs)), sc = SC[IX[x.net]], so = SO[IX[x.net]], nt = x.cuts - x.timed;
        return `<div class="rx-ntc" style="--c:${c}">
          <div class="rx-nth"><b>${x.net}</b>${chipR(CH, x.prev, x.cuts)}</div>
          <div class="rx-ntn"><strong>${C.fmt(x.cuts)}</strong><span>OFC cuts in ${M} · ${P}: ${C.fmt(x.prev)}</span></div>
          <div class="rx-ntl">Share of ${M}</div>
          <div class="rx-ntbar" data-t="${esc(`<b>${x.net} · ${M} 2026</b><br>${C.fmt(x.cuts)} of ${C.fmt(NL.total)} OFC cuts (${sc}%)`)}"><span>of all cuts</span><div class="tr"><i style="width:${sc}%"></i></div><b>${sc}%</b></div>
          <div class="rx-ntbar" data-t="${esc(`<b>${x.net} · ${M} 2026</b><br>${C.fmt(x.out_min)} of ${C.fmt(OUT)} outage minutes (${so}%)<br>(${C.fmt(x.timed)} cuts with a restoration time)`)}"><span>of outage time</span><div class="tr"><i class="o" style="width:${so}%"></i></div><b>${so}%</b></div>
          <div class="rx-ntl">Time to restore<em data-t="${esc(`<b>MTTR · ${x.net} · ${M} 2026</b><br>Mean time to restore: the average time from fiber break to restoration<br>${x.avg_h == null ? 'No cut has a restoration time' : `${x.avg_h.toFixed(1)} h over ${C.fmt(x.timed)} cuts with a restoration time`}${nt ? `<br>${C.fmt(nt)} cut${nt > 1 ? 's have' : ' has'} no restoration time and ${nt > 1 ? 'are' : 'is'} left out` : ''}`)}">MTTR ${x.avg_h == null ? '–' : x.avg_h.toFixed(1) + ' h'}</em></div>
          <div class="rx-ntst">${bands.map(b => `<span style="flex-grow:${b.n};background:${BC[b.i]}" data-t="${esc(`<b>${x.net} · restored in ${BN[b.i]}</b><br>${C.fmt(b.n)} cuts (${pc(b.n, x.timed)}% of ${C.fmt(x.timed)} timed cuts)`)}">${b.n && b.n / bsum >= 0.07 ? C.fmt(b.n) : ''}</span>`).join('')}</div>
          <div class="rx-ntl">By sub-region</div>
          <div class="rx-ntsub">${[1, 2, 3, 4, 5, 6].map(t => { const v = x.subs[t] || 0;
            return `<div data-t="${esc(`<b>C${t} · ${x.net} · ${M} 2026</b><br>${C.fmt(v)} OFC cuts (${pc(v, x.cuts)}% of ${x.net})`)}"><em>${C.fmt(v)}</em><i style="height:${(v / smax * 46).toFixed(1)}px;background:${v ? c : 'var(--line)'}"></i><span style="color:${TC[t - 1] || 'var(--muted)'}">C${t}</span></div>`; }).join('')}</div>
          <div class="rx-ntf">${x.bands[3] ? `<b>${C.fmt(x.bands[3])}</b> cut${x.bands[3] > 1 ? 's' : ''} open more than 24 h` : 'No cut open more than 24 h'}</div>
        </div>`;
      }).join('') || '<p class="cap">All network types are hidden: click one in the legend to show it.</p>';
      host.querySelectorAll('[data-t]').forEach(el => {
        el.addEventListener('mousemove', ev => C.tip.show(el.dataset.t, ev));
        el.addEventListener('mouseleave', () => C.tip.hide());
      });
    };
    const bar = s.querySelector('.rx-ntm');
    if (bar) bar.onclick = e => { const b = e.target.closest('button'); if (!b || b.dataset.m === sel) return;
      sel = b.dataset.m; bar.querySelectorAll('button').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
      draw(lastHd); };
    C.withLegend('#rx-nt', NL.types.map(x => ({ key: 't' + x.net, label: x.net, color: NC[x.net] }))
      .concat(BN.map((b, i) => ({ key: 'b' + i, label: 'Restored ' + b, color: BC[i] }))), draw);
  }

  /* Complaints & Fiber page in three parts (no headings), in a fixed order: complaints first, then fiber cuts, then the two together.
     Each card is found by the chart it holds; a card not listed here goes to the end of the last part, so nothing is lost. */
  function complaintsOrder() {
    const view = document.getElementById('view'); if (!view) return;
    const at = sel => { const e = view.querySelector(sel); return e && e.closest('.card'); };
    const PARTS = [
      [['#mix', 'c8'], ['#cxsub', 'c4'], ['#minis', 'c12'], ['#rx-pie', 'c5'], ['#rx-tq3', 'c7']],          /* complaints */
      [['#rx-nt', 'c12'], ['#yoy', 'c12'], ['#scatter', 'c12']],                                            /* fiber cuts */
      [['.rx-wall', 'c12'], ['#combo', 'c12'], ['#rx-mov', 'c12'], ['#rx-big', 'c12']],                     /* both */
    ];
    let resized = false;
    const used = new Set(), groups = PARTS.map(list => list.map(([q, w]) => { const c = at(q); if (c && !used.has(c)) { used.add(c); if (!c.classList.contains(w)) { resized = true; c.classList.remove('c4', 'c5', 'c6', 'c7', 'c8', 'c12'); c.classList.add(w); } return c; } return null; }).filter(Boolean));
    const sections = [...view.querySelectorAll(':scope > section.grid')].filter(sec => sec.querySelector('.card'));
    if (!sections.length || !used.size) return;
    sections.forEach(sec => sec.querySelectorAll(':scope > .card').forEach(c => { if (!used.has(c)) groups[groups.length - 1].push(c); }));
    const anchor = document.createElement('div'); sections[0].before(anchor);
    groups.forEach(cards => {
      if (!cards.length) return;
      const g = document.createElement('section'); g.className = 'grid';
      cards.forEach(c => g.appendChild(c));
      anchor.before(g);
    });
    anchor.remove();
    sections.forEach(sec => { if (!sec.children.length) sec.remove(); });
    if (resized && window.__rzh) window.__rzh();   /* only when a card changed width (the page markup already has the final widths) */
  }

  const wrap = (k, fn) => { const orig = pages[k]; if (typeof orig !== 'function') return;
    pages[k] = function (C) { orig(C); try { fn(C); } catch (e) { console.error('extra plots', e); } }; };
  wrap('complaints', complaintsExtra);
  wrap('complaints', typeMix);
  wrap('complaints', fiberNet);   /* Fiber cuts by network type · the full picture */
  wrap('complaints', complaintsOrder);   /* last: complaints → fiber cuts → both */
  wrap('fops', fopsExtra);
})();
