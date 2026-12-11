/* Shared chart primitives (D3 v7). Pages call C.combo(), C.bars(), ... */
function initCharts(P) {
  'use strict';

  const T = P.theme;
  const D = P.data;
  const fmt = d3.format(',');
  const f1 = d3.format('.1f');
  const f2 = d3.format('.2f');
  const tipEl = d3.select('#tip');
  const redraws = [];
  let animate = true;
  setTimeout(() => { animate = false; }, 1600);

  /* ------------------------------------------------------------ tooltip */
  const tip = {
    show(html, ev) {
      tipEl.html(html).style('opacity', 1);
      const node = tipEl.node();
      const pad = 14;
      let x = ev.clientX + pad;
      let y = ev.clientY + pad;
      if (x + node.offsetWidth > window.innerWidth - 8) x = ev.clientX - node.offsetWidth - pad;
      if (y + node.offsetHeight > window.innerHeight - 8) y = ev.clientY - node.offsetHeight - pad;
      tipEl.style('left', x + 'px').style('top', y + 'px');
    },
    hide() { tipEl.style('opacity', 0); },
  };
  const row = (color, text) => `<div class="row"><i style="background:${color}"></i>${text}</div>`;

  /* ------------------------------------------------------------ chart shell */
  function chart(sel, opt, draw) {
    const el = typeof sel === 'string' ? document.querySelector(sel) : sel;
    if (!el) return;
    const run = () => {
      const w = Math.max(opt.minW || 180, el.clientWidth);
      const h = opt.h || 260;
      const m = Object.assign({ t: 12, r: 12, b: 28, l: 36 }, opt.m || {});
      d3.select(el).selectAll('svg').remove();
      const svg = d3.select(el).append('svg').attr('width', w).attr('height', h).attr('viewBox', `0 0 ${w} ${h}`);
      const g = svg.append('g').attr('transform', `translate(${m.l},${m.t})`);
      draw(g, w - m.l - m.r, h - m.t - m.b, svg, animate);
    };
    if (el.__reg) { const k = redraws.indexOf(el.__reg); if (k > -1) redraws.splice(k, 1); }
    el.__reg = run;
    run();
    redraws.push(run);
    return run;
  }
  let rz;
  if (window.__rzh) window.removeEventListener('resize', window.__rzh);
  window.__rzh = () => { clearTimeout(rz); rz = setTimeout(() => redraws.forEach(f => f()), 160); };
  window.addEventListener('resize', window.__rzh);

  function yAxis(g, y, w, o = {}) {
    const ax = g.append('g').attr('class', 'axis gridline')
      .call(d3.axisLeft(y).ticks(o.ticks || 5).tickSize(-w).tickFormat(o.fmt || (d => d)).tickPadding(8));
    ax.select('.domain').remove();
    if (o.color) ax.selectAll('text').style('fill', o.color);
    return ax;
  }
  function yAxisRight(g, y, w, o = {}) {
    const ax = g.append('g').attr('class', 'axis').attr('transform', `translate(${w},0)`)
      .call(d3.axisRight(y).ticks(o.ticks || 5).tickSize(0).tickFormat(o.fmt || (d => d)).tickPadding(10));
    ax.select('.domain').remove();
    if (o.color) ax.selectAll('text').style('fill', o.color);
    return ax;
  }
  function xAxisBand(g, x, h, labels, o = {}) {
    const ax = g.append('g').attr('class', 'axis').attr('transform', `translate(0,${h})`)
      .call(d3.axisBottom(x).tickFormat(i => labels[i]).tickSize(0).tickPadding(10));
    ax.select('.domain').remove();
    if (o.every) ax.selectAll('text').style('display', (d, i) => (i % o.every ? 'none' : null));
    return ax;
  }

  function strands() {}

  /* sparkline with month-by-month hover. values: numbers[]; o: {labels, fmt, name, prev, prevName, unit} */
  let _spId = 0;
  function renderSparkline(container, values, strokeColor, o = {}) {
    if (!container || !Array.isArray(values) || values.length < 2) return;
    const vals = values.map(v => (v == null || isNaN(v) ? null : +v));
    const w = Math.max(120, container.clientWidth || 220);
    const h = Math.max(30, container.clientHeight || 46);
    const labels = o.labels || vals.map((_, i) => 'Point ' + (i + 1));
    const ff = o.fmt || (v => d3.format(',.2f')(v));
    const prev = Array.isArray(o.prev) ? o.prev : null;
    const id = 'sp' + (++_spId);
    container.innerHTML = '';
    const svg = d3.select(container).append('svg').attr('viewBox', `0 0 ${w} ${h}`).style('overflow', 'visible');
    const defs = svg.append('defs');
    const grad = defs.append('linearGradient').attr('id', id + 'g').attr('x1', 0).attr('x2', 0).attr('y1', 0).attr('y2', 1);
    grad.append('stop').attr('offset', '0%').attr('stop-color', strokeColor).attr('stop-opacity', 0.38);
    grad.append('stop').attr('offset', '100%').attr('stop-color', strokeColor).attr('stop-opacity', 0.02);
    const glow = defs.append('filter').attr('id', id + 'f').attr('x', '-20%').attr('y', '-40%').attr('width', '140%').attr('height', '180%');
    glow.append('feDropShadow').attr('dx', 0).attr('dy', 1.5).attr('stdDeviation', 2).attr('flood-color', strokeColor).attr('flood-opacity', 0.45);
    /* scale covers 2026 and the 2025 line, so last year never falls outside the card */
    const ok = vals.concat(prev ? prev.map(v => (v == null || isNaN(v) ? null : +v)) : []).filter(v => v != null);
    const lo = d3.min(ok), hi = d3.max(ok);
    const pad = (hi - lo) * 0.2 || 1;
    const x = d3.scaleLinear().domain([0, vals.length - 1]).range([4, w - 4]);
    const y = d3.scaleLinear().domain([lo - pad, hi + pad]).range([h - 4, 5]);
    const area = d3.area().defined(d => d != null).x((d, i) => x(i)).y0(h).y1(d => y(d)).curve(d3.curveCatmullRom.alpha(0.5));
    const line = d3.line().defined(d => d != null).x((d, i) => x(i)).y(d => y(d)).curve(d3.curveCatmullRom.alpha(0.5));
    svg.append('path').attr('class', 'sp-area').attr('d', area(vals)).attr('fill', `url(#${id}g)`);
    /* last year: dark dashed line, the same as the Grid KPI cards */
    if (prev) svg.append('path').attr('d', line(prev)).attr('fill', 'none').style('stroke', 'var(--gc25, #334155)').attr('stroke-dasharray', '4 3').attr('stroke-width', 2);
    svg.append('path').attr('class', 'sp-line').attr('d', line(vals)).attr('pathLength', 1).attr('fill', 'none').attr('stroke', strokeColor)
      .attr('stroke-width', 2.4).attr('stroke-linecap', 'round').attr('filter', `url(#${id}f)`);
    const endI = vals.map((v, i) => (v != null ? i : -1)).filter(i => i >= 0).pop();
    svg.append('circle').attr('class', 'sp-end').attr('cx', x(endI)).attr('cy', y(vals[endI])).attr('r', 3.2).attr('fill', strokeColor).attr('stroke', '#fff').attr('stroke-width', 1.4);
    // hover layer
    const guide = svg.append('line').attr('class', 'sp-guide').attr('y1', 0).attr('y2', h).attr('stroke', strokeColor).attr('stroke-opacity', 0.45).attr('stroke-dasharray', '3 3').style('opacity', 0);
    const dot = svg.append('circle').attr('r', 5).attr('fill', '#fff').attr('stroke', strokeColor).attr('stroke-width', 2.4).style('opacity', 0).style('filter', `drop-shadow(0 0 4px ${strokeColor})`);
    const kHost = container.closest('.kpi-ref');
    svg.append('rect').attr('width', w).attr('height', h + 8).attr('fill', 'transparent').style('cursor', 'crosshair')
      .on('pointermove', ev => {
        const r = container.getBoundingClientRect();
        const px = (ev.clientX - r.left) * (w / r.width);
        let i = Math.round(x.invert(px)); i = Math.max(0, Math.min(vals.length - 1, i));
        if (vals[i] == null) return;
        guide.attr('x1', x(i)).attr('x2', x(i)).style('opacity', 1);
        dot.attr('cx', x(i)).attr('cy', y(vals[i])).style('opacity', 1);
        const d = i > 0 && vals[i - 1] != null ? vals[i] - vals[i - 1] : null;
        const dTxt = d == null ? '' : `<div class="row"><i style="background:${d >= 0 ? '#16A34A' : '#DC2626'}"></i>vs ${labels[i - 1]}: <b>${d >= 0 ? '+' : '−'}${ff(Math.abs(d))}</b></div>`;
        const pTxt = prev && prev[i] != null ? `<div class="row"><i style="background:var(--gc25, #334155)"></i>${o.prevName || 'Last year'}: <b>${ff(prev[i])}</b></div>` : '';
        tip.show(`<b>${labels[i]}</b><div class="row"><i style="background:${strokeColor}"></i>${o.name || 'Value'}: <b>${ff(vals[i])}${o.unit || ''}</b></div>${pTxt}${dTxt}`, ev);
      })
      .on('pointerleave', () => { guide.style('opacity', 0); dot.style('opacity', 0); tip.hide(); });
  }

  /* hoverable mini column chart for KPI cards that have no monthly series. items: [{l, v}] */
  function renderMiniBars(container, items, color, o = {}) {
    if (!container || !Array.isArray(items) || !items.length) return;
    const w = Math.max(120, container.clientWidth || 220), h = Math.max(30, container.clientHeight || 46);
    const ff = o.fmt || (v => d3.format(',.0f')(v));
    const vs = items.map(d => +d.v || 0), hi = d3.max(vs) || 1, lo = d3.min(vs);
    const base = o.base === 'auto' ? lo - (hi - lo) * 0.7 - 1e-9 : Math.min(0, lo);
    const x = d3.scaleBand().domain(d3.range(items.length)).range([2, w - 2]).padding(0.28);
    const y = d3.scaleLinear().domain([base, hi]).range([h - 2, 6]);
    container.innerHTML = '';
    const svg = d3.select(container).append('svg').attr('viewBox', `0 0 ${w} ${h}`).style('overflow', 'visible');
    const id = 'mb' + (++_spId);
    const gr = svg.append('defs').append('linearGradient').attr('id', id).attr('x1', 0).attr('x2', 0).attr('y1', 0).attr('y2', 1);
    gr.append('stop').attr('offset', '0%').attr('stop-color', color).attr('stop-opacity', 0.95);
    gr.append('stop').attr('offset', '100%').attr('stop-color', color).attr('stop-opacity', 0.45);
    const bars = svg.selectAll('rect.mb').data(items).join('rect').attr('class', 'mb sp-bar').attr('x', (d, i) => x(i)).attr('width', x.bandwidth())
      .attr('y', d => y(+d.v || 0)).attr('height', d => Math.max(2, h - 2 - y(+d.v || 0))).attr('rx', 3).attr('fill', `url(#${id})`)
      .style('animation-delay', (d, i) => 250 + i * 55 + 'ms');
    svg.selectAll('rect.hit').data(items).join('rect').attr('class', 'hit').attr('x', (d, i) => x(i) - 3).attr('width', x.bandwidth() + 6).attr('y', 0).attr('height', h)
      .attr('fill', 'transparent').style('cursor', 'crosshair')
      .on('pointermove', (ev, d) => {
        const i = items.indexOf(d);
        bars.attr('opacity', (e, j) => (j === i ? 1 : 0.4));
        tip.show(`<b>${esc2(d.l)}</b><div class="row"><i style="background:${color}"></i>${o.name || 'Value'}: <b>${ff(d.v)}${o.unit || ''}</b></div>${d.extra ? `<div class="row">${d.extra}</div>` : ''}`, ev);
      })
      .on('pointerleave', () => { bars.attr('opacity', 1); tip.hide(); });
  }
  const esc2 = s => String(s == null ? '' : s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

  /* ------------------------------------------------------------ hero KPIs + story chips */
  /* card icon from the card label (white line icon on a tile in the card colour); no match = no icon */
  const KICO = {
    grids: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><path d="M14 14h3v3h-3zM18 18h2.5v2.5H18z"/>',
    avl: '<circle cx="12" cy="10" r="1.8"/><path d="M8.2 6.3a5.3 5.3 0 0 0 0 7.4M15.8 6.3a5.3 5.3 0 0 1 0 7.4M5.3 3.6a9.3 9.3 0 0 0 0 12.8M18.7 3.6a9.3 9.3 0 0 1 0 12.8M12 12v9"/>',
    ls: '<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z"/>',
    fuel: '<path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M6.5 7h5v4h-5z"/><path d="M14 10h2a1.5 1.5 0 0 1 1.5 1.5V16a1.5 1.5 0 0 0 3 0V8.5L18 6"/>',
    units: '<path d="M12 2 8 22M12 2l4 20M6 8h12M7.2 13.5h9.6M9.4 18h5.2M8 22h8"/>',
    rev: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 12h.01M18 12h.01"/>',
    data: '<ellipse cx="12" cy="5.5" rx="7.5" ry="2.8"/><path d="M4.5 5.5v13c0 1.6 3.4 2.8 7.5 2.8s7.5-1.2 7.5-2.8v-13M4.5 12c0 1.6 3.4 2.8 7.5 2.8s7.5-1.2 7.5-2.8"/>',
    voice: '<path d="M21.5 16.6v2.9a1.9 1.9 0 0 1-2.1 1.9 18.8 18.8 0 0 1-8.2-2.9 18.5 18.5 0 0 1-5.7-5.7A18.8 18.8 0 0 1 2.6 4.6 1.9 1.9 0 0 1 4.5 2.5h2.9a1.9 1.9 0 0 1 1.9 1.6c.1.9.4 1.8.7 2.6a1.9 1.9 0 0 1-.4 2L8.4 9.9a15.2 15.2 0 0 0 5.7 5.7l1.2-1.2a1.9 1.9 0 0 1 2-.4c.8.3 1.7.6 2.6.7a1.9 1.9 0 0 1 1.6 1.9z"/>',
    cp: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M12 7v4M12 14h.01"/>',
    cuts: '<circle cx="12" cy="12" r="2.4"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4M5.3 5.3l2.8 2.8M15.9 15.9l2.8 2.8M5.3 18.7l2.8-2.8M15.9 8.1l2.8-2.8"/>'
  };
  const icoKey = l => {
    const t = String(l || '').replace(/<[^>]+>/g, '').toLowerCase();
    return /^grids/.test(t) ? 'grids' : /availab/.test(t) ? 'avl' : /load shed/.test(t) ? 'ls' : /fuel/.test(t) ? 'fuel' : /units/.test(t) ? 'units'
      : /revenue/.test(t) ? 'rev' : /data gb|^data /.test(t) ? 'data' : /voice/.test(t) ? 'voice' : /complaint/.test(t) ? 'cp' : /fiber cut|ofc cut|fiber cuts|^cuts/.test(t) ? 'cuts' : null;
  };
  const kIcon = (k, color, top) => { const key = icoKey(k.l); return key ? `<span class="k-ico${top ? ' top' : ''}" style="--ic:${color}" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${KICO[key]}</svg></span>` : ''; };

  function kpis(list) {
    const host = document.getElementById('hero-kpis');
    if (!host) return;
    const tones = ['t-blue', 't-green', 't-teal', 't-mint', 't-coral', 't-rose', 't-gold', 't-coral'];
    const fallbackColors = ['#2563EB', '#16A34A', '#1D4ED8', '#059669', '#EA580C', '#E11D48', '#CA8A04', '#EA580C'];
    host.classList.add('kpi-ref-grid');
    const n = list.length;
    host.style.setProperty('--cols', n <= 6 ? Math.max(n, 1) : (n % 4 === 0 ? 4 : Math.ceil(n / 2)));
    host.innerHTML = list.map((k, i) => {
      const tone = k.tone || tones[i % tones.length];
      const spColor = k.sparkColor || fallbackColors[i % fallbackColors.length];
      const pct = k.progress != null ? Math.max(0, Math.min(100, k.progress)) : (k.meter != null ? Math.max(0, Math.min(100, ((k.meter + 1) / 2) * 100)) : null);
      const markerPct = k.marker != null ? Math.max(0, Math.min(100, k.marker)) : null;
      return `
      <div class="kpi-ref ${tone}" style="--i:${i}">
        ${k.delta && Array.isArray(k.sparkPrev) && k.sparkPrev.some(v => v != null) && Array.isArray(k.spark) && k.spark.length > 1
          ? k.delta.replace(/<\/div>\s*$/, `<div class="gc-lg"><span><i style="background:${spColor}"></i>2026</span><span><i class="d"></i>2025</span></div></div>`)
          : (k.delta || '')}
        <div class="k-head">${String(k.l).replace(/([A-Za-z]{3}-\d{2})/g, '<span style="white-space:nowrap">$1</span>')}</div>
        <div class="k-val">${k.v}${k.unit ? `<small>${k.unit}</small>` : ''}</div>
        ${k.sub ? `<div class="k-sub">${k.sub}</div>` : ''}
        ${pct != null && !((Array.isArray(k.spark) && k.spark.length > 1) || (Array.isArray(k.bars) && k.bars.length)) ? `<div class="k-meter"><i style="width:${pct}%"></i>${markerPct != null ? `<b style="left:${markerPct}%"></b>` : ''}</div>` : ''}
        ${Array.isArray(k.spark) && k.spark.length > 1 ? `<div class="k-foot">${kIcon(k, spColor)}<div class="k-spark" data-spark-idx="${i}"></div></div>` : (Array.isArray(k.bars) && k.bars.length ? `<div class="k-foot">${kIcon(k, spColor)}<div class="k-spark" data-bars-idx="${i}"></div></div>` : (k.delta ? '' : kIcon(k, spColor, true)))}
      </div>`;
    }).join('');

    list.forEach((k, i) => {
      if (!(Array.isArray(k.spark) && k.spark.length > 1) && Array.isArray(k.bars) && k.bars.length) renderMiniBars(host.querySelector(`[data-bars-idx="${i}"]`), k.bars, k.sparkColor || fallbackColors[i % fallbackColors.length], { fmt: k.barsFmt, name: k.barsName || String(k.l).replace(/<[^>]+>/g, ''), unit: k.barsUnit, base: k.barsBase });
      if (k.tipHtml && !(Array.isArray(k.bars) && k.bars.length)) { const el = host.children[i]; if (el) { el.classList.add('has-tip'); el.addEventListener('pointermove', ev => tip.show(k.tipHtml, ev)); el.addEventListener('pointerleave', tip.hide); } }
      if (Array.isArray(k.spark) && k.spark.length > 1) {
        const spColor = k.sparkColor || fallbackColors[i % fallbackColors.length];
        renderSparkline(host.querySelector(`[data-spark-idx="${i}"]`), k.spark, spColor, { labels: k.sparkLabels, fmt: k.sparkFmt, name: k.sparkName || String(k.l).replace(/<[^>]+>/g, ''), prev: k.sparkPrev, prevName: k.sparkPrevName, unit: k.sparkUnit });
      }
    });
  }

  /* The small summary chips under the KPI cards were removed; kept as a harmless no-op so page code still works. */
  function story() {}

  /* ------------------------------------------------------------ bars + line combo */
  function combo(el, o) {
    chart(el, { h: o.h || 340, m: { t: 22, r: 46, b: 32, l: 46 } }, (g, w, h, svg, anim) => {
      const n = o.labels.length;
      const x = d3.scaleBand().domain(d3.range(n)).range([0, w]).padding(0.34);
      const y1 = d3.scaleLinear().domain([0, d3.max(o.bars) * 1.12]).nice().range([h, 0]);
      const y2 = d3.scaleLinear().domain([0, d3.max([...(o.hideLine ? [] : o.line), ...(o.line2 && !o.hideLine2 ? o.line2 : []), ...(o.target && !o.hideTarget ? [o.target.y] : []), 1]) * 1.12]).nice().range([h, 0]);
      yAxis(g, y1, w, { fmt, color: o.barColor }).selectAll('text').style('display', o.hideBars ? 'none' : null);
      if (!o.hideLine) yAxisRight(g, y2, w, { fmt, color: o.lineColor });
      xAxisBand(g, x, h, o.labels);

      const bars = g.append('g');
      const pk = d3.maxIndex(o.bars);
      bars.selectAll('rect').data(o.hideBars ? [] : o.bars).join('rect')
        .attr('x', (d, i) => x(i)).attr('width', x.bandwidth()).attr('rx', 7)
        .attr('fill', o.barColor).attr('opacity', (d, i) => (i === pk ? 1 : 0.82))
        .attr('y', anim ? h : (d => (d == null ? h : y1(d)))).attr('height', anim ? 0 : (d => (d == null ? 0 : h - y1(d))))
        .call(s => { if (anim) s.transition().delay((d, i) => 250 + i * 55).duration(700).ease(d3.easeCubicOut)
          .attr('y', d => (d == null ? h : y1(d))).attr('height', d => (d == null ? 0 : h - y1(d))); });

      const line = d3.line().x((d, i) => x(i) + x.bandwidth() / 2).y(d => y2(d)).curve(d3.curveMonotoneX);
      const lp = g.append('path').attr('d', o.hideLine ? null : line(o.line)).attr('fill', 'none')
        .attr('stroke', o.lineColor).attr('stroke-width', 3.2).attr('stroke-linecap', 'round');
      if (anim) {
        const L = lp.node().getTotalLength();
        lp.attr('stroke-dasharray', L).attr('stroke-dashoffset', L)
          .transition().delay(600).duration(1100).ease(d3.easeCubicInOut).attr('stroke-dashoffset', 0);
      }
      g.selectAll('circle.pt').data(o.hideLine ? [] : o.line).join('circle').attr('class', 'pt')
        .attr('cx', (d, i) => x(i) + x.bandwidth() / 2).attr('cy', d => y2(d)).attr('r', 4.6)
        .attr('fill', '#fff').attr('stroke', o.lineColor).attr('stroke-width', 2.6);
      if (o.line2 && !o.hideLine2) g.append('path').attr('d', line(o.line2)).attr('fill', 'none').attr('stroke', o.line2Color)
        .attr('stroke-width', 2.6).attr('stroke-dasharray', '6 5').attr('stroke-linecap', 'round');
      if (o.target && !o.hideTarget) {
        g.append('line').attr('x1', 0).attr('x2', w).attr('y1', y2(o.target.y)).attr('y2', y2(o.target.y)).attr('stroke', o.target.color)
          .attr('stroke-width', 2).attr('stroke-dasharray', '2 6').attr('stroke-linecap', 'round');
        g.append('text').attr('class', 'lbl').style('fill', o.target.color).attr('x', 6).attr('y', y2(o.target.y) - 7).text(o.target.label);
      }

      const halo = s => s.style('paint-order', 'stroke').style('stroke', 'var(--card)').style('stroke-width', 3);
      g.selectAll('text.bv').data(o.hideBars || !vals() ? [] : o.bars).join('text').attr('class', 'lbl bv').attr('text-anchor', 'middle').style('fill', '#fff')
        .attr('x', (d, i) => x(i) + x.bandwidth() / 2).attr('y', d => (d == null ? h : y1(d) + 17)).text(d => (d == null ? '' : fmt(d)));
      g.selectAll('text.nd').data(o.hideBars ? [] : o.bars.map((v, i) => ({ v, i })).filter(d => d.v == null)).join('text').attr('class', 'lbl nd').attr('text-anchor', 'middle').style('fill', 'var(--muted)')
        .attr('x', d => x(d.i) + x.bandwidth() / 2).attr('y', h - 8).text('no data');
      g.selectAll('text.lv').data(o.hideLine || !vals() ? [] : o.line).join('text').attr('class', 'lbl lv').attr('text-anchor', 'middle').style('fill', o.lineColor).call(halo)
        .attr('x', (d, i) => x(i) + x.bandwidth() / 2).attr('y', d => y2(d) - 12).text(d => fmt(d));

      const guide = g.append('rect').attr('y', 0).attr('height', h).attr('rx', 8)
        .style('fill', 'var(--ink)').attr('opacity', 0).attr('width', x.step());
      g.append('g').selectAll('rect').data(d3.range(n)).join('rect')
        .attr('x', i => x(i) - x.step() * 0.17).attr('width', x.step()).attr('y', 0).attr('height', h).attr('fill', 'transparent')
        .on('mousemove', (ev, i) => {
          guide.attr('x', x(i) - x.step() * 0.17).attr('opacity', 0.05);
          tip.show(`<b>${o.labels[i]}</b>` + row(o.barColor, `${o.barName}: <b>${o.bars[i] == null ? 'no data' : fmt(o.bars[i])}</b>`).slice(o.hideBars ? 1e9 : 0) +
            (o.hideLine ? '' : row(o.lineColor, `${o.lineName}: <b>${fmt(o.line[i])}</b>`)) +
            (o.line2 && !o.hideLine2 ? row(o.line2Color, `${o.line2Name}: <b>${fmt(o.line2[i])}</b>`) : ''), ev);
        })
        .on('mouseleave', () => { guide.attr('opacity', 0); tip.hide(); });
    });
  }

  /* ------------------------------------------------------------ plain vertical bars */
  function bars(el, o) {
    chart(el, { h: o.h || 260, m: { t: 26, r: 8, b: 34, l: 36 } }, (g, w, h, svg, anim) => {
      if (!o.values.length) return;
      const x = d3.scaleBand().domain(d3.range(o.labels.length)).range([0, w]).padding(0.28);
      const y = d3.scaleLinear().domain([0, d3.max(o.values) * 1.15]).nice().range([h, 0]);
      yAxis(g, y, w, { fmt: o.yfmt || fmt, ticks: 4 });
      const mc = Math.max(8, Math.floor(x.step() / 6.5));
      xAxisBand(g, x, h, o.labels.map(l => (String(l).length > mc ? String(l).slice(0, mc - 1) + '…' : l)), { every: o.every });
      const col = i => (Array.isArray(o.colors) ? o.colors[i] : o.colors);
      g.selectAll('rect').data(o.values.map((v, i) => ({ v, i }))).join('rect')
        .attr('x', d => x(d.i)).attr('width', x.bandwidth()).attr('rx', 8).attr('fill', d => col(d.i))
        .attr('y', anim ? h : (d => y(d.v))).attr('height', anim ? 0 : (d => h - y(d.v)))
        .call(s => { if (anim) s.transition().delay((d, i) => 200 + i * 80).duration(650).ease(d3.easeCubicOut)
          .attr('y', d => y(d.v)).attr('height', d => h - y(d.v)); })
        .on('mousemove', (ev, d) => tip.show(o.tip ? o.tip(d.i) : `<b>${o.labels[d.i]}</b> · ${(o.vfmt || f1)(d.v)}`, ev))
        .on('mouseleave', tip.hide);
      g.selectAll('text.v').data(vals() ? o.values : []).join('text').attr('class', 'lbl v').style('font-size', o.small ? '9.5px' : null).attr('text-anchor', 'middle')
        .attr('x', (d, i) => x(i) + x.bandwidth() / 2).attr('y', d => y(d) - 8).text(d => (o.vfmt || f1)(d));
    });
  }

  /* ------------------------------------------------------------ multi-line */
  function lines(el, o) {
    chart(el, { h: o.h || 300, m: { t: 14, r: o.endLabels ? 44 : 14, b: 30, l: 44 } }, (g, w, h, svg, anim) => {
      if (!o.series.length) return;
      const n = o.labels.length;
      const x = d3.scalePoint().domain(d3.range(n)).range([0, w]).padding(0.4);
      const all = o.series.flatMap(s => s.values.filter(v => v != null));
      const lo = o.zero ? 0 : d3.min(all) - (d3.max(all) - d3.min(all)) * 0.12;
      const y = d3.scaleLinear().domain([lo, o.zero ? d3.max(all) * 1.08 : d3.max(all) + (d3.max(all) - d3.min(all)) * 0.12]).nice().range([h, 0]);
      yAxis(g, y, w, { fmt: o.yfmt || fmt, ticks: 5 });
      xAxisBand(g, x, h, o.labels);
      const line = d3.line().defined(d => d != null).x((d, i) => x(i)).y(d => y(d)).curve(d3.curveMonotoneX);
      const layer = g.append('g');
      o.series.forEach(s => {
        const cut = s.partialFrom != null ? s.partialFrom : null;
        const solid = cut == null ? s.values : s.values.map((v, i) => (i < cut ? v : null));
        const p = layer.append('path').attr('d', line(solid)).attr('fill', 'none')
          .attr('stroke', s.color).attr('stroke-width', s.w || 3).attr('stroke-linecap', 'round').attr('data-s', s.name);
        if (cut != null) {
          const bridge = s.values.map((v, i) => (i >= cut - 1 ? v : null));
          layer.append('path').attr('d', line(bridge)).attr('fill', 'none').attr('stroke', s.color)
            .attr('stroke-width', s.w || 3).attr('stroke-dasharray', '4 5').attr('stroke-linecap', 'round');
        }
        if (anim) {
          const L = p.node().getTotalLength();
          p.attr('stroke-dasharray', L).attr('stroke-dashoffset', L)
            .transition().delay(150).duration(1100).ease(d3.easeCubicInOut).attr('stroke-dashoffset', 0);
        }
        layer.selectAll(null).data(s.values).join('circle')
          .attr('cx', (d, i) => x(i)).attr('cy', d => (d == null ? 0 : y(d))).attr('r', d => (d == null ? 0 : (s.dot || 3.6)))
          .attr('fill', (d, i) => (cut != null && i >= cut ? '#fff' : s.color)).attr('stroke', s.color).attr('stroke-width', 2);
        if (o.endLabels) {
          const last = s.values.length - 1;
          g.append('text').attr('class', 'lbl').style('fill', s.color).attr('x', x(last) + 10).attr('y', y(s.values[last]) + 4).text(s.name);
        }
      });
      /* value labels for every series; labels at the same month are nudged apart so none overlap */
      if (vals()) {
        const fs = (n > 8 || o.series.length > 2) ? 10 : 11.5, vg = g.append('g');
        d3.range(n).forEach(i => {
          const pts = o.series.filter(s => s.values[i] != null).map(s => ({ s, v: s.values[i], y: y(s.values[i]) - 10 })).sort((a, b) => a.y - b.y);
          for (let k = 1; k < pts.length; k++) if (pts[k].y - pts[k - 1].y < fs + 1) pts[k].y = pts[k - 1].y + fs + 1;
          pts.forEach(p => vg.append('text').attr('class', 'lbl').style('fill', p.s.color).style('font-size', fs + 'px').style('paint-order', 'stroke').style('stroke', 'var(--card)')
            .style('stroke-width', 3).attr('pointer-events', 'none').attr('text-anchor', 'middle').attr('x', x(i)).attr('y', p.y).text((o.yfmt || fmt)(p.v)));
        });
      }
      const guide = g.append('line').attr('y1', 0).attr('y2', h).style('stroke', 'var(--ink)').attr('opacity', 0).attr('stroke-dasharray', '3 4');
      g.append('g').selectAll('rect').data(d3.range(n)).join('rect')
        .attr('x', i => x(i) - x.step() / 2).attr('width', x.step()).attr('height', h).attr('fill', 'transparent')
        .on('mousemove', (ev, i) => {
          guide.attr('x1', x(i)).attr('x2', x(i)).attr('opacity', 0.25);
          const items = o.series.map(s => ({ s, v: s.values[i] })).filter(a => a.v != null).sort((a, b) => b.v - a.v);
          tip.show(`<b>${o.labels[i]}</b>` + items.map(a => row(a.s.color, `${a.s.name}: <b>${(o.yfmt || fmt)(a.v)}</b>`)).join(''), ev);
        })
        .on('mouseleave', () => { guide.attr('opacity', 0); tip.hide(); });
    });
  }

  /* ------------------------------------------------------------ stacked vertical bars */
  function stack(el, o) {
    chart(el, { h: o.h || 300, m: { t: 14, r: 10, b: 30, l: 44 } }, (g, w, h, svg, anim) => {
      const n = o.labels.length;
      const x = d3.scaleBand().domain(d3.range(n)).range([0, w]).padding(0.3);
      const totals = o.labels.map((_, i) => d3.sum(o.keys, k => o.data[k][i]));
      const y = d3.scaleLinear().domain([0, d3.max(totals) * 1.08]).nice().range([h, 0]);
      yAxis(g, y, w, { fmt, ticks: 5 });
      xAxisBand(g, x, h, o.labels);
      o.keys.forEach((k, ki) => {
        g.selectAll(null).data(o.labels).join('rect').attr('class', 'seg')
          .attr('x', (d, i) => x(i)).attr('width', x.bandwidth())
          .attr('y', (d, i) => y(d3.sum(o.keys.slice(0, ki + 1), kk => o.data[kk][i])))
          .attr('height', (d, i) => y(d3.sum(o.keys.slice(0, ki), kk => o.data[kk][i])) - y(d3.sum(o.keys.slice(0, ki + 1), kk => o.data[kk][i])))
          .attr('fill', o.colors[ki]).attr('rx', ki === o.keys.length - 1 ? 6 : 0)
          .attr('opacity', anim ? 0 : 1)
          .call(s => { if (anim) s.transition().delay((d, i) => 150 + i * 50).duration(600).attr('opacity', 1); });
      });
      if (vals()) {
        g.selectAll('text.tot').data(totals).join('text').attr('class', 'lbl tot').attr('text-anchor', 'middle')
          .attr('x', (d, i) => x(i) + x.bandwidth() / 2).attr('y', d => y(d) - 6).text(d => fmt(d));
        o.keys.forEach((k, ki) => o.labels.forEach((_, i) => {
          const base = d3.sum(o.keys.slice(0, ki), kk => o.data[kk][i]), v = o.data[k][i], hh = y(base) - y(base + v);
          if (hh > 16) g.append('text').attr('class', 'lbl').attr('pointer-events', 'none').attr('text-anchor', 'middle').style('fill', o.colors[ki] === '#F9A8D4' ? T.ink : '#fff')
            .attr('x', x(i) + x.bandwidth() / 2).attr('y', y(base + v) + hh / 2 + 4).text(fmt(v));
        }));
      }
      g.append('g').selectAll('rect').data(d3.range(n)).join('rect')
        .attr('x', i => x(i)).attr('width', x.bandwidth()).attr('height', h).attr('fill', 'transparent')
        .on('mousemove', (ev, i) => tip.show(`<b>${o.labels[i]}</b>` + o.keys.map((k, ki) => row(o.colors[ki], `${k}: <b>${fmt(o.data[k][i])}</b>`)).join('') +
          `<div style="margin-top:3px;opacity:.7">Total ${fmt(totals[i])}</div>`, ev))
        .on('mouseleave', tip.hide);
    });
  }

  /* ------------------------------------------------------------ heat grid */
  function heat(el, o) {
    const cellH = o.cellH || 40;
    const rows = o.values.length;
    chart(el, { h: rows * cellH + (o.topPad || 30) + 10, m: { t: o.topPad || 30, r: 6, b: 4, l: o.left || 42 } }, (g, w, h, svg, anim) => {
      const cols = o.values[0].length;
      const x = d3.scaleBand().domain(d3.range(cols)).range([0, w]).padding(0.08);
      const y = d3.scaleBand().domain(d3.range(rows)).range([0, rows * cellH]).padding(0.1);
      const flat = o.values.flat().filter(v => v != null);
      const sc = o.scale || d3.scaleSequential(d3.interpolateRgb('#FFE9F4', T.complaints)).domain([0, d3.max(flat)]);
      g.append('g').attr('class', 'axis').selectAll('text').data(d3.range(cols)).join('text')
        .attr('x', i => x(i) + x.bandwidth() / 2).attr('y', -10).attr('text-anchor', 'middle')
        .style('display', i => (o.colEvery && i % o.colEvery ? 'none' : null)).text(i => o.colLabels[i]);
      g.append('g').selectAll('text').data(d3.range(rows)).join('text').attr('class', 'lbl')
        .attr('x', -10).attr('y', i => y(i) + y.bandwidth() / 2 + 4).attr('text-anchor', 'end')
        .style('fill', (d, i) => (o.rowColors ? o.rowColors[i] : 'var(--ink)')).text(i => o.rowLabels[i]);
      o.values.forEach((rv, ri) => {
        g.selectAll(null).data(rv.map((v, ci) => ({ v, ci }))).join('rect')
          .attr('x', d => x(d.ci)).attr('y', y(ri)).attr('width', x.bandwidth()).attr('height', y.bandwidth()).attr('rx', o.rx || 8)
          .attr('fill', d => (d.v == null ? '#F1F4FA' : sc(d.v)))
          .attr('opacity', anim ? 0 : 1)
          .call(s => { if (anim) s.transition().delay(d => 100 + (ri + d.ci) * 22).duration(500).attr('opacity', 1); })
          .on('mousemove', (ev, d) => tip.show(o.tip(ri, d.ci, d.v), ev))
          .on('mouseleave', tip.hide);
        if (o.cellText !== false) {
          g.selectAll(null).data(rv).join('text').attr('class', 'lbl').attr('pointer-events', 'none')
            .attr('x', (d, ci) => x(ci) + x.bandwidth() / 2).attr('y', y(ri) + y.bandwidth() / 2 + 4).attr('text-anchor', 'middle')
            .style('fill', d => (d == null ? '#9AA7C2' : (o.textColor ? o.textColor(d, sc) : (d > d3.max(flat) * 0.55 ? '#fff' : T.ink))))
            .text(d => (d == null ? '–' : (o.cellFmt || fmt)(d)));
        }
      });
    });
  }

  /* ------------------------------------------------------------ horizontal bars */
  function hbars(el, o) {
    const rowH = o.rowH || 30;
    chart(el, { h: o.items.length * rowH + 14, m: { t: 4, r: 54, b: 6, l: o.left || 110 } }, (g, w, h, svg, anim) => {
      const y = d3.scaleBand().domain(d3.range(o.items.length)).range([0, o.items.length * rowH]).padding(0.28);
      const x = d3.scaleLinear().domain([0, d3.max(o.items, d => d.v)]).range([0, w]);
      g.append('g').selectAll('text').data(o.items).join('text').attr('class', 'lbl').attr('x', -10).attr('text-anchor', 'end')
        .attr('y', (d, i) => y(i) + y.bandwidth() / 2 + 4).text(d => d.label);
      g.append('g').selectAll('rect').data(o.items).join('rect').attr('x', 0).attr('y', (d, i) => y(i)).attr('height', y.bandwidth()).attr('rx', 7)
        .attr('fill', d => d.color).attr('width', anim ? 0 : (d => x(d.v)))
        .call(s => { if (anim) s.transition().delay((d, i) => 150 + i * 50).duration(700).ease(d3.easeCubicOut).attr('width', d => x(d.v)); })
        .on('mousemove', (ev, d) => tip.show(d.tip || `<b>${d.label}</b> · ${fmt(d.v)}`, ev)).on('mouseleave', tip.hide);
      g.append('g').selectAll('text').data(o.items).join('text').attr('class', 'lbl')
        .attr('x', d => x(d.v) + 8).attr('y', (d, i) => y(i) + y.bandwidth() / 2 + 4).text(d => (o.vfmt || fmt)(d.v));
    });
  }

  /* ------------------------------------------------------------ donut */
  function donut(el, o) {
    chart(el, { h: o.h || 250, m: { t: 4, r: 4, b: 4, l: 4 } }, (g, w, h, svg, anim) => {
      const r = Math.min(w, h) / 2;
      const cx = w / 2, cy = h / 2;
      const pie = d3.pie().sort(null).padAngle(0.02)(o.values);
      const arc = d3.arc().innerRadius(r * 0.64).outerRadius(r).cornerRadius(7);
      const arcH = d3.arc().innerRadius(r * 0.62).outerRadius(r + 6).cornerRadius(7);
      const gg = g.append('g').attr('transform', `translate(${cx},${cy})`);
      const paths = gg.selectAll('path').data(pie).join('path').attr('fill', (d, i) => o.colors[i]).attr('d', arc);
      if (anim) paths.attr('opacity', 0).transition().delay((d, i) => 100 + i * 90).duration(600).attr('opacity', 1);
      if (vals()) gg.selectAll('text.pc').data(pie.filter(d => d.value / d3.sum(o.values) > 0.05)).join('text').attr('class', 'lbl pc').attr('pointer-events', 'none')
        .attr('text-anchor', 'middle').attr('transform', d => `translate(${arc.centroid(d)})`).attr('dy', 4).style('fill', '#fff').text(d => Math.round(d.value / d3.sum(o.values) * 100) + '%');
      paths.on('mousemove', function (ev, d) {
        d3.select(this).attr('d', arcH);
        tip.show(`<b>${o.labels[d.index]}</b> · ${fmt(d.value)} (${f1(d.value / d3.sum(o.values) * 100)}%)`, ev);
      }).on('mouseleave', function () { d3.select(this).attr('d', arc); tip.hide(); });
      gg.append('text').attr('text-anchor', 'middle').attr('y', 4).style('font', '700 32px var(--display)').style('fill', 'var(--ink)').text(fmt(d3.sum(o.values)));
      gg.append('text').attr('text-anchor', 'middle').attr('y', 26).style('font', '500 12.5px var(--body)').style('fill', '#66739A').text(o.center || 'complaints');
    });
  }

  /* ------------------------------------------------------------ scatter with fit line */
  function scatter(el, o) {
    chart(el, { h: o.h || 300, m: { t: 14, r: 16, b: 40, l: 54 } }, (g, w, h, svg, anim) => {
      const ap = o.allPoints || o.points, xs = ap.map(p => p.x), ys = ap.map(p => p.y);
      const x = d3.scaleLinear().domain(o.xDomain || [d3.min(xs) * 0.92, d3.max(xs) * 1.06]).nice().range([0, w]);
      const y = d3.scaleLinear().domain(o.yDomain || [d3.min(ys) * 0.85, d3.max(ys) * 1.08]).nice().range([h, 0]);
      yAxis(g, y, w, { fmt, ticks: 5 });
      g.append('g').attr('class', 'axis').attr('transform', `translate(0,${h})`).call(d3.axisBottom(x).ticks(5).tickSize(0).tickPadding(10)).select('.domain').remove();
      g.append('text').attr('class', 'axis').style('fill', '#66739A').attr('font-size', 11.5).attr('x', w / 2).attr('y', h + 36).attr('text-anchor', 'middle').text(o.xTitle);
      if (o.yTitle) g.append('text').attr('class', 'axis').style('fill', '#66739A').attr('font-size', 11.5).attr('transform', `translate(-44,${h / 2}) rotate(-90)`).attr('text-anchor', 'middle').text(o.yTitle);
      (o.fits || []).forEach(f => g.append('line').attr('x1', x(x.domain()[0])).attr('x2', x(x.domain()[1]))
        .attr('y1', y(f.b + f.m * x.domain()[0])).attr('y2', y(f.b + f.m * x.domain()[1])).attr('stroke', f.color).attr('stroke-width', 2).attr('stroke-dasharray', '5 5').attr('opacity', 0.7));
      if (o.fit && !o.hideFit) {
        const x0 = x.domain()[0], x1 = x.domain()[1];
        g.append('line').attr('x1', x(x0)).attr('x2', x(x1)).attr('y1', y(o.fit.b + o.fit.m * x0)).attr('y2', y(o.fit.b + o.fit.m * x1))
          .style('stroke', o.fitColor || 'var(--ink)').attr('stroke-width', o.fitColor ? 2.6 : 1.6).attr('stroke-dasharray', o.fitColor ? '7 6' : '5 5').attr('opacity', o.fitColor ? 0.85 : 0.35);
      }
      if (o.vline && !o.hideV) {
        g.append('line').attr('x1', x(o.vline.x)).attr('x2', x(o.vline.x)).attr('y1', 0).attr('y2', h).attr('stroke', o.vline.color)
          .attr('stroke-width', 2).attr('stroke-dasharray', '2 6').attr('stroke-linecap', 'round');
        g.append('text').attr('class', 'lbl').style('fill', o.vline.color).attr('x', x(o.vline.x) + 6).attr('y', 12).text(o.vline.label);
      }
      if (o.meanLines && !o.hidePts) {
        const mx = d3.mean(o.points, p => p.x), my = d3.mean(o.points, p => p.y);
        g.append('line').attr('x1', x(mx)).attr('x2', x(mx)).attr('y1', 0).attr('y2', h).style('stroke', 'var(--ink)').attr('opacity', 0.18).attr('stroke-dasharray', '2 5');
        g.append('line').attr('x1', 0).attr('x2', w).attr('y1', y(my)).attr('y2', y(my)).style('stroke', 'var(--ink)').attr('opacity', 0.18).attr('stroke-dasharray', '2 5');
        g.append('text').attr('class', 'lbl').style('fill', '#66739A').attr('x', w - 4).attr('y', y(my) - 6).attr('text-anchor', 'end').text('average complaints');
        g.append('text').attr('class', 'lbl').style('fill', '#66739A').attr('x', x(mx) + 6).attr('y', h - 6).text('average cuts');
      }
      const pts = g.selectAll('g.p').data(o.hidePts ? [] : o.points).join('g').attr('class', 'p').attr('transform', d => `translate(${x(d.x)},${y(d.y)})`);
      pts.append('circle').attr('r', anim ? 0 : (o.r || 15)).attr('fill', d => d.color || o.color).attr('opacity', 0.92)
        .call(s => { if (anim) s.transition().delay((d, i) => 200 + i * 60).duration(500).attr('r', o.r || 15); });
      if (o.outLabel) pts.append('text').attr('class', 'lbl').attr('x', (o.r || 15) + 6).attr('y', 4).style('font-weight', 700).call(halo).attr('pointer-events', 'none').text(d => d.label);
      else pts.append('text').attr('text-anchor', 'middle').attr('y', 4).style('fill', '#fff').style('font', '700 10.5px var(--body)').attr('pointer-events', 'none').text(d => d.label);
      pts.on('mousemove', (ev, d) => tip.show(o.tip(d), ev)).on('mouseleave', tip.hide);
    });
  }

  /* ------------------------------------------------------------ tiny combo (no axes) */
  function mini(el, o) {
    chart(el, { h: 96, minW: 60, m: { t: 6, r: 4, b: 16, l: 4 } }, (g, w, h, svg, anim) => {
      const n = o.bars.length;
      const x = d3.scaleBand().domain(d3.range(n)).range([0, w]).padding(0.22);
      const y1 = d3.scaleLinear().domain([0, d3.max(o.bars) * 1.05]).range([h, 0]);
      const y2 = d3.scaleLinear().domain([0, d3.max(o.line) * 1.05 || 1]).range([h, 0]);
      g.selectAll('rect').data(o.hideBars ? [] : o.bars).join('rect').attr('x', (d, i) => x(i)).attr('width', x.bandwidth()).attr('rx', 3)
        .attr('y', d => y1(d)).attr('height', d => h - y1(d)).attr('fill', T.complaints).attr('opacity', 0.78);
      g.append('path').attr('d', o.hideLine ? null : d3.line().x((d, i) => x(i) + x.bandwidth() / 2).y(d => y2(d)).curve(d3.curveMonotoneX)(o.line))
        .attr('fill', 'none').attr('stroke', T.cuts).attr('stroke-width', 2.4).attr('stroke-linecap', 'round');
      const ax = g.append('g').attr('class', 'axis').attr('transform', `translate(0,${h + 3})`);
      [0, n - 1].forEach(i => ax.append('text').attr('x', x(i) + x.bandwidth() / 2).attr('text-anchor', i ? 'end' : 'start')
        .attr('dx', i ? x.bandwidth() / 2 : -x.bandwidth() / 2).attr('y', 11).style('font-size', '10px').text(o.labels[i]));
      g.append('g').selectAll('rect').data(d3.range(n)).join('rect').attr('x', i => x(i) - 1).attr('width', x.step()).attr('height', h).attr('fill', 'transparent')
        .on('mousemove', (ev, i) => tip.show(`<b>${o.labels[i]}</b>` + row(T.complaints, `Complaints: <b>${fmt(o.bars[i])}</b>`) + row(T.cuts, `Cuts: <b>${fmt(o.line[i])}</b>`), ev))
        .on('mouseleave', tip.hide);
    });
  }

  const teamName = t => 'C' + t;

  function withLegend(sel, items, render) {
    const host = typeof sel === 'string' ? document.querySelector(sel) : sel;
    if (!host) return;
    const hidden = new Set();
    let lg = host.nextElementSibling;
    if (!lg || !lg.classList.contains('legend')) { lg = document.createElement('div'); lg.className = 'legend'; host.after(lg); }
    const paint = () => {
      lg.innerHTML = items.map(i => `<button type="button" class="lg${hidden.has(i.key) ? ' off' : ''}" data-k="${i.key}" title="${i.title || ''}" aria-pressed="${!hidden.has(i.key)}"><i class="${i.type || ''}" style="background:${i.color}"></i>${i.label}</button>`).join('');
    };
    lg.onclick = e => {
      const b = e.target.closest('.lg'); if (!b) return;
      hidden.has(b.dataset.k) ? hidden.delete(b.dataset.k) : hidden.add(b.dataset.k);
      paint(); render(hidden);
    };
    paint(); render(hidden);
  }
  function barsLegend(sel, o) {
    const col = i => (Array.isArray(o.colors) ? o.colors[i] : o.colors);
    withLegend(sel, o.labels.map((l, i) => ({ key: String(i), label: l, color: col(i) })), hd => {
      const ix = o.labels.map((_, i) => i).filter(i => !hd.has(String(i)));
      bars(sel, Object.assign({}, o, { labels: ix.map(i => o.labels[i]), values: ix.map(i => o.values[i]),
        colors: Array.isArray(o.colors) ? ix.map(col) : o.colors, tip: o.tip ? (j => o.tip(ix[j])) : undefined }));
    });
  }
  function gradient(sel, lo, hi, color) {
    const host = document.querySelector(sel); if (!host) return;
    let g = host.nextElementSibling;
    if (!g || !g.classList.contains('grad')) { g = document.createElement('div'); g.className = 'grad'; host.after(g); }
    g.innerHTML = `<span>${lo}</span><b style="background:linear-gradient(90deg,#FFE9F4,${color})"></b><span>${hi}</span>`;
  }
  const vals = () => window.__vals !== false;
  const vb = document.getElementById('vals');
  if (vb) {
    vb.classList.toggle('on', vals());
    vb.onclick = () => { window.__vals = !vals(); vb.classList.toggle('on', vals()); vb.setAttribute('aria-pressed', String(vals())); redraws.forEach(f => f()); };
  }

  function year(sel, text) {
    const h2 = (document.querySelector(sel) || document.body).closest('.card')?.querySelector('.head h2');
    if (h2 && !h2.querySelector('.yr')) h2.insertAdjacentHTML('beforeend', `<span class="yr">${text}</span>`);
  }

  const NEG = '#4C7DFF';
  const halo = s => s.style('paint-order', 'stroke').style('stroke', 'var(--card)').style('stroke-width', 4).style('stroke-linejoin', 'round');

  const Cobj = { year, withLegend, barsLegend, gradient, vals, P, T, D, fmt, f1, f2, tip, row, chart, strands, kpis, story, combo, bars, lines, stack, heat, hbars, donut, scatter, mini, teamName, redraws };
  strands();
  return Cobj;
}

const pages = {};
pages.fops = function (C) {
  (function () {
    const { D, T, fmt, f1, tip } = C;
    const K = D.kpis;
    const teamCol = T.teams;
    const names = D.teams.map(t => 'C' + t);

    C.kpis([
      { v: fmt(K.total), l: 'Complaints routed to FOPs · 2026', tone: 't-rose' },
      { v: fmt(K.avg_month), l: 'Average per month · 2026', tone: 't-blue' },
      { v: 'C' + K.top_team, unit: f1(K.top_team_share) + '%', l: 'Largest team · 2026', tone: 't-amber' },
    ]);
    const topCity = D.cities[0];
    C.story([
      { c: teamCol[K.top_team - 1], t: `<b>C${K.top_team}</b> handles <b>${f1(K.top_team_share)}%</b> of complaints` },
      { c: T.complaints, t: `Busiest month: <b>${K.top_month}</b> · ${fmt(K.top_month_n)}` },
      { c: T.cuts, t: `<b>${topCity.city}</b> alone: ${fmt(topCity.n)}` },
      { c: T.ls, t: `Peak hour: <b>${String(d3.maxIndex(d3.range(24).map(h => d3.sum(D.weekday_hour, r => r[h])))).padStart(2, '0')}:00</b>` },
    ]);

    const tot = D.team_total.reduce((a, b) => a + b, 0);
    C.withLegend('#donut', names.map((n, i) => ({ key: n, label: `${n} ${f1(D.team_total[i] / tot * 100)}%`, color: teamCol[i] })), hd => {
      const ix = names.map((_, i) => i).filter(i => !hd.has(names[i]));
      C.donut('#donut', { values: ix.map(i => D.team_total[i]), labels: ix.map(i => names[i]), colors: ix.map(i => teamCol[i]), h: 250 });
    });

    C.heat('#heat', {
      values: D.matrix, rowLabels: names, rowColors: teamCol, colLabels: D.labels, cellH: 46, left: 34, topPad: 28,
      tip: (r, c, v) => `<b>${names[r]} · ${D.labels[c]}</b><br>${fmt(v)} complaints`,
    });

    C.gradient('#heat', 'Fewer', 'More complaints', T.complaints);

    const ts = D.teams.map((t, i) => ({ name: 'C' + t, color: teamCol[i], values: D.matrix[i], w: 2.8 }));
    C.withLegend('#lines', ts.map(s => ({ key: s.name, label: s.name, color: s.color, type: 'ln' })), hd =>
      C.lines('#lines', { labels: D.labels, h: 320, endLabels: true, zero: true, series: ts.filter(s => !hd.has(s.name)) }));

    const cats = D.cats, cc = ['#F0147F', '#3B5BDB', '#F9A8D4'];
    const drawMix = hd => C.chart('#mixbar', { h: 300, m: { t: 6, r: 8, b: 26, l: 34 } }, (g, w, h) => {
      const y = d3.scaleBand().domain(d3.range(6)).range([0, h]).padding(0.28);
      const x = d3.scaleLinear().domain([0, 1]).range([0, w]);
      g.append('g').attr('class', 'axis').attr('transform', `translate(0,${h + 4})`)
        .call(d3.axisBottom(x).tickValues([0, .25, .5, .75, 1]).tickFormat(d3.format('.0%')).tickSize(0).tickPadding(6)).select('.domain').remove();
      g.append('g').selectAll('text').data(names).join('text').attr('class', 'lbl').attr('x', -8).attr('text-anchor', 'end')
        .attr('y', (d, i) => y(i) + y.bandwidth() / 2 + 4).style('fill', (d, i) => teamCol[i]).text(d => d);
      D.team_mix.forEach((m, i) => {
        const total = d3.sum(cats.filter(k => !hd.has(k)), k => m[k]) || 1;
        let acc = 0;
        cats.forEach((k, ki) => {
          if (hd.has(k)) return;
          const v = m[k] / total, x0 = acc; acc += v;
          g.append('rect').attr('x', x(x0)).attr('width', Math.max(0, x(v) - 2)).attr('y', y(i)).attr('height', y.bandwidth()).attr('rx', 6)
            .attr('fill', cc[ki])
            .on('mousemove', ev => tip.show(`<b>${names[i]} · ${k}</b><br>${fmt(m[k])} (${f1(v * 100)}%)`, ev)).on('mouseleave', tip.hide);
          if (v > 0.12) g.append('text').attr('class', 'lbl').attr('pointer-events', 'none').attr('x', x(x0) + x(v) / 2 - 1).attr('y', y(i) + y.bandwidth() / 2 + 4)
            .attr('text-anchor', 'middle').style('fill', ki === 2 ? T.ink : '#fff').text(Math.round(v * 100) + '%');
        });
      });
    });
    C.withLegend('#mixbar', cats.map((k, i) => ({ key: k, label: k, color: cc[i] })), drawMix);

    const cityItems = D.cities.map(c => ({ label: c.city, v: c.n, team: c.team, color: teamCol[c.team - 1], tip: `<b>${c.city}</b> · ${fmt(c.n)}<br>mostly C${c.team}` }));
    C.withLegend('#cities', names.map((n, i) => ({ key: String(i + 1), label: n, color: teamCol[i] })), hd =>
      C.hbars('#cities', { left: 118, rowH: 32, items: cityItems.filter(c => !hd.has(String(c.team))) }));

    const wh = D.weekday_hour;
    const byHour = d3.range(24).map(h => d3.sum(wh, r => r[h]));
    const byDay = wh.map(r => d3.sum(r));
    const allN = d3.sum(byHour);
    const peakH = d3.maxIndex(byHour);
    const pad2 = h => String(h).padStart(2, '0');
    document.getElementById('peak-badge').textContent = `Peak ${pad2(peakH)}:00`;
    const PARTS = [
      { n: 'Night', r: '00–06', a: 0, b: 6, c: '#5B6BD6' }, { n: 'Morning', r: '06–12', a: 6, b: 12, c: '#FFB020' },
      { n: 'Afternoon', r: '12–18', a: 12, b: 18, c: '#F0147F' }, { n: 'Evening', r: '18–24', a: 18, b: 24, c: '#7B61FF' },
    ];
    PARTS.forEach(p => { p.v = d3.sum(byHour.slice(p.a, p.b)); });
    const topPart = d3.maxIndex(PARTS, p => p.v);
    document.getElementById('parts').innerHTML = PARTS.map((p, i) =>
      `<div class="part${i === topPart ? ' top' : ''}" style="--c:${p.c}"><b>${Math.round(p.v / allN * 100)}%</b><span>${p.n}</span><small>${p.r}</small><i style="width:${p.v / PARTS[topPart].v * 100}%"></i></div>`).join('');

    C.chart('#hourarea', { h: 210, m: { t: 26, r: 10, b: 28, l: 42 } }, (g, w, h, svg, anim) => {
      const x = d3.scaleLinear().domain([0, 23]).range([0, w]);
      const y = d3.scaleLinear().domain([0, d3.max(byHour) * 1.18]).nice().range([h, 0]);
      PARTS.forEach(p => {
        g.append('rect').attr('x', x(p.a)).attr('width', x(Math.min(p.b, 23)) - x(p.a)).attr('height', h).attr('fill', p.c).attr('opacity', 0.07);
        g.append('text').attr('class', 'lbl').style('fill', p.c).attr('x', x(p.a) + 6).attr('y', -9).text(p.n);
      });
      g.append('g').attr('class', 'axis gridline').call(d3.axisLeft(y).ticks(4).tickSize(-w).tickFormat(fmt).tickPadding(8)).select('.domain').remove();
      g.append('g').attr('class', 'axis').attr('transform', `translate(0,${h})`)
        .call(d3.axisBottom(x).tickValues(d3.range(0, 24, 3)).tickFormat(d => pad2(d) + ':00').tickSize(0).tickPadding(10)).select('.domain').remove();
      g.append('path').attr('d', d3.area().x((d, i) => x(i)).y0(h).y1(d => y(d)).curve(d3.curveMonotoneX)(byHour)).attr('fill', T.complaints).attr('opacity', 0.16);
      const lp = g.append('path').attr('d', d3.line().x((d, i) => x(i)).y(d => y(d)).curve(d3.curveMonotoneX)(byHour))
        .attr('fill', 'none').attr('stroke', T.complaints).attr('stroke-width', 3.2).attr('stroke-linecap', 'round');
      if (anim) { const L = lp.node().getTotalLength(); lp.attr('stroke-dasharray', L).attr('stroke-dashoffset', L).transition().duration(1200).ease(d3.easeCubicInOut).attr('stroke-dashoffset', 0); }
      g.append('circle').attr('cx', x(peakH)).attr('cy', y(byHour[peakH])).attr('r', 6).attr('fill', '#fff').attr('stroke', T.complaints).attr('stroke-width', 3);
      if (C.vals()) g.append('text').attr('class', 'lbl').attr('text-anchor', 'middle').style('fill', T.complaints).attr('x', x(peakH)).attr('y', y(byHour[peakH]) - 12).text(fmt(byHour[peakH]));
      const guide = g.append('line').attr('y1', 0).attr('y2', h).style('stroke', 'var(--ink)').attr('stroke-dasharray', '3 4').attr('opacity', 0);
      g.append('g').selectAll('rect').data(d3.range(24)).join('rect').attr('x', i => x(i) - x(1) / 2).attr('width', x(1)).attr('height', h).attr('fill', 'transparent')
        .on('mousemove', (ev, i) => { guide.attr('x1', x(i)).attr('x2', x(i)).attr('opacity', 0.3); tip.show(`<b>${pad2(i)}:00 – ${pad2(i)}:59</b><br>${fmt(byHour[i])} complaints · ${f1(byHour[i] / allN * 100)}%`, ev); })
        .on('mouseleave', () => { guide.attr('opacity', 0); tip.hide(); });
    });

    const topD = d3.maxIndex(byDay);
    C.bars('#weekbars', { h: 190, labels: D.weekdays, values: byDay, colors: byDay.map((v, i) => (i === topD ? T.complaints : '#F4A6CF')),
      vfmt: fmt, yfmt: fmt, tip: i => `<b>${D.weekdays[i]}</b><br>${fmt(byDay[i])} complaints · ${f1(byDay[i] / allN * 100)}%` });
    [['#donut', '2026'], ['#heat', '2026'], ['#lines', '2026'], ['#mixbar', '2026'], ['#cities', '2026'], ['#hourarea', '2026'], ['#weekbars', '2026']].forEach(([s, t]) => C.year(s, t));
  })();
};
