/* RCTO Central dashboards - chart primitives and the first three dashboards (D3 v7). */
const VIEWS = {"complaints": {"h1": "Customer Complaints", "sub": "RCTO Central · January to November 2026", "body": "\u003csection class=\"grid\">\n  \u003carticle class=\"card c12\">\n    \u003cdiv class=\"head\">\u003cdiv>\u003ch2>Month by month\u003c/h2>\u003cp class=\"cap\" id=\"cap-combo\">\u003c/p>\u003c/div>\u003c/div>\n    \u003cdiv class=\"chart\" id=\"combo\">\u003c/div>\n  \u003c/article>\n\u003c/section>\n\n\u003csection class=\"grid\">\n  \u003carticle class=\"card c12\">\n    \u003cdiv class=\"head\">\u003cdiv>\u003ch2>What customers complain about\u003c/h2>\u003cp class=\"cap\">Complaints per month by type\u003c/p>\u003c/div>\u003c/div>\n    \u003cdiv class=\"chart\" id=\"mix\">\u003c/div>\n  \u003c/article>\n\u003c/section>\n\n\u003csection class=\"grid\">\n  \u003carticle class=\"card c12\">\n    \u003cdiv class=\"head\">\u003cdiv>\u003ch2>Sub-region by sub-region\u003c/h2>\u003cp class=\"cap\">Complaints per month\u003c/p>\u003c/div>\u003c/div>\n    \u003cdiv class=\"minis\" id=\"minis\">\u003c/div>\n  \u003c/article>\n\u003c/section>"}, "fiber": {"h1": "Fiber Cuts", "sub": "RCTO Central · OFC cuts and outage minutes · January to November 2026", "body": "\u003csection class=\"grid\">\n  \u003carticle class=\"card c8\">\n    \u003cdiv class=\"head\">\u003cdiv>\u003ch2>Fiber cuts, 2025 vs 2026\u003c/h2>\u003cp class=\"cap\" id=\"cap-yoy\">OFC cuts per month\u003c/p>\u003c/div>\u003c/div>\n    \u003cdiv class=\"chart\" id=\"yoy\">\u003c/div>\n  \u003c/article>\n  \u003carticle class=\"card c4\">\n    \u003cdiv class=\"head\">\u003cdiv>\u003ch2>Cuts and outage minutes\u003c/h2>\u003cp class=\"cap\">Each dot is one month of 2026\u003c/p>\u003c/div>\u003c/div>\n    \u003cdiv class=\"chart\" id=\"scatter\">\u003c/div>\n  \u003c/article>\n\u003c/section>\n\n\u003csection class=\"grid\">\n  \u003carticle class=\"card c8\">\n    \u003cdiv class=\"head\">\u003cdiv>\u003ch2>Outage minutes, month by month\u003c/h2>\u003cp class=\"cap\">Sum of the outage minutes of all OFC cuts · 2025 vs 2026\u003c/p>\u003c/div>\u003c/div>\n    \u003cdiv class=\"chart\" id=\"outyoy\">\u003c/div>\n  \u003c/article>\n  \u003carticle class=\"card c4\">\n    \u003cdiv class=\"head\">\u003cdiv>\u003ch2>Fiber cuts by network type\u003c/h2>\u003cp class=\"cap\">OFC cuts in the latest month · FTTS, Metro and LH\u003c/p>\u003c/div>\u003c/div>\n    \u003cdiv class=\"chart\" id=\"nettype\">\u003c/div>\n  \u003c/article>\n\u003c/section>\n\n\u003csection class=\"grid\">\n  \u003carticle class=\"card c12\">\n    \u003cdiv class=\"head\">\u003cdiv>\u003ch2>Sub-region by sub-region\u003c/h2>\u003cp class=\"cap\">OFC cuts per month\u003c/p>\u003c/div>\u003c/div>\n    \u003cdiv class=\"minis\" id=\"minis\">\u003c/div>\n  \u003c/article>\n\u003c/section>"}, "fops": {"h1": "FOPs C1 to C6", "sub": "RCTO Central · routing team view · January to November 2026", "body": "\u003csection class=\"grid\">\n  \u003carticle class=\"card c4\">\n    \u003cdiv class=\"head\">\u003cdiv>\u003ch2>Share by FOPs team\u003c/h2>\u003cp class=\"cap\">All complaints routed to FOPs\u003c/p>\u003c/div>\u003c/div>\n    \u003cdiv class=\"chart donut-wrap\" id=\"donut\">\u003c/div>\n  \u003c/article>\n  \u003carticle class=\"card c8\">\n    \u003cdiv class=\"head\">\u003cdiv>\u003ch2>Team × month\u003c/h2>\u003cp class=\"cap\">Complaints routed to each team\u003c/p>\u003c/div>\u003c/div>\n    \u003cdiv class=\"chart\" id=\"heat\">\u003c/div>\n  \u003c/article>\n\u003c/section>\n\n\u003csection class=\"grid\">\n  \u003carticle class=\"card c8\">\n    \u003cdiv class=\"head\">\u003cdiv>\u003ch2>Trend by team\u003c/h2>\u003cp class=\"cap\">Complaints per month\u003c/p>\u003c/div>\u003c/div>\n    \u003cdiv class=\"chart\" id=\"lines\">\u003c/div>\n  \u003c/article>\n  \u003carticle class=\"card c4\">\n    \u003cdiv class=\"head\">\u003cdiv>\u003ch2>Complaint type\u003c/h2>\u003cp class=\"cap\">Mix inside each team\u003c/p>\u003c/div>\u003c/div>\n    \u003cdiv class=\"chart\" id=\"mixbar\">\u003c/div>\n  \u003c/article>\n\u003c/section>\n\n\u003csection class=\"grid\">\n  \u003carticle class=\"card c5\">\n    \u003cdiv class=\"head\">\u003cdiv>\u003ch2>Top cities\u003c/h2>\u003cp class=\"cap\">Colour = team handling most of them\u003c/p>\u003c/div>\u003c/div>\n    \u003cdiv class=\"chart\" id=\"cities\">\u003c/div>\n  \u003c/article>\n  \u003carticle class=\"card c7\">\n    \u003cdiv class=\"head\">\u003cdiv>\u003ch2>When complaints arrive\u003c/h2>\u003cp class=\"cap\">Share of complaints by time of day\u003c/p>\u003c/div>\u003cspan class=\"badge neutral\" id=\"peak-badge\">\u003c/span>\u003c/div>\n    \u003cdiv class=\"parts\" id=\"parts\">\u003c/div>\n    \u003cdiv class=\"chart\" id=\"hourarea\">\u003c/div>\n    \u003cp class=\"cap\" style=\"margin-top:6px\">By day of week\u003c/p>\n    \u003cdiv class=\"chart\" id=\"weekbars\">\u003c/div>\n  \u003c/article>\n\u003c/section>"}, "drivers": {"h1": "Availability &amp; Load Shedding", "sub": "What moves FOPs complaints, month on month · January to October 2026", "body": "\u003cdiv class=\"toolbar\">\n  \u003cdiv class=\"seg\" id=\"basis\" role=\"group\" aria-label=\"Group complaints by\">\n    \u003cbutton type=\"button\" data-b=\"fops\" class=\"on\">FOPs team\u003c/button>\n    \u003cbutton type=\"button\" data-b=\"geo\">Site region\u003c/button>\n  \u003c/div>\n  \u003cspan class=\"hint\">Hover any month to compare all measures\u003c/span>\n\u003c/div>\n\n\u003csection class=\"grid\">\n  \u003carticle class=\"card c12\">\n    \u003cdiv class=\"head\">\u003cdiv>\u003ch2>Four measures, same months\u003c/h2>\u003cp class=\"cap\">One column per FOPs team · same scale across teams\u003c/p>\u003c/div>\u003c/div>\n    \u003cdiv class=\"matrix-scroll\">\u003cdiv class=\"matrix\" id=\"matrix\">\u003c/div>\u003c/div>\n  \u003c/article>\n\u003c/section>\n\n\u003csection class=\"grid\">\n  \u003carticle class=\"card c12\">\n    \u003cdiv class=\"head\">\u003cdiv>\u003ch2>Month by month, team by team\u003c/h2>\u003cp class=\"cap\">Pick a measure · click a team to hide it\u003c/p>\u003c/div>\n      \u003cdiv class=\"seg\" id=\"mseg\">\u003cbutton type=\"button\" data-m=\"avail\" class=\"on\">Availability\u003c/button>\u003cbutton type=\"button\" data-m=\"ls\">Load shedding\u003c/button>\u003cbutton type=\"button\" data-m=\"cuts\">OFC cuts\u003c/button>\u003cbutton type=\"button\" data-m=\"complaints\">Complaints\u003c/button>\u003c/div>\u003c/div>\n    \u003cdiv class=\"chart\" id=\"mline\">\u003c/div>\n  \u003c/article>\n\u003c/section>\n\n\u003csection class=\"grid\">\n  \u003carticle class=\"card c7\">\n    \u003cdiv class=\"head\">\u003cdiv>\u003ch2>Correlation with complaints\u003c/h2>\u003cp class=\"cap\">Month on month, by team\u003c/p>\u003c/div>\u003c/div>\n    \u003cdiv class=\"chart\" id=\"rtable\">\u003c/div>\n  \u003c/article>\n  \u003carticle class=\"card c5\">\n    \u003cdiv class=\"head\">\u003cdiv>\u003ch2>Availability vs load shedding\u003c/h2>\u003cp class=\"cap\">Each bubble is a team-month · size = complaints per 100 sites\u003c/p>\u003c/div>\u003c/div>\n    \u003cdiv class=\"chart\" id=\"bubble\">\u003c/div>\n  \u003c/article>\n\u003c/section>\n\n\u003csection class=\"grid\">\n  \u003carticle class=\"card c4\">\n    \u003cdiv class=\"head\">\u003cdiv>\u003ch2>By site availability\u003c/h2>\u003cp class=\"cap\">Complaints per 100 site-months\u003c/p>\u003c/div>\u003cspan class=\"badge\" id=\"av-badge\">\u003c/span>\u003c/div>\n    \u003cdiv class=\"chart\" id=\"avbars\">\u003c/div>\n  \u003c/article>\n  \u003carticle class=\"card c4\">\n    \u003cdiv class=\"head\">\u003cdiv>\u003ch2>By load shedding\u003c/h2>\u003cp class=\"cap\">Complaints per 100 site-months\u003c/p>\u003c/div>\u003cspan class=\"badge violet\" id=\"ls-badge\">\u003c/span>\u003c/div>\n    \u003cdiv class=\"chart\" id=\"lsbars\">\u003c/div>\n  \u003c/article>\n  \u003carticle class=\"card c4\">\n    \u003cdiv class=\"head\">\u003cdiv>\u003ch2>Both together\u003c/h2>\u003cp class=\"cap\">Availability by load shedding\u003c/p>\u003c/div>\u003c/div>\n    \u003cdiv class=\"chart\" id=\"grid2d\">\u003c/div>\n  \u003c/article>\n\u003c/section>\n\n\u003csection class=\"grid\">\n  \u003carticle class=\"card c6\">\n    \u003cdiv class=\"head\">\u003cdiv>\u003ch2>Cell availability, month by month\u003c/h2>\u003cp class=\"cap\">Central average per site\u003c/p>\u003c/div>\u003c/div>\n    \u003cdiv class=\"chart\" id=\"availyoy\">\u003c/div>\n  \u003c/article>\n  \u003carticle class=\"card c6\">\n    \u003cdiv class=\"head\">\u003cdiv>\u003ch2>Load shedding, month by month\u003c/h2>\u003cp class=\"cap\">Central average, hours per day per site\u003c/p>\u003c/div>\u003c/div>\n    \u003cdiv class=\"chart\" id=\"lsyoy\">\u003c/div>\n  \u003c/article>\n\u003c/section>\n\n\u003csection class=\"grid\">\n  \u003carticle class=\"card c8\">\n    \u003cdiv class=\"head\">\u003cdiv>\u003ch2>Do fiber cuts pull the network down?\u003c/h2>\u003cp class=\"cap\">Each dot is one month · OFC cuts vs network stat\u003c/p>\u003c/div>\n      \u003cdiv class=\"seg\" id=\"nseg\">\u003cbutton type=\"button\" data-m=\"avail\" class=\"on\">Availability\u003c/button>\u003cbutton type=\"button\" data-m=\"ls\">Load shedding\u003c/button>\u003c/div>\u003c/div>\n    \u003cdiv class=\"chart\" id=\"cutscatter\">\u003c/div>\n    \u003cdiv class=\"head\" style=\"margin:6px 0 0\">\u003cspan class=\"badge neutral\" id=\"nbadge\">\u003c/span>\u003c/div>\n  \u003c/article>\n  \u003carticle class=\"card c4\">\n    \u003cdiv class=\"head\">\u003cdiv>\u003ch2>Cuts vs network, by team\u003c/h2>\u003cp class=\"cap\">Correlation with monthly OFC cuts\u003c/p>\u003c/div>\u003c/div>\n    \u003cdiv class=\"chart\" id=\"ntable\">\u003c/div>\n  \u003c/article>\n\u003c/section>\n\n\u003csection class=\"grid\">\n  \u003carticle class=\"card c4\">\u003cdiv class=\"head\">\u003cdiv>\u003ch2>By site group\u003c/h2>\u003cp class=\"cap\">Complaints per 100 site-months\u003c/p>\u003c/div>\u003c/div>\u003cdiv class=\"chart\" id=\"grpbars\">\u003c/div>\u003c/article>\n  \u003carticle class=\"card c4\">\u003cdiv class=\"head\">\u003cdiv>\u003ch2>By power backup\u003c/h2>\u003cp class=\"cap\">Complaints per 100 site-months\u003c/p>\u003c/div>\u003c/div>\u003cdiv class=\"chart\" id=\"bbbars\">\u003c/div>\u003c/article>\n  \u003carticle class=\"card c4\">\u003cdiv class=\"head\">\u003cdiv>\u003ch2>Chronic below-target sites\u003c/h2>\u003cp class=\"cap\">Complaints per 100 site-months\u003c/p>\u003c/div>\u003c/div>\u003cdiv class=\"chart\" id=\"chrbars\">\u003c/div>\u003c/article>\n\u003c/section>\n\n\u003csection class=\"grid\">\n  \u003carticle class=\"card c4\">\u003cdiv class=\"head\">\u003cdiv>\u003ch2>By DG status\u003c/h2>\u003cp class=\"cap\">Complaints per 100 site-months\u003c/p>\u003c/div>\u003c/div>\u003cdiv class=\"chart\" id=\"dgbars\">\u003c/div>\u003c/article>\n  \u003carticle class=\"card c8\">\u003cdiv class=\"head\">\u003cdiv>\u003ch2>Top grids by complaints\u003c/h2>\u003cp class=\"cap\">Complaints per 100 site-months\u003c/p>\u003c/div>\u003c/div>\u003cdiv class=\"chart\" id=\"gridrank\">\u003c/div>\u003c/article>\n\u003c/section>"}};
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
  /* Oct and Nov highlighted on any month chart (Oct blue, Nov green; Oct only when the chart has no Nov). cx(i) = centre of month i, st = width of one month.
     The latest year's Oct / Nov is used on charts that run over two years. Drawn first, so bars and lines sit on top. small: no text (tiny charts). */
  function q3oct(g, labels, cx, st, h, small, ly) {   /* ly: y of the Oct / Nov text (default 10) */
    const lab = (labels || []).map(l => String(l).slice(0, 3)), k = lab.lastIndexOf('Oct'), nv = lab.lastIndexOf('Nov');
    if (k < 0) return;
    const b = g.append('g').attr('class', 'q3oct').attr('pointer-events', 'none');
    const band = (i, fill, op, txt) => {
      b.append('rect').attr('x', cx(i) - st / 2).attr('width', st).attr('y', small ? 0 : -2).attr('height', h + (small ? 0 : 2)).attr('rx', small ? 3 : 6).attr('fill', fill).attr('opacity', op);
      if (!small) b.append('text').attr('class', 'lbl').attr('x', cx(i)).attr('y', ly == null ? 10 : ly).attr('text-anchor', 'middle').style('fill', fill).style('font-weight', 800)
        .style('paint-order', 'stroke').style('stroke', 'var(--card)').style('stroke-width', 3).text(txt);
    };
    band(k, '#2563EB', 0.1, 'Oct');
    if (nv === k + 1) band(nv, '#12A15F', 0.13, 'Nov');
  }

  function xAxisBand(g, x, h, labels, o = {}) {
    const ax = g.append('g').attr('class', 'axis').attr('transform', `translate(0,${h})`)
      .call(d3.axisBottom(x).tickFormat(i => labels[i]).tickSize(0).tickPadding(10));
    ax.select('.domain').remove();
    if (o.every) ax.selectAll('text').style('display', (d, i) => (i % o.every ? 'none' : null));
    return ax;
  }

  /* hero strand animation removed in the new design */
  function strands() {}

  /* ------------------------------------------------------------ hero KPIs + story chips */
  function kpis(list) {
    const KC = ['var(--m-complaints)', 'var(--m-cuts)', 'var(--m-avail)', 'var(--m-ls)'];
    KPI.render(list.map((k, i) => Object.assign({ c: KC[i % KC.length] }, k)));   // card markup lives in js/kpi.js
  }
  function story(list) {
    document.getElementById('story').innerHTML = list
      .map(s => `<span class="chip"><i style="background:${s.c}"></i><span>${s.t}</span></span>`).join('');
  }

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
      q3oct(g, o.labels, i => x(i) + x.bandwidth() / 2, x.step(), h);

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
      g.selectAll('text.nd').data(o.hideBars ? [] : o.bars.map((v, i) => ({ v, i })).filter(d => d.v == null && !(o.noData === false && d.i >= (o.barsUpTo ?? 1e9)))).join('text').attr('class', 'lbl nd').attr('text-anchor', 'middle').style('fill', 'var(--muted)')
        .attr('x', d => x(d.i) + x.bandwidth() / 2).attr('y', h - 8).text('no data');
      g.selectAll('text.lv').data(o.hideLine || !vals() ? [] : o.line).join('text').attr('class', 'lbl lv').attr('text-anchor', 'middle').style('fill', o.lineColor).call(halo)
        .attr('x', (d, i) => x(i) + x.bandwidth() / 2).attr('y', d => y2(d) - 12).text(d => fmt(d));

      // hover
      const guide = g.append('rect').attr('y', 0).attr('height', h).attr('rx', 8)
        .style('fill', 'var(--ink)').attr('opacity', 0).attr('width', x.step());
      g.append('g').selectAll('rect').data(d3.range(n)).join('rect')
        .attr('x', i => x(i) - x.step() * 0.17).attr('width', x.step()).attr('y', 0).attr('height', h).attr('fill', 'transparent')
        .on('mousemove', (ev, i) => {
          guide.attr('x', x(i) - x.step() * 0.17).attr('opacity', 0.05);
          tip.show(`<b>${o.labels[i]}</b>` + row(o.barColor, `${o.barName}: <b>${o.bars[i] == null ? 'no data' : fmt(o.bars[i])}</b>`).slice(o.hideBars || i >= (o.barsUpTo ?? 1e9) ? 1e9 : 0) +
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
      q3oct(g, o.labels, i => x(i) + x.bandwidth() / 2, x.step(), h);
      const col = i => (Array.isArray(o.colors) ? o.colors[i] : o.colors);
      g.selectAll('rect').data(o.values.map((v, i) => ({ v, i }))).join('rect')
        .attr('x', d => x(d.i)).attr('width', x.bandwidth()).attr('rx', 8).attr('fill', d => col(d.i))
        .attr('y', anim ? h : (d => y(d.v))).attr('height', anim ? 0 : (d => h - y(d.v)))
        .call(s => { if (anim) s.transition().delay((d, i) => 200 + i * 80).duration(650).ease(d3.easeCubicOut)
          .attr('y', d => y(d.v)).attr('height', d => h - y(d.v)); })
        .on('mousemove', (ev, d) => tip.show(o.tip ? o.tip(d.i) : `<b>${o.labels[d.i]}</b> · ${(o.vfmt || f1)(d.v)}`, ev))
        .on('mouseleave', tip.hide);
      const fits = d => o.inside && h - y(d) >= 26;   /* o.inside: value written inside the bar when it fits */
      const light = c => { const m = /^#([0-9a-f]{6})$/i.exec(String(c || '')); if (!m) return false; const n = parseInt(m[1], 16); return (0.299 * (n >> 16) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) > 170; };
      g.selectAll('text.v').data(vals() ? o.values : []).join('text').attr('class', 'lbl v').style('font-size', o.small ? '9.5px' : null).attr('text-anchor', 'middle')
        .style('fill', (d, i) => (fits(d) ? (light(col(i)) ? T.ink : '#fff') : null)).style('font-weight', d => (fits(d) ? 800 : null)).attr('pointer-events', 'none')
        .attr('x', (d, i) => x(i) + x.bandwidth() / 2).attr('y', d => (fits(d) ? y(d) + 19 : y(d) - 8)).text(d => (o.vfmt || f1)(d));
    });
  }

  /* ------------------------------------------------------------ multi-line */
  function lines(el, o) {
    chart(el, { h: o.h || 300, m: { t: 14, r: o.endLabels ? 44 : 14, b: 30, l: o.left || 44 } }, (g, w, h, svg, anim) => {
      if (!o.series.length) return;
      const n = o.labels.length;
      const x = d3.scalePoint().domain(d3.range(n)).range([0, w]).padding(0.4);
      const all = o.series.flatMap(s => s.values.filter(v => v != null));
      const lo = o.zero ? 0 : d3.min(all) - (d3.max(all) - d3.min(all)) * 0.12;
      const y = d3.scaleLinear().domain([lo, o.zero ? d3.max(all) * 1.08 : d3.max(all) + (d3.max(all) - d3.min(all)) * 0.12]).nice().range([h, 0]);
      yAxis(g, y, w, { fmt: o.yfmt || fmt, ticks: 5 });
      xAxisBand(g, x, h, o.labels);
      const line = d3.line().defined(d => d != null).x((d, i) => x(i)).y(d => y(d)).curve(d3.curveMonotoneX);
      /* Q3 band + Oct line on every month chart (o.q3oct === false turns it off) */
      if (o.q3oct !== false) q3oct(g, o.labels, i => x(i), x.step(), h);
      const layer = g.append('g');
      o.series.forEach(s => {
        const cut = s.partialFrom != null ? s.partialFrom : null;   // dashed from this index on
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
        /* value on every point, in the line's own colour. o.pair: with two lines the higher value is written above its point,
           the lower one under it, so the two never sit on each other */
        const other = o.pair && o.series.length === 2 ? o.series.find(q => q !== s) : null;
        const below = (d, i) => other && other.values[i] != null && d < other.values[i];
        if (o.series.length <= 2 && vals() && (!o.noLabels || o.pair)) g.append('g').selectAll('text').data(s.values).join('text').attr('class', 'lbl').style('fill', s.color)
          .style('paint-order', 'stroke').style('stroke', 'var(--card)').style('stroke-width', 3).attr('text-anchor', 'middle').style('font-weight', o.pair ? 800 : null)
          .style('font-size', o.pair ? '11.5px' : null).attr('pointer-events', 'none')
          .attr('x', (d, i) => x(i)).attr('y', (d, i) => (d == null ? 0 : below(d, i) ? y(d) + 19 : y(d) - 10)).text(d => (d == null ? '' : (o.lfmt || o.yfmt || fmt)(d)));
        if (o.endLabels) {
          const last = s.values.length - 1;
          g.append('text').attr('class', 'lbl').style('fill', s.color).attr('x', x(last) + 10).attr('y', y(s.values[last]) + 4).text(s.name);
        }
      });
      /* month-on-month % under each point: complaints DOWN = good = green, complaints UP = bad = pink/red */
      if (o.subLabels && o.series.length === 1) g.append('g').selectAll('text').data(o.subLabels).join('text').attr('class', 'lbl').attr('text-anchor', 'middle')
        .attr('x', (d, i) => x(i)).attr('y', (d, i) => y(o.series[0].values[i]) + 21).style('font-weight', 800).style('paint-order', 'stroke').style('stroke', 'var(--card)').style('stroke-width', 3)
        .style('fill', d => (d > 0 ? T.complaints : '#12A15F')).text(d => (d == null ? '' : (d > 0 ? '▲ +' : d < 0 ? '▼ −' : '') + Math.abs(d).toFixed(0) + '%'));
      const guide = g.append('line').attr('y1', 0).attr('y2', h).style('stroke', 'var(--ink)').attr('opacity', 0).attr('stroke-dasharray', '3 4');
      g.append('g').selectAll('rect').data(d3.range(n)).join('rect')
        .attr('x', i => x(i) - x.step() / 2).attr('width', x.step()).attr('height', h).attr('fill', 'transparent')
        .on('mousemove', (ev, i) => {
          guide.attr('x1', x(i)).attr('x2', x(i)).attr('opacity', 0.25);
          const items = o.series.map(s => ({ s, v: s.values[i] })).filter(a => a.v != null).sort((a, b) => b.v - a.v);
          tip.show(`<b>${o.labels[i]}</b>` + items.map(a => row(a.s.color, `${a.s.name}: <b>${(o.yfmt || fmt)(a.v)}</b>`)).join('') + (o.tipExtra ? o.tipExtra(i) : ''), ev);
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
      q3oct(g, o.labels, i => x(i) + x.bandwidth() / 2, x.step(), h);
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
      /* o.inside: value written inside the bar (white) when it fits, else just past its end */
      const fit = d => o.inside && x(d.v) >= 44;
      g.append('g').selectAll('text').data(o.items).join('text').attr('class', 'lbl').attr('pointer-events', 'none')
        .attr('text-anchor', d => (fit(d) ? 'end' : 'start')).style('fill', d => (fit(d) ? '#fff' : null)).style('font-weight', d => (fit(d) ? 800 : null))
        .attr('x', d => (fit(d) ? x(d.v) - 8 : x(d.v) + 8)).attr('y', (d, i) => y(i) + y.bandwidth() / 2 + 4).text(d => (o.vfmt || fmt)(d.v));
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
        g.append('text').attr('class', 'lbl').style('fill', '#66739A').attr('x', w - 4).attr('y', y(my) - 6).attr('text-anchor', 'end').text(o.meanYLabel || 'average complaints');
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
      q3oct(g, o.labels, i => x(i) + x.bandwidth() / 2, x.step(), h, true);
      g.selectAll('rect').data(o.hideBars ? [] : o.bars).join('rect').attr('x', (d, i) => x(i)).attr('width', x.bandwidth()).attr('rx', 3)
        .attr('y', d => y1(d || 0)).attr('height', d => h - y1(d || 0)).attr('fill', o.barColor || T.complaints).attr('opacity', 0.78);
      g.append('path').attr('d', o.hideLine ? null : d3.line().x((d, i) => x(i) + x.bandwidth() / 2).y(d => y2(d)).curve(d3.curveMonotoneX)(o.line))
        .attr('fill', 'none').attr('stroke', T.cuts).attr('stroke-width', 2.4).attr('stroke-linecap', 'round');
      const ax = g.append('g').attr('class', 'axis').attr('transform', `translate(0,${h + 3})`);
      [0, n - 1].forEach(i => ax.append('text').attr('x', x(i) + x.bandwidth() / 2).attr('text-anchor', i ? 'end' : 'start')
        .attr('dx', i ? x.bandwidth() / 2 : -x.bandwidth() / 2).attr('y', 11).style('font-size', '10px').text(o.labels[i]));
      g.append('g').selectAll('rect').data(d3.range(n)).join('rect').attr('x', i => x(i) - 1).attr('width', x.step()).attr('height', h).attr('fill', 'transparent')
        .on('mousemove', (ev, i) => tip.show(`<b>${o.labels[i]}</b>` + (o.hideBars ? '' : row(o.barColor || T.complaints, `${o.barName || 'Complaints'}: <b>${o.bars[i] == null ? 'no data' : fmt(o.bars[i])}</b>`)) + (o.hideLine ? '' : row(T.cuts, `Cuts: <b>${fmt(o.line[i])}</b>`)), ev))
        .on('mouseleave', tip.hide);
    });
  }

  /* ------------------------------------------------------------ helpers for pages */
  function rColor(r) {
    if (r == null) return { bg: '#F1F4FA', fg: '#9AA7C2' };
    const a = Math.min(1, Math.abs(r));
    const base = r >= 0 ? [230, 0, 126] : [47, 107, 255];
    const mix = (c) => Math.round(255 - (255 - c) * (0.12 + a * 0.88));
    const bg = `rgb(${mix(base[0])},${mix(base[1])},${mix(base[2])})`;
    return { bg, fg: a > 0.45 ? '#fff' : T.ink };
  }
  const rTxt = r => (r == null ? '–' : (r > 0 ? '+' : '−') + Math.abs(r).toFixed(2));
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

  /* ------------------------------------------------------------ correlation helpers (r from -1 to +1) */
  const rWord = r => (r == null ? 'no data' : (Math.abs(r) < 0.3 ? 'weak' : Math.abs(r) < 0.5 ? 'moderate' : 'strong') + (r >= 0 ? ' positive' : ' negative'));
  const NEG = '#4C7DFF';
  const halo = s => s.style('paint-order', 'stroke').style('stroke', 'var(--card)').style('stroke-width', 4).style('stroke-linejoin', 'round');

  /* lollipop: one row per item, a stem from 0 to r, the value written at the end */
  function rlollipop(el, o) {
    const items = o.items.slice().sort((a, b) => (b.r ?? -2) - (a.r ?? -2)), RH = 64, H = items.length * RH;
    chart(el, { h: H + 62, m: { t: 26, r: 58, b: 30, l: 78 } }, (g, w, h, svg, anim) => {
      const x = d3.scaleLinear().domain([-1, 1]).range([0, w]);
      g.append('rect').attr('x', x(-0.3)).attr('width', x(0.3) - x(-0.3)).attr('y', 0).attr('height', H).attr('rx', 10).style('fill', 'var(--ink)').attr('opacity', 0.05);
      g.append('text').attr('class', 'lbl').attr('x', x(0)).attr('y', -10).attr('text-anchor', 'middle').style('fill', '#66739A').text('weak');
      g.append('text').attr('class', 'lbl').attr('x', x(-1)).attr('y', -10).attr('text-anchor', 'start').style('fill', NEG).text('← moves opposite');
      g.append('text').attr('class', 'lbl').attr('x', x(1)).attr('y', -10).attr('text-anchor', 'end').style('fill', o.color).text('moves together →');
      [-1, -0.5, 0.5, 1].forEach(v => g.append('line').attr('x1', x(v)).attr('x2', x(v)).attr('y1', 0).attr('y2', H).style('stroke', 'var(--line)').attr('stroke-dasharray', '2 5'));
      g.append('line').attr('x1', x(0)).attr('x2', x(0)).attr('y1', 0).attr('y2', H).style('stroke', 'var(--ink)').attr('opacity', 0.35);
      g.append('g').attr('class', 'axis').attr('transform', `translate(0,${H + 8})`).call(d3.axisBottom(x).tickValues([-1, -0.5, 0, 0.5, 1]).tickFormat(v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1)).tickSize(0).tickPadding(6)).select('.domain').remove();
      items.forEach((d, i) => {
        const cy = i * RH + RH / 2, r = d.r ?? 0, col = r >= 0 ? o.color : NEG, xe = x(r);
        const gr = g.append('g').style('cursor', 'default');
        gr.append('text').attr('class', 'lbl').attr('x', -14).attr('y', cy - 3).attr('text-anchor', 'end').style('font-weight', 700).style('font-size', '15px').text(d.label);
        gr.append('text').attr('class', 'lbl').attr('x', -14).attr('y', cy + 14).attr('text-anchor', 'end').style('fill', '#66739A').style('font-weight', 500).text(d.sub);
        const st = gr.append('line').attr('x1', x(0)).attr('y1', cy).attr('y2', cy).attr('stroke', col).attr('stroke-width', 7).attr('stroke-linecap', 'round').attr('opacity', 0.35 + 0.65 * Math.min(1, Math.abs(r) / 0.7));
        const dot = gr.append('circle').attr('cy', cy).attr('r', 13).attr('fill', col).attr('stroke', '#fff').attr('stroke-width', 3);
        const lab = gr.append('text').attr('class', 'lbl').attr('y', cy + 5).style('font', '800 15px var(--font)').style('fill', col).call(halo)
          .attr('text-anchor', r >= 0 ? 'start' : 'end').text(rTxt(d.r));
        const wd = gr.append('text').attr('class', 'lbl').attr('y', cy + 21).style('fill', '#66739A').style('font-weight', 500).style('font-size', '11.5px').attr('text-anchor', r >= 0 ? 'start' : 'end').text(rWord(d.r).replace(' positive', '').replace(' negative', ''));
        const place = v => { st.attr('x2', x(v)); dot.attr('cx', x(v)); lab.attr('x', x(v) + (r >= 0 ? 20 : -20)); wd.attr('x', x(v) + (r >= 0 ? 20 : -20)); };
        if (anim) { st.attr('x2', x(0)); dot.attr('cx', x(0)); lab.attr('x', x(0)).attr('opacity', 0);
          const T0 = d3.transition().delay(150 + i * 120).duration(750).ease(d3.easeCubicOut);
          st.transition(T0).attr('x2', xe); dot.transition(T0).attr('cx', xe); wd.attr('x', xe + (r >= 0 ? 20 : -20)); lab.transition(T0).attr('x', xe + (r >= 0 ? 20 : -20)).attr('opacity', 1); } else place(r);
        gr.append('rect').attr('x', -78).attr('width', w + 136).attr('y', i * RH).attr('height', RH).attr('fill', 'transparent')
          .on('mousemove', ev => tip.show(`<b>${d.label}</b> cuts vs complaints<br>Correlation: <b>${f2(d.r)}</b> · ${rWord(d.r)}`, ev)).on('mouseleave', tip.hide);
      });
    });
  }

  /* line plot of r across categories (teams), every point labelled */
  function rlines(el, o) {
    chart(el, { h: o.h || 400, m: { t: 18, r: 50, b: 34, l: 48 } }, (g, w, h, svg, anim) => {
      const n = o.cats.length, x = d3.scalePoint().domain(d3.range(n)).range([0, w]).padding(0.45), y = d3.scaleLinear().domain([-1, 1]).range([h, 0]);
      const sf = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1);
      g.append('rect').attr('x', 0).attr('width', w).attr('y', y(0.3)).attr('height', y(-0.3) - y(0.3)).attr('rx', 8).style('fill', 'var(--ink)').attr('opacity', 0.05);
      g.append('text').attr('class', 'lbl').attr('x', 8).attr('y', y(0.3) + 14).style('fill', '#66739A').text('weak (−0.3 to +0.3)');
      yAxis(g, y, w, { fmt: sf, ticks: 5 });
      g.append('line').attr('x1', 0).attr('x2', w).attr('y1', y(0)).attr('y2', y(0)).style('stroke', 'var(--ink)').attr('opacity', 0.35);
      xAxisBand(g, x, h, o.cats);
      if (o.sepLast) g.append('line').attr('x1', (x(n - 2) + x(n - 1)) / 2).attr('x2', (x(n - 2) + x(n - 1)) / 2).attr('y1', 0).attr('y2', h).style('stroke', 'var(--line)').attr('stroke-dasharray', '3 5');
      const vis = o.series.filter(s => !s.hidden);
      const line = d3.line().defined(d => d != null).x((d, i) => x(i)).y(d => y(d)).curve(d3.curveLinear);
      vis.forEach(s => {
        const p = g.append('path').attr('d', line(s.values)).attr('fill', 'none').attr('stroke', s.color).attr('stroke-width', 3.2).attr('stroke-linecap', 'round');
        if (anim) { const L = p.node().getTotalLength(); p.attr('stroke-dasharray', L).attr('stroke-dashoffset', L).transition().delay(150).duration(1000).ease(d3.easeCubicInOut).attr('stroke-dashoffset', 0); }
        g.selectAll(null).data(s.values.map((v, i) => ({ v, i })).filter(d => d.v != null)).join('circle').attr('cx', d => x(d.i)).attr('cy', d => y(d.v)).attr('r', 5.8)
          .attr('fill', '#fff').attr('stroke', s.color).attr('stroke-width', 2.8);
      });
      for (let i = 0; i < n; i++) {                       // value labels, nudged apart where points sit close together
        const pts = vis.map(s => ({ s, v: s.values[i] })).filter(d => d.v != null).map(d => ({ ...d, py: y(d.v) })).sort((a, b) => a.py - b.py);
        let lastY = -1e9; pts.forEach(p => { p.ly = Math.max(p.py, lastY + 16); lastY = p.ly; });
        const over = (pts.length ? pts[pts.length - 1].ly : 0) - h; if (over > 0) pts.forEach(p => { p.ly -= over; });
        g.append('g').selectAll('text').data(pts).join('text').attr('class', 'lbl').attr('x', x(i) + 11).attr('y', d => d.ly + 4).style('font', '700 12.5px var(--font)')
          .style('fill', d => d.s.color).call(halo).text(d => rTxt(d.v));
      }
      const guide = g.append('rect').attr('y', 0).attr('height', h).attr('rx', 8).style('fill', 'var(--ink)').attr('opacity', 0).attr('width', x.step()).attr('pointer-events', 'none');
      g.append('g').selectAll('rect').data(d3.range(n)).join('rect').attr('x', i => x(i) - x.step() / 2).attr('width', x.step()).attr('height', h).attr('fill', 'transparent')
        .on('mousemove', (ev, i) => { guide.attr('x', x(i) - x.step() / 2).attr('opacity', 0.05);
          tip.show(`<b>${o.cats[i]}</b>` + vis.map(s => row(s.color, `${s.name}: <b>${rTxt(s.values[i])}</b> · ${rWord(s.values[i])}`)).join(''), ev); })
        .on('mouseleave', () => { guide.attr('opacity', 0); tip.hide(); });
    });
  }

  /* dumbbell: r in two years for every team */
  function rdumbbell(el, o) {
    const RH = 40, n = o.rows.length;
    chart(el, { h: n * RH + 66, m: { t: 30, r: 40, b: 28, l: 42 } }, (g, w, h, svg, anim) => {
      const x = d3.scaleLinear().domain([-1, 1]).range([0, w]), H = n * RH;
      [[o.aName, o.aColor, 0], [o.bName, o.bColor, 1]].forEach(([nm, c, k]) => {
        g.append('circle').attr('cx', 6 + k * 74).attr('cy', -16).attr('r', 5.5).attr('fill', k ? c : '#fff').attr('stroke', c).attr('stroke-width', 2.6);
        g.append('text').attr('class', 'lbl').attr('x', 16 + k * 74).attr('y', -12).text(nm);
      });
      g.append('rect').attr('x', x(-0.3)).attr('width', x(0.3) - x(-0.3)).attr('y', 0).attr('height', H).attr('rx', 8).style('fill', 'var(--ink)').attr('opacity', 0.05);
      [-1, -0.5, 0.5, 1].forEach(v => g.append('line').attr('x1', x(v)).attr('x2', x(v)).attr('y1', 0).attr('y2', H).style('stroke', 'var(--line)').attr('stroke-dasharray', '2 5'));
      g.append('line').attr('x1', x(0)).attr('x2', x(0)).attr('y1', 0).attr('y2', H).style('stroke', 'var(--ink)').attr('opacity', 0.35);
      g.append('g').attr('class', 'axis').attr('transform', `translate(0,${H + 6})`).call(d3.axisBottom(x).tickValues([-1, -0.5, 0, 0.5, 1]).tickFormat(v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1)).tickSize(0).tickPadding(6)).select('.domain').remove();
      o.rows.forEach((d, i) => {
        const cy = i * RH + RH / 2, last = d.all;
        if (last) g.append('line').attr('x1', -42).attr('x2', w).attr('y1', i * RH).attr('y2', i * RH).style('stroke', 'var(--line)');
        g.append('text').attr('class', 'lbl').attr('x', -10).attr('y', cy + 4).attr('text-anchor', 'end').style('font-weight', 700).style('fill', d.color || 'var(--ink)').text(d.label);
        if (d.a != null && d.b != null) g.append('line').attr('x1', x(d.a)).attr('x2', x(d.b)).attr('y1', cy).attr('y2', cy).attr('stroke', o.bColor).attr('stroke-width', 5).attr('stroke-linecap', 'round').attr('opacity', 0.3);
        const dot = (v, c, fill, lowSide) => { if (v == null) return;
          g.append('circle').attr('cx', x(v)).attr('cy', cy).attr('r', 7).attr('fill', fill).attr('stroke', c).attr('stroke-width', 2.8);
          g.append('text').attr('class', 'lbl').attr('x', x(v) + (lowSide ? -12 : 12)).attr('y', cy + 4).attr('text-anchor', lowSide ? 'end' : 'start').style('font', '700 12px var(--font)').style('fill', c).call(halo).text(rTxt(v)); };
        const aLow = d.b == null || (d.a != null && d.a <= d.b);
        dot(d.a, o.aColor, '#fff', aLow); dot(d.b, o.bColor, o.bColor, !aLow);
        g.append('rect').attr('x', -42).attr('width', w + 42).attr('y', i * RH).attr('height', RH).attr('fill', 'transparent')
          .on('mousemove', ev => tip.show(`<b>${d.label}</b>` + row(o.aColor, `${o.aName}: <b>${rTxt(d.a)}</b> · ${rWord(d.a)}`) + row(o.bColor, `${o.bName}: <b>${rTxt(d.b)}</b> · ${rWord(d.b)}`), ev)).on('mouseleave', tip.hide);
      });
    });
  }

  const Cobj = { q3oct, year, withLegend, barsLegend, gradient, vals, P, T, D, fmt, f1, f2, tip, row, chart, strands, kpis, story, combo, bars, lines, stack, heat, hbars, donut, scatter, mini, rColor, rTxt, teamName, redraws, rlollipop, rlines, rdumbbell, rWord };
  strands();
  return Cobj;
}

const pages = {};
/* Dashboards 1 and 2 share one data block (DATA.complaints) and one drawing routine:
   mode 'complaints' = Customer Complaints page, mode 'fiber' = Fiber Cuts page. Each page draws only its own cards. */
function complaintsCore(C, mode) {
const FIB = mode === 'fiber';
(function () {
  const { D, T, fmt, f2, rTxt, rColor, tip, row } = C;
  const K = D.kpis;

  const MC = D.monthly, last = D.labels.length - 1, span = `${D.labels[0]}–${D.labels[last]} 2026`;
  const cutsVs = K.cuts_py ? KPI.delta(K.cuts, K.cuts_py, { pct: true, good: 'down', vs: `2025 (${fmt(K.cuts_py)})` }) : null;
  // outage minutes per month (sum of the durations of all OFC cuts) -> average per month + the month-by-month line
  const outMins = ((D.scatter && D.scatter.points) || []).map(p => p.minutes);
  const outAvg = outMins.length && outMins.every(v => v != null) ? outMins.reduce((a, b) => a + b, 0) / outMins.length : null;
  /* Oct-26 cards (same three on every Complaints & Fiber page): Oct value, Q3 average, Q3 -> Oct and YoY badge */
  C.kpis(KPI.octCards(DATA));


  const sl = D.site_link;
  const lift = (sl[1].per100 / sl[0].per100 - 1) * 100;
  /* sites on a cut section, latest month (Nov): plain complaint counts (no per-100 rate) */
  const MN3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  /* Fiber Cuts page: OFC cuts of the latest month by network type (FTTS / Metro / LH) */
  const NTL = D.ofc && D.ofc.net_last && D.ofc.net_last.total ? D.ofc.net_last : null, NTT = NTL ? NTL.types.slice().sort((a, b) => b.cuts - a.cuts) : [];
  /* complaints run to Oct, OFC cuts to Nov: the month charts run to the last OFC month */
  const OM = D.ofc && D.ofc.labels && D.ofc.labels.length > D.labels.length ? D.ofc : { labels: D.labels, cuts: D.monthly.cuts, cuts25: D.monthly.cuts25 }, OL = OM.labels;
  /* complaints to the last complaint month (Nov) when the data has it (block cx); a month with no ticket at all is "no data" */
  const CX = D.cx && D.cx.labels && D.cx.labels.length > D.labels.length ? D.cx : null;
  const cxv = (a, i) => (a && i < a.length && a[i] > 0 ? a[i] : null);
  const lastOf = a => { for (let i = (a || []).length - 1; i >= 0; i--) if (a[i] != null && a[i] > 0) return i; return -1; };
  const sgn = v => (v > 0 ? '+' : '') + v.toFixed(1) + '%';
  if (FIB) {
    /* story of the Fiber Cuts page: latest month, year to date vs 2025, peak month, minutes per cut, effect on customers */
    const cu = OM.cuts || [], c25 = OM.cuts25 || [], li = lastOf(cu), M = OL[li], P = OL[li - 1];
    const ytd = d3.sum(cu.slice(0, li + 1)), ytd25 = d3.sum(c25.slice(0, li + 1));
    const om = D.ofc && D.ofc.outage && D.ofc.outage[li] != null ? D.ofc.outage[li] : null;
    const pk = cu.indexOf(d3.max(cu.slice(0, li + 1)));
    const st = [
      { c: T.cuts, t: `<b>${fmt(cu[li])}</b> OFC cuts in ${M}` + (li > 0 && cu[li - 1] ? ` · ${sgn((cu[li] / cu[li - 1] - 1) * 100)} vs ${P}` : '') },
      ytd25 ? { c: '#8896B8', t: `Jan–${M}: <b>${fmt(ytd)}</b> cuts · ${sgn((ytd / ytd25 - 1) * 100)} vs 2025 (${fmt(ytd25)})` } : null,
      { c: '#E11D48', t: `Most cuts in <b>${OL[pk]}</b> (${fmt(cu[pk])})` },
      om != null && cu[li] ? { c: '#7B61FF', t: `${M}: <b>${fmt(Math.round(om / cu[li]))}</b> outage minutes per cut` } : null,
      NTL ? { c: '#14B870', t: `${MN3[NTL.m - 1]}: <b>${NTT[0].net}</b> has the most cuts (${fmt(NTT[0].cuts)} · ${NTL.total ? (100 * NTT[0].cuts / NTL.total).toFixed(0) : 0}%)` } : null,
    ].filter(Boolean);
    C.story(st.length > 4 ? st.filter((_, i) => i !== 2) : st);   /* four lines: the peak month goes when all five are there */
  } else {
    /* story of the Customer Complaints page: latest month, peak month, biggest type, sub-region with the most complaints */
    const cp = CX ? CX.complaints : D.monthly.complaints, CL = CX ? CX.labels : D.labels, li = lastOf(cp), M = CL[li], P = CL[li - 1];
    const ytd = d3.sum(cp.slice(0, li + 1));
    const MX = CX ? CX.mix : D.mix, types = ['Coverage', 'Data speed', 'Call quality'].map(k => ({ k, n: d3.sum((MX && MX[k]) || []) })).sort((a, b) => b.n - a.n);
    const subT = D.subs.map(s => ({ t: 'C' + s.team, n: CX ? d3.sum(CX.subs[s.team] || []) : s.total })).sort((a, b) => b.n - a.n);
    C.story([
      { c: T.complaints, t: `<b>${fmt(cp[li])}</b> complaints in ${M}` + (li > 0 && cp[li - 1] ? ` · ${sgn((cp[li] / cp[li - 1] - 1) * 100)} vs ${P}` : '') },
      { c: '#8896B8', t: `Jan–${M}: <b>${fmt(ytd)}</b> complaints · peak in <b>${K.peak_complaints}</b>` },
      types[0] && types[0].n ? { c: '#3B5BDB', t: `<b>${types[0].k}</b> is the biggest type · ${(100 * types[0].n / (ytd || 1)).toFixed(0)}% of all` } : null,
      subT[0] ? { c: '#2F6BFF', t: `<b>${subT[0].t}</b> has the most complaints (${fmt(subT[0].n)})` } : null,
    ].filter(Boolean));
  }

  // ---- month by month (Customer Complaints page: complaints only)
  if (!FIB) {
    document.getElementById('cap-combo').textContent = `Complaints per month · peak ${K.peak_complaints} (${fmt(K.peak_complaints_n)})`;
    const CL = CX ? CX.labels : D.labels;
    C.withLegend('#combo', [{ key: 'b', label: 'Complaints 2026', color: T.complaints }], hd =>
      C.combo('#combo', { labels: CL, bars: CL.map((_, i) => (CX ? cxv(CX.complaints, i) : (D.gap || []).includes(D.labels[i]) ? null : D.monthly.complaints[i])), line: CL.map(() => 0), noData: false, barsUpTo: CL.length, hideBars: hd.has('b'), hideLine: true,
        barColor: T.complaints, lineColor: T.cuts, barName: 'Complaints 2026', lineName: '', h: 350 }));
  }

  // ---- scatter: OFC cuts vs outage minutes, one dot per month, coloured by quarter
  (() => {
    const host = document.getElementById('scatter'); if (!host || !D.scatter) return;
    if (D.scatter.points.every(p => p.minutes == null)) { host.innerHTML = '<p class="cap">Outage minutes are not in this saved data yet. Run the data load again to refresh it.</p>'; return; }
    const pts = D.scatter.points.filter(p => p.minutes != null).map(p => ({ m: p.m, cuts: p.cuts, minutes: p.minutes, timed: p.timed }));
    /* the OFC log runs past the complaints months (Nov): add those months */
    if (D.ofc && D.ofc.labels) D.ofc.labels.forEach((m, i) => { if (!pts.some(p => p.m === m) && D.ofc.cuts[i] != null && D.ofc.outage && D.ofc.outage[i] != null) pts.push({ m, cuts: D.ofc.cuts[i], minutes: D.ofc.outage[i] }); });
    const MI = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const QS = [{ k: 'Q1', c: '#94A3B8' }, { k: 'Q2', c: '#8B5CF6' }, { k: 'Q3', c: '#F59E0B' }, { k: 'Q4', c: '#E11D48' }];
    pts.forEach(p => { p.q = QS[Math.floor(MI.indexOf(p.m) / 3)] || QS[3]; });
    const qLab = q => ({ Q1: 'Q1 Jan–Mar', Q2: 'Q2 Apr–Jun', Q3: 'Q3 Jul–Sep', Q4: pts.some(p => p.m === 'Dec') ? 'Q4' : 'Q4 ' + (pts.some(p => p.m === 'Nov') ? 'Oct–Nov' : 'Oct') })[q];
    /* least-squares trend over every month shown */
    const n = pts.length, mx = d3.mean(pts, p => p.cuts), my = d3.mean(pts, p => p.minutes);
    const sxx = d3.sum(pts, p => (p.cuts - mx) ** 2), slope = sxx ? d3.sum(pts, p => (p.cuts - mx) * (p.minutes - my)) / sxx : 0, icpt = my - slope * mx;
    const kf = v => (v >= 1000 ? Math.round(v / 1000) + 'K' : String(v));
    const items = QS.filter(q => pts.some(p => p.q === q)).map(q => ({ key: q.k, label: qLab(q.k), color: q.c, type: 'dot' }))
      .concat([{ key: 'f', label: 'Trend', color: '#64748B', type: 'ln' }]);
    C.withLegend('#scatter', items, hd => C.chart('#scatter', { h: 340, m: { t: 18, r: 22, b: 46, l: 58 } }, (g, w, h, svg, anim) => {
      const vis = pts.filter(p => !hd.has(p.q.k));
      const xs = pts.map(p => p.cuts), ys = pts.map(p => p.minutes);
      const x = d3.scaleLinear().domain([d3.min(xs) * 0.93, d3.max(xs) * 1.05]).nice().range([0, w]);
      const y = d3.scaleLinear().domain([0, d3.max(ys) * 1.1]).nice().range([h, 0]);
      y.ticks(5).forEach(t => {
        g.append('line').attr('x1', 0).attr('x2', w).attr('y1', y(t)).attr('y2', y(t)).style('stroke', 'var(--line)').attr('stroke-dasharray', '3 4');
        g.append('text').attr('class', 'axis').attr('x', -8).attr('y', y(t) + 4).attr('text-anchor', 'end').style('font-size', '12px').text(kf(t));
      });
      x.ticks(6).forEach(t => g.append('text').attr('class', 'axis').attr('x', x(t)).attr('y', h + 18).attr('text-anchor', 'middle').style('font-size', '12px').text(fmt(t)));
      g.append('text').attr('class', 'axis').style('font-size', '12px').style('font-weight', 600).attr('x', w / 2).attr('y', h + 40).attr('text-anchor', 'middle').text('OFC cuts in the month');
      g.append('text').attr('class', 'axis').style('font-size', '12px').style('font-weight', 600).attr('transform', `translate(-46,${h / 2}) rotate(-90)`).attr('text-anchor', 'middle').text('Outage minutes');
      if (!hd.has('f')) {
        const [x0, x1] = x.domain(), cy = v => Math.max(0, Math.min(h, y(icpt + slope * v)));
        g.append('line').attr('x1', x(x0)).attr('x2', x(x1)).attr('y1', cy(x0)).attr('y2', cy(x1)).style('stroke', '#64748B').attr('stroke-width', 2.2).attr('stroke-dasharray', '7 6').attr('opacity', 0.8);
      }
      /* month labels: right of the dot, else left / above / below, whichever is free */
      const R = 9, boxes = vis.map(p => ({ x0: x(p.cuts) - R, x1: x(p.cuts) + R, y0: y(p.minutes) - R, y1: y(p.minutes) + R }));
      const hit = (b, c) => b.x0 < c.x1 && b.x1 > c.x0 && b.y0 < c.y1 && b.y1 > c.y0;
      const place = p => { const cx = x(p.cuts), cy = y(p.minutes), tw = p.m.length * 7.2 + 2, th = 13;
        const up = [cx, cy - R - 5, 'middle'], opts = p.q.k === 'Q1' ? [up] : [[cx + R + 4, cy + 4, 'start'], [cx - R - 4, cy + 4, 'end'], up, [cx, cy + R + 14, 'middle']];   /* Q1: month name above the bubble */
        for (const [lx, ly, an] of opts) { const x0 = an === 'start' ? lx : an === 'end' ? lx - tw : lx - tw / 2, b = { x0, x1: x0 + tw, y0: ly - th + 2, y1: ly + 2 };
          if (b.x0 >= -4 && b.x1 <= w + 4 && b.y0 >= -6 && b.y1 <= h && !boxes.some(o => hit(b, o))) { boxes.push(b); return [lx, ly, an]; } }
        if (p.q.k === 'Q1') boxes.push({ x0: cx - tw / 2, x1: cx + tw / 2, y0: cy - R - 5 - th + 2, y1: cy - R - 3 });
        return opts[0]; };
      const P = g.selectAll('g.sp').data(vis).join('g').attr('class', 'sp').attr('transform', p => `translate(${x(p.cuts)},${y(p.minutes)})`).style('cursor', 'pointer');
      P.append('circle').attr('r', anim ? 0 : R).attr('fill', p => p.q.c).style('stroke', 'var(--card)').attr('stroke-width', 2)
        .call(s => { if (anim) s.transition().delay((d, i) => 150 + i * 50).duration(450).attr('r', R); });
      [...vis.filter(p => p.q.k === 'Q1'), ...vis.filter(p => p.q.k !== 'Q1')].forEach(p => { p.lp = place(p); });   /* Q1 first: labels above */
      g.selectAll('text.sl').data(vis).join('text').attr('class', 'sl').attr('x', p => p.lp[0]).attr('y', p => p.lp[1]).attr('text-anchor', p => p.lp[2])
        .style('font', '700 12px var(--body)').style('fill', p => p.q.c).style('paint-order', 'stroke').style('stroke', 'var(--card)').style('stroke-width', 3).attr('pointer-events', 'none').text(p => p.m);
      P.on('mouseenter', function () { d3.select(this).select('circle').attr('r', R + 3); })
        .on('mousemove', (ev, d) => tip.show(`<b>${d.m} 2026</b> · ${d.q.k}` + row(T.cuts, `OFC cuts: <b>${fmt(d.cuts)}</b>`) + row(d.q.c, `Outage minutes: <b>${fmt(d.minutes)}</b>`)
          + row('#8896B8', `Per cut: <b>${fmt(Math.round(d.minutes / d.cuts))}</b> min`) + (d.timed != null && d.timed < d.cuts ? row('#8896B8', `Duration recorded for ${fmt(d.timed)} of ${fmt(d.cuts)} cuts`) : ''), ev))
        .on('mouseleave', function () { d3.select(this).select('circle').attr('r', R); tip.hide(); });
    }));
  })();

  // ---- NEW card: outage minutes per month (sum of all OFC-cut durations), month on month
  (() => {
    const host = document.getElementById('scatter'), sec = host && host.closest('section'), pts = D.scatter && D.scatter.points;
    if (document.getElementById('outyoy')) return;   /* the Fiber Cuts page has the 2025 vs 2026 outage chart instead */
    if (!sec || !pts || !pts.length || document.getElementById('outmom')) return;
    const wrap = document.createElement('section'); wrap.className = 'grid';
    wrap.innerHTML = '<article class="card c12"><div class="head"><div><h2 id="outmom-h"></h2><p class="cap">Sum of the outage minutes of all OFC cuts, month by month</p></div></div><div class="chart" id="outmom"></div></article>';
    sec.after(wrap);
    if (pts.every(p => p.minutes == null)) { document.getElementById('outmom').innerHTML = '<p class="cap">Outage minutes are not in this saved data yet. Run the data load again to refresh it.</p>'; return; }
    document.getElementById('outmom-h').textContent = 'Total outage minutes in each month';
    const ext = OL.length > D.labels.length && D.ofc && D.ofc.outage;   /* OFC log runs to Nov */
    C.lines('#outmom', { labels: ext ? OL : pts.map(p => p.m), h: 320, zero: true,
      series: [{ name: 'Outage minutes', values: ext ? D.ofc.outage : pts.map(p => p.minutes), color: T.complaints, w: 3.6, dot: 5 }] });
  })();

  // ---- mini multiples
  const host = document.getElementById('minis');
  /* sub-region cuts to the last OFC month (Nov); complaints bars stop at Oct */
  const subCuts = s => (OL.length > D.labels.length && D.ofc && (D.ofc.subs_rm || D.ofc.subs) ? (D.ofc.subs_rm || D.ofc.subs)[s.team] : (s.cuts_rm || s.cuts));
  /* Customer Complaints page: complaint bars only · Fiber Cuts page: OFC cut bars only, to the last OFC month */
  const subCx = s => (CX ? CX.subs[s.team] || [] : s.complaints);
  host.innerHTML = D.subs.map(s => {
    const n = FIB ? `${fmt(subCuts(s).reduce((a, b) => a + (b || 0), 0))} OFC cuts` : `${fmt(CX ? subCx(s).reduce((a, b) => a + (b || 0), 0) : s.total)} complaints`;
    return `<div class="mini"><div class="t"><b>C${s.team}</b></div>
      <div class="chart" id="mini-${s.team}"></div>
      <div class="nums"><span>${n}</span></div></div>`;
  }).join('');
  if (FIB) {
    C.withLegend('#minis', [{ key: 'b', label: 'OFC cuts 2026', color: T.complaints }], hd =>
      D.subs.forEach(s => { const v = subCuts(s), lb = v.length > D.labels.length ? OL : D.labels;
        C.mini('#mini-' + s.team, { labels: lb, bars: lb.map((_, i) => (v[i] == null ? null : v[i])), line: lb.map(() => 0), barName: 'OFC cuts', hideBars: hd.has('b'), hideLine: true }); }));
  } else {
    const CL = CX ? CX.labels : D.labels;
    C.withLegend('#minis', [{ key: 'b', label: 'Complaints 2026', color: T.complaints }], hd =>
      D.subs.forEach(s => C.mini('#mini-' + s.team, { labels: CL, bars: CL.map((_, i) => (CX ? cxv(CX.subs[s.team], i) : i < s.complaints.length ? s.complaints[i] : null)), line: CL.map(() => 0), hideBars: hd.has('b'), hideLine: true })));
  }

  if (FIB) {
    // ---- year on year
    // a half-finished month would look like a collapse, so it is left out of the line
    const pad = a => a.concat(Array(12 - a.length).fill(null));
    const pm = D.yoy.partial_month;
    const y26 = pm ? D.yoy.y2026.slice(0, pm - 1) : D.yoy.y2026;
    if (pm) document.getElementById('cap-yoy').textContent = `OFC cuts per month · ${D.yoy.labels[pm - 1]} 2026 still running, not shown`;
    /* only the months 2026 has so far (Jan–Nov): no empty Dec at the end */
    const yn = Math.max(1, lastOf(y26) + 1), yl = D.yoy.labels.slice(0, yn);
    const ys = [{ name: '2025', color: '#9AA7C2', values: D.yoy.y2025.slice(0, yn), w: 2.6 }, { name: '2026', color: T.cuts, values: y26.slice(0, yn), w: 3.4 }];
    C.withLegend('#yoy', ys.map(s => ({ key: s.name, label: s.name, color: s.color, type: 'ln' })), hd =>
      C.lines('#yoy', { labels: yl, zero: true, h: 290, series: ys.filter(s => !hd.has(s.name)) }));

    // ---- outage minutes (sum of the durations of all OFC cuts), month by month: 2025 vs 2026
    (() => {
      const host = document.getElementById('outyoy'); if (!host) return;
      const N = (DATA.drivers && DATA.drivers.net) || {};
      const o26 = D.ofc && D.ofc.outage && D.ofc.outage.length > (N.outage26 || []).length ? D.ofc.outage : N.outage26;
      const o25 = (D.ofc && D.ofc.outage25) || N.outage25;
      if (!o25 || !o26) { host.innerHTML = '<p class="cap">Outage minutes are not in this saved data yet. Run the data load again to refresh it.</p>'; return; }
      const MI = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const on = Math.max(1, lastOf(o26.slice(0, 12)) + 1);   /* Jan to the last 2026 month: no empty Dec */
      const sr = [{ name: '2025', color: '#9AA7C2', values: o25.slice(0, on), w: 2.8 },
        { name: '2026', color: T.cuts, values: o26.slice(0, on), w: 3.4 }];
      C.withLegend('#outyoy', sr.map(x => ({ key: x.name, label: x.name, color: x.color, type: 'ln' })), hd =>
        C.lines('#outyoy', { labels: (N.labels || MI).slice(0, on), h: 330, zero: true, yfmt: v => fmt(v) + ' min', lfmt: v => fmt(v), pair: true, left: 84, noLabels: true, series: sr.filter(x => !hd.has(x.name)) }));
    })();

    // ---- OFC cuts of the latest month (Nov) by network type: count, share and average restoration time
    (() => {
      const host = document.getElementById('nettype'); if (!host) return;
      if (!NTL) { host.innerHTML = '<p class="cap">Cuts by network type are not in this saved data yet. Run the data load again to refresh it.</p>'; return; }
      const NM = MN3[NTL.m - 1], ty = NTL.types, NC = { FTTS: T.cuts, Metro: '#3B5BDB', LH: '#8B5CF6' };
      const cap = host.closest('.card').querySelector('.cap');
      if (cap) cap.textContent = `OFC cuts in ${NM} 2026 · ${fmt(NTL.total)} in all`;
      C.barsLegend('#nettype', { h: 300, inside: true, labels: ty.map(t => t.net), values: ty.map(t => t.cuts),
        colors: ty.map(t => NC[t.net] || '#64748B'), yfmt: v => fmt(v), vfmt: v => fmt(v),
        tip: i => `<b>${ty[i].net} · ${NM} 2026</b><br><b>${fmt(ty[i].cuts)}</b> OFC cuts (${NTL.total ? (100 * ty[i].cuts / NTL.total).toFixed(1) : 0}% of all)`
          + (ty[i].avg_h != null ? `<br>Average restoration: <b>${ty[i].avg_h.toFixed(1)} h</b>` : '') });
    })();
    [['#scatter', `Jan–${OL[OL.length - 1]} 2026`], ['#minis', '2026'], ['#yoy', '2025 · 2026'], ['#outyoy', '2025 · 2026']].forEach(([s, t]) => C.year(s, t));
  } else {
    // ---- complaint type mix
    const keys = ['Coverage', 'Data speed', 'Call quality'];
    const cols = ['#F0147F', '#3B5BDB', '#F9A8D4'];
    C.withLegend('#mix', keys.map((k, i) => ({ key: k, label: k, color: cols[i] })), hd => {
      const ks = keys.filter(k => !hd.has(k));
      C.stack('#mix', { labels: CX ? CX.labels : D.labels, keys: ks, colors: ks.map(k => cols[keys.indexOf(k)]), data: CX ? CX.mix : D.mix, h: 300 });
    });
    [['#combo', '2026'], ['#minis', '2026'], ['#mix', '2026']].forEach(([s, t]) => C.year(s, t));
  }
})();
}
pages.complaints = C => complaintsCore(C, 'complaints');
pages.fiber = C => complaintsCore(C, 'fiber');
/* FOPs team / Sub-region switch in the top-right corner of a card head; mode kept per chart id in window.__grpMode */
function grpToggle(sel, onChange) {
  const host = document.querySelector(sel), head = host && host.closest('.card') && host.closest('.card').querySelector('.head');
  if (!head) return;
  const id = host.id, M = window.__grpMode = window.__grpMode || {};
  if (!M[id]) M[id] = 'fops';
  const seg = document.createElement('div'); seg.className = 'seg gt'; seg.setAttribute('role', 'group');
  seg.innerHTML = [['fops', 'FOPs'], ['geo', 'Sub-region']].map(([k, l]) => `<button type="button" data-g="${k}"${M[id] === k ? ' class="on"' : ''}>${l}</button>`).join('');
  head.appendChild(seg);
  seg.onclick = e => { const b = e.target.closest('button'); if (!b || M[id] === b.dataset.g) return; M[id] = b.dataset.g;
    seg.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); onChange(M[id]); if (typeof retitle === 'function') retitle(); };
  return M[id];
}

pages.fops = function (C) {
/* Dashboard 2 - RCTO Central overview, routing team FOPs C1 to C6 */
(function () {
  let { D } = C; const { T, fmt, f1, tip, row } = C;
  let K = D.kpis;
  const teamCol = T.teams;
  const names = D.teams.map(t => 'C' + t);
  /* complaints to the last complaint month (Nov) when the data has it */
  { const X = (DATA.complaints || {}).cx;
    if (X && X.labels && X.labels.length > D.labels.length && X.fops) {
      const mx = D.teams.map(t => (X.fops[t] || []).map(v => v || 0));
      const gm = X.subs ? D.teams.map(t => (X.subs[t] || []).map(v => v || 0)) : null;
      D = Object.assign({}, D, { labels: X.labels, matrix: mx, geo_matrix: gm, monthly_total: X.complaints, team_total: mx.map(r => r.reduce((a, b) => a + b, 0)) });
      const tt = D.team_total, all = tt.reduce((a, b) => a + b, 0), ti = tt.indexOf(Math.max(...tt));
      K = Object.assign({}, K, { top_team: D.teams[ti], top_team_share: all ? tt[ti] / all * 100 : K.top_team_share });
    } }

  // month-on-month % for the top-right corner of the first card (last month vs the month before; complaints exist for 2026 only)
  const mt = D.monthly_total, ml = mt.length - 1, md = ml > 0 ? KPI.delta(mt[ml], mt[ml - 1], { pct: true, good: 'down' }) : null;
  const mom = md ? { t: md.t.replace(/[−+]/g, '') + ' MoM', tone: 'ink', title: `${D.labels[ml]} vs ${D.labels[ml - 1]}: ${fmt(mt[ml])} vs ${fmt(mt[ml - 1])} complaints` } : null;
  // top-right corner = only the % change vs the Q3 (Jul-Sep) monthly average
  // Complaints going DOWN = positive impact = GREEN, complaints going UP = negative impact = RED
  const GOOD = '#12A15F', BAD = '#E0245E';
  const q3i = ['Jul', 'Aug', 'Sep'].map(m => D.labels.indexOf(m)), oi = D.labels.indexOf('Oct');
  const q3ok = q3i.every(i => i >= 0) && oi >= 0;
  const q3avg = q3ok ? q3i.reduce((a, i) => a + mt[i], 0) / 3 : null;
  const vsQ3 = (x, what) => { if (!q3ok || !q3avg) return null; const d = 100 * (x - q3avg) / q3avg; return { t: `<i class="trq">Q3</i> <span style="color:${d < 0 ? GOOD : BAD}">${d < 0 ? '▼ -' : '▲'}</span> ${Math.abs(d).toFixed(1)}%`, tone: 'ink', title: `${what} vs Q3 (Jul–Sep) monthly average of ${fmt(q3avg)}` }; };
  C.kpis(KPI.octCards(DATA));
  const topCity = D.cities[0];
  C.story([
    { c: teamCol[K.top_team - 1], t: `<b>C${K.top_team}</b> handles <b>${f1(K.top_team_share)}%</b> of complaints` },
    { c: T.complaints, t: `Busiest month: <b>${K.top_month}</b> · ${fmt(K.top_month_n)}` },
    { c: T.cuts, t: `<b>${topCity.city}</b> alone: ${fmt(topCity.n)}` },
    { c: T.ls, t: `Peak hour: <b>${String(d3.maxIndex(d3.range(24).map(h => d3.sum(D.weekday_hour, r => r[h])))).padStart(2, '0')}:00</b>` },
  ]);

  // ---- donut + legend, heat: team x month · FOPs team (routing team) or sub-region (Central I..VI), switch top right
  const GEOM = D.geo_matrix && D.geo_matrix.length === names.length ? D.geo_matrix : null;
  const MX = g => (g === 'geo' && GEOM ? GEOM : D.matrix), GN = g => (g === 'geo' && GEOM ? 'Sub-region ' : '');
  const drawShare = g => {
    const tt = MX(g).map(r => r.reduce((a, b) => a + (b || 0), 0)), tot = tt.reduce((a, b) => a + b, 0) || 1;
    C.withLegend('#donut', names.map((n, i) => ({ key: n, label: `${n} ${f1(tt[i] / tot * 100)}%`, color: teamCol[i] })), hd => {
      const ix = names.map((_, i) => i).filter(i => !hd.has(names[i]));
      C.donut('#donut', { values: ix.map(i => tt[i]), labels: ix.map(i => names[i]), colors: ix.map(i => teamCol[i]), h: 250 });
    });
  };
  const drawHeat = g => C.heat('#heat', {
    values: MX(g), rowLabels: names, rowColors: teamCol, colLabels: D.labels, cellH: 46, left: 34, topPad: 28,
    tip: (r, c, v) => `<b>${GN(g)}${names[r]} · ${D.labels[c]}</b><br>${fmt(v)} complaints`,
  });
  if (GEOM) { drawShare(grpToggle('#donut', drawShare)); drawHeat(grpToggle('#heat', drawHeat)); }
  else { if (window.__grpMode) { delete window.__grpMode.donut; delete window.__grpMode.heat; } drawShare('fops'); drawHeat('fops'); }

  C.gradient('#heat', 'Fewer', 'More complaints', T.complaints);

  // ---- lines by team
  const ts = D.teams.map((t, i) => ({ name: 'C' + t, color: teamCol[i], values: D.matrix[i], w: 2.8 }));
  C.withLegend('#lines', ts.map(s => ({ key: s.name, label: s.name, color: s.color, type: 'ln' })), hd =>
    C.lines('#lines', { labels: D.labels, h: 320, endLabels: true, zero: true, series: ts.filter(s => !hd.has(s.name)) }));

  // ---- complaint type mix per team (100% bars): the latest month only (Nov); older data without it: Jan–latest total
  const cats = D.cats, cc = ['#F0147F', '#3B5BDB', '#F9A8D4'];
  const TML = D.team_mix_m && D.team_mix_m.mix && D.team_mix_m.mix.length ? D.team_mix_m : null;
  const MIXES = [TML ? TML.mix[TML.mix.length - 1] : D.team_mix], MLAB = [TML ? TML.labels[TML.labels.length - 1] : ''], TMM = false;
  const drawMix = hd => C.chart('#mixbar', { h: 300, m: { t: 6, r: 8, b: 26, l: 34 } }, (g, w, h, svg, anim) => {
    const y = d3.scaleBand().domain(d3.range(6)).range([0, h]).padding(0.28);
    const yi = d3.scaleBand().domain(d3.range(MIXES.length)).range([0, y.bandwidth()]).padding(0.12);
    const x = d3.scaleLinear().domain([0, 1]).range([0, w]);
    g.append('g').attr('class', 'axis').attr('transform', `translate(0,${h + 4})`)
      .call(d3.axisBottom(x).tickValues([0, .25, .5, .75, 1]).tickFormat(d3.format('.0%')).tickSize(0).tickPadding(6)).select('.domain').remove();
    g.append('g').selectAll('text').data(names).join('text').attr('class', 'lbl').attr('x', TMM ? -40 : -8).attr('text-anchor', 'end')
      .attr('y', (d, i) => y(i) + y.bandwidth() / 2 + 4).style('fill', (d, i) => teamCol[i]).text(d => d);
    MIXES.forEach((MX, j) => MX.forEach((m, i) => {
      const y0 = y(i) + yi(j), bh = yi.bandwidth();
      if (TMM) g.append('text').attr('class', 'lbl').attr('x', -8).attr('y', y0 + bh / 2 + 4).attr('text-anchor', 'end')
        .style('fill', j ? 'var(--ink)' : 'var(--muted)').style('font-weight', j ? 800 : 600).text(MLAB[j]);
      const total = d3.sum(cats.filter(k => !hd.has(k)), k => m[k]) || 1;
      let acc = 0;
      cats.forEach((k, ki) => {
        if (hd.has(k)) return;
        const v = m[k] / total, x0 = acc; acc += v;
        g.append('rect').attr('x', x(x0)).attr('width', Math.max(0, x(v) - 2)).attr('y', y0).attr('height', bh).attr('rx', 5)
          .attr('fill', cc[ki]).attr('opacity', TMM && !j ? 0.6 : 1)
          .on('mousemove', ev => tip.show(`<b>${names[i]} · ${k}${MLAB[j] ? ' · ' + MLAB[j] + ' 2026' : ''}</b><br>${fmt(m[k])} (${f1(v * 100)}%)`, ev)).on('mouseleave', tip.hide);
        if (v > 0.12) g.append('text').attr('class', 'lbl').attr('pointer-events', 'none').attr('x', x(x0) + x(v) / 2 - 1).attr('y', y0 + bh / 2 + 4)
          .attr('text-anchor', 'middle').style('fill', ki === 2 ? T.ink : '#fff').text(Math.round(v * 100) + '%');
      });
    }));
  });
  C.withLegend('#mixbar', cats.map((k, i) => ({ key: k, label: k, color: cc[i] })), drawMix);

  // ---- top cities
  /* top cities: the latest month only (Oct) */
  const cityItems = (D.cities_last || D.cities).map(c => ({ label: c.city, v: c.n, team: c.team, color: teamCol[c.team - 1], tip: `<b>${c.city}</b> · ${fmt(c.n)}<br>mostly C${c.team}` }));
  C.withLegend('#cities', names.map((n, i) => ({ key: String(i + 1), label: n, color: teamCol[i] })), hd =>
    C.hbars('#cities', { left: 118, rowH: 32, inside: true, items: cityItems.filter(c => !hd.has(String(c.team))) }));

  // ---- when complaints arrive: day parts, hour curve, weekday bars -- the latest month only (Oct), all of its complaints
  const wh = D.weekday_hour_last || D.weekday_hour;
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
  C.bars('#weekbars', { h: 190, inside: true, labels: D.weekdays, values: byDay, colors: byDay.map((v, i) => (i === topD ? T.complaints : '#F4A6CF')),
    vfmt: fmt, yfmt: fmt, tip: i => `<b>${D.weekdays[i]}</b><br>${fmt(byDay[i])} complaints · ${f1(byDay[i] / allN * 100)}%` });
  [['#donut', '2026'], ['#heat', '2026'], ['#lines', '2026'], ['#mixbar', '2026'], ['#cities', '2026'], ['#hourarea', '2026'], ['#weekbars', '2026']].forEach(([s, t]) => C.year(s, t));
})();

};
pages.drivers = function (C) {
/* Dashboard 3 - FOPs complaints vs availability, load shedding and fiber cuts */
(function () {
  const { D, T, fmt, f1, f2, tip, row, rColor, rTxt } = C;
  const teamCol = T.teams;
  const state = { basis: 'fops' };
  const cur = () => D[state.basis];
  const K = D.kpis;

  /* ------------------------------------------------ hero + story */
  ['rtable', 'ntable', 'cutscatter'].forEach(id => { const el = document.getElementById(id), cd = el && el.closest('.card'); if (cd) cd.remove(); });
  ['bubble'].forEach(id => { const el = document.getElementById(id), cd = el && el.closest('.card'); if (cd) { cd.classList.remove('c4', 'c5', 'c7', 'c8'); cd.classList.add('c12'); } });
  { const nb = document.getElementById('nbadge'); if (nb) nb.remove(); }
  const NET = D.net;
  // Customer Complaints card: total + month-by-month line; MoM = latest month vs the month before (a fall = green, a rise = red)
  const CC = D.fops.central.complaints, ccL = CC.length - 1;
  const ytdm = a => { const v = (a || []).slice(0, D.labels.indexOf('Oct') + 1).filter(x => x != null); return v.length ? v.reduce((t, x) => t + x, 0) / v.length : null; };
  const oi = D.labels.indexOf('Oct'), q3m = a => { const v = [6, 7, 8].map(i => (a || [])[i]).filter(x => x != null); return v.length ? v.reduce((t, x) => t + x, 0) / v.length : null; };
  C.kpis([
    ...KPI.octCards(DATA),   /* the Scorecard cards (load shedding is one of them) */
  ]);
  function renderStory() {
    const c = cur().central;
    const ab = D.avail_buckets, lb = D.ls_buckets;
    C.story([
      { c: T.avail, t: `Availability under 95%: <b>${f1(ab[0].per100)}</b> complaints per 100 site-months · at 99%+: <b>${f1(ab[ab.length - 1].per100)}</b> · Jan–Oct 2026` },
      { c: T.ls, t: `Load shedding ${lb[lb.length - 1].label}: <b>${f1(lb[lb.length - 1].per100)}</b> per 100 site-months · ${lb[0].label}: <b>${f1(lb[0].per100)}</b> · Jan–Oct 2026` },
    ]);
  }

  /* ------------------------------------------------ sparkline matrix */
  const ROWS = [
    { key: 'complaints', name: 'Complaints', unit: 'per month', color: T.complaints, kind: 'bars', f: v => fmt(v) },
    { key: 'avail', name: 'Availability', unit: 'cell, %', color: T.avail, kind: 'line', f: v => f2(v) + '%' },
    { key: 'ls', name: 'Load shedding', unit: 'hours', color: T.ls, kind: 'line', f: v => f1(v) + ' h' },
    { key: 'cuts', name: 'OFC cuts', unit: 'per month', color: T.cuts, kind: 'line', f: v => fmt(v) },
  ];
  const mHost = document.getElementById('matrix');
  let html = '<div></div>' + [1, 2, 3, 4, 5, 6].map(t =>
    `<div class="colh"><i style="background:${teamCol[t - 1]}"></i>C${t}</div>`).join('');
  ROWS.forEach(r => {
    html += `<div class="rowh" data-r="${r.key}"><b><i style="background:${r.color}"></i>${r.name}</b><span>${r.unit}</span></div>`;
    for (let t = 1; t <= 6; t++) html += `<div class="cell" data-r="${r.key}" data-t="${t}"><div class="val"></div><div class="mo"></div><div class="chart"></div></div>`;
  });
  mHost.innerHTML = html;

  let cells = [];
  const n = D.labels.length;
  function setHover(i) {
    cells.forEach(c => c.set(i));
  }
  function drawMatrix() {
    cells = [];
    const teams = cur().teams;
    ROWS.forEach(r => {
      const all = teams.flatMap(t => t[r.key]).filter(v => v != null);
      let lo = r.kind === 'bars' ? 0 : d3.min(all), hi = d3.max(all);
      if (r.kind === 'line') { const pad = (hi - lo) * 0.12 || 1; lo -= pad; hi += pad; }
      teams.forEach(t => {
        const cell = mHost.querySelector(`.cell[data-r="${r.key}"][data-t="${t.team}"]`);
        const host = cell.querySelector('.chart');
        const vals = t[r.key];
        host.innerHTML = '';
        const w = Math.max(100, host.clientWidth || 140), h = 78;
        const svg = d3.select(host).append('svg').attr('width', w).attr('height', h + 14);
        const g = svg.append('g');
        const x = d3.scaleBand().domain(d3.range(n)).range([0, w]).padding(r.kind === 'bars' ? 0.22 : 0);
        const y = d3.scaleLinear().domain([lo, hi * (r.kind === 'bars' ? 1.04 : 1)]).range([h, 8]);
        const cx = i => x(i) + x.bandwidth() / 2;
        let dot;
        if (r.kind === 'bars') {
          g.selectAll('rect').data(vals).join('rect').attr('x', (d, i) => x(i)).attr('width', x.bandwidth()).attr('y', d => y(d)).attr('height', d => h - y(d))
            .attr('rx', 2.5).attr('fill', r.color).attr('opacity', 0.78);
        } else {
          const xs = d3.scalePoint().domain(d3.range(n)).range([4, w - 4]);
          const ln = d3.line().defined(d => d != null).x((d, i) => xs(i)).y(d => y(d)).curve(d3.curveMonotoneX);
          const ar = d3.area().defined(d => d != null).x((d, i) => xs(i)).y0(h).y1(d => y(d)).curve(d3.curveMonotoneX);
          g.append('path').attr('d', ar(vals)).attr('fill', r.color).attr('opacity', 0.10);
          g.append('path').attr('d', ln(vals)).attr('fill', 'none').attr('stroke', r.color).attr('stroke-width', 2.4).attr('stroke-linecap', 'round');
          dot = g.append('circle').attr('r', 4).attr('fill', '#fff').attr('stroke', r.color).attr('stroke-width', 2.4);
          x.posX = i => xs(i);
        }
        const posX = r.kind === 'bars' ? cx : x.posX;
        const guide = g.append('line').attr('y1', 0).attr('y2', h).style('stroke', 'var(--ink)').attr('stroke-dasharray', '2 3').attr('opacity', 0);
        const hl = r.kind === 'bars' ? g.append('rect').attr('rx', 2.5).style('fill', 'var(--ink)').attr('opacity', 0) : null;
        if (r.key === 'cuts') {
          const ax = svg.append('g').attr('class', 'axis');
          [0, n - 1].forEach(i => ax.append('text').attr('x', posX(i)).attr('text-anchor', i ? 'end' : 'start').attr('y', h + 12).style('font-size', '10.5px').text(D.labels[i]));
        }
        const valEl = cell.querySelector('.val'), moEl = cell.querySelector('.mo');
        const set = (i) => {
          const idx = i == null ? n - 1 : i;
          const v = vals[idx];
          valEl.textContent = v == null ? '–' : r.f(v);
          valEl.style.color = r.color;
          moEl.textContent = D.labels[idx];
          guide.attr('opacity', i == null ? 0 : 0.35).attr('x1', posX(idx)).attr('x2', posX(idx));
          if (dot) dot.attr('cx', posX(idx)).attr('cy', v == null ? -20 : y(v));
          if (hl) hl.attr('opacity', i == null ? 0 : 0.18).attr('x', x(idx)).attr('width', x.bandwidth()).attr('y', y(v)).attr('height', h - y(v));
        };
        cells.push({ set });
        set(null);
        svg.append('rect').attr('width', w).attr('height', h + 14).attr('fill', 'transparent')
          .on('mousemove', ev => {
            const [mx] = d3.pointer(ev);
            const i = Math.max(0, Math.min(n - 1, Math.round((mx / w) * (n - 1) - (r.kind === 'bars' ? 0 : 0))));
            setHover(i);
          })
          .on('mouseleave', () => setHover(null));
      });
    });
  }
  C.redraws.push(drawMatrix);
  C.withLegend('#matrix', ROWS.map(r => ({ key: r.key, label: r.name, color: r.color })), hd => {
    mHost.querySelectorAll('[data-r]').forEach(el => { el.style.display = hd.has(el.dataset.r) ? 'none' : ''; });
    drawMatrix();
  });

  /* ------------------------------------------------ correlation table */
  function renderR() {
    const d = cur(), cats = d.teams.map(t => 'C' + t.team).concat('All');
    const ser = [{ key: 'a', name: 'Availability', color: T.avail, values: d.teams.map(t => t.r_avail).concat(d.central.r_avail) },
      { key: 'l', name: 'Load shedding', color: T.ls, values: d.teams.map(t => t.r_ls).concat(d.central.r_ls) },
      { key: 'c', name: 'Fiber cuts', color: T.cuts, values: d.teams.map(t => t.r_cuts).concat(d.central.r_cuts) }];
    C.withLegend('#rtable', ser.map(x => ({ key: x.key, label: x.name, color: x.color, type: 'ln' })), hd =>
      C.rlines('#rtable', { cats, h: 400, sepLast: true, series: ser.map(x => ({ ...x, hidden: hd.has(x.key) })) }));
  }

  /* ------------------------------------------------ story: more load shedding -> lower availability -> more complaints
     one bar per load-shedding band (site-months, Jan–Oct 2026): bars = complaints per 100 site-months, line = average availability */
  const LSS = (D.ls_story || []).filter(b => b.site_months);
  const bubble = C.chart('#bubble', { h: 350, m: { t: 34, r: 64, b: 58, l: 58 } }, (g, w, h, svg, anim) => {
    if (!LSS.length) return;
    const x = d3.scaleBand().domain(LSS.map(b => b.label)).range([0, w]).padding(0.36);
    const yc = d3.scaleLinear().domain([0, d3.max(LSS, b => b.per100) * 1.28]).nice().range([h, 0]);
    const av = LSS.map(b => b.avail), ya = d3.scaleLinear().domain([Math.floor(d3.min(av) - 0.8), Math.ceil(d3.max(av) + 0.4)]).range([h, 0]);
    g.append('g').attr('class', 'axis gridline').call(d3.axisLeft(yc).ticks(5).tickSize(-w).tickPadding(8)).select('.domain').remove();
    g.append('g').attr('class', 'axis').attr('transform', `translate(${w},0)`).call(d3.axisRight(ya).ticks(5).tickSize(0).tickPadding(8).tickFormat(d => d + '%')).select('.domain').remove();
    g.append('g').attr('class', 'axis').attr('transform', `translate(0,${h})`).call(d3.axisBottom(x).tickSize(0).tickPadding(10)).select('.domain').remove();
    g.append('text').attr('class', 'axis').style('fill', '#66739A').style('font-size', '11.5px').attr('x', w / 2).attr('y', h + 44).attr('text-anchor', 'middle').text('Load shedding per site, hours a day');
    g.append('text').attr('class', 'axis').style('fill', T.complaints).style('font-size', '11.5px').attr('transform', `translate(-44,${h / 2}) rotate(-90)`).attr('text-anchor', 'middle').text('Complaints per 100 site-months');
    g.append('text').attr('class', 'axis').style('fill', T.avail).style('font-size', '11.5px').attr('transform', `translate(${w + 52},${h / 2}) rotate(90)`).attr('text-anchor', 'middle').text('Average cell availability');
    const shadeB = d3.interpolateRgb('#F9A8D4', T.complaints);
    g.selectAll('rect.lsb').data(LSS).join('rect').attr('class', 'lsb').attr('x', b => x(b.label)).attr('width', x.bandwidth()).attr('rx', 6)
      .attr('fill', (b, i) => shadeB(LSS.length > 1 ? i / (LSS.length - 1) : 1))
      .attr('y', anim ? h : b => yc(b.per100)).attr('height', anim ? 0 : b => h - yc(b.per100))
      .call(s => { if (anim) s.transition().delay((b, i) => 100 + i * 80).duration(600).attr('y', b => yc(b.per100)).attr('height', b => h - yc(b.per100)); })
      .on('mousemove', (ev, b) => tip.show(`<b>Load shedding ${b.label}</b> · avg ${f1(b.ls)} h/day` + row(T.avail, `Availability: <b>${f2(b.avail)}%</b> · ${f1(b.low_avail_pct)}% of site-months below 95%`)
        + row(T.complaints, `Complaints: <b>${f1(b.per100)}</b> per 100 site-months (${fmt(b.complaints)} in ${fmt(b.site_months)} site-months)`), ev))
      .on('mouseleave', tip.hide);
    g.selectAll('text.lsv').data(LSS).join('text').attr('class', 'lsv').attr('x', b => x(b.label) + x.bandwidth() / 2).attr('y', b => yc(b.per100) - 7)
      .attr('text-anchor', 'middle').style('fill', 'var(--ink)').style('font', '800 12.5px var(--font)').text(b => f1(b.per100));
    const cx = b => x(b.label) + x.bandwidth() / 2;
    g.append('path').datum(LSS).attr('fill', 'none').attr('stroke', T.avail).attr('stroke-width', 3)
      .attr('d', d3.line().x(cx).y(b => ya(b.avail)).curve(d3.curveMonotoneX));
    g.selectAll('circle.lsa').data(LSS).join('circle').attr('class', 'lsa').attr('cx', cx).attr('cy', b => ya(b.avail)).attr('r', 5)
      .attr('fill', T.avail).attr('stroke', '#fff').attr('stroke-width', 1.6);
    g.selectAll('text.lsat').data(LSS).join('text').attr('class', 'lsat').attr('x', cx).attr('y', b => ya(b.avail) - 11).attr('text-anchor', 'middle')
      .style('fill', T.avail).style('font', '800 11.5px var(--font)').style('paint-order', 'stroke').style('stroke', 'var(--card)').style('stroke-width', 3).text(b => f2(b.avail) + '%');
  });
  /* one line under the chart that reads the story from the first band to the last */
  if (LSS.length > 1) {
    const a = LSS[0], z = LSS[LSS.length - 1], host = document.getElementById('bubble');
    if (host && !document.getElementById('ls-story-line')) host.insertAdjacentHTML('afterend', `<p class="ls-story" id="ls-story-line">Load shedding <b>${z.label}</b> (avg ${f1(z.ls)} h/day): availability <b>${f2(z.avail)}%</b>, <b>${f1(z.low_avail_pct)}%</b> of site-months below 95%, <b>${f1(z.per100)}</b> complaints per 100 site-months · <b>${a.label}</b>: ${f2(a.avail)}%, ${f1(a.low_avail_pct)}%, <b>${f1(a.per100)}</b>.</p>`);
  }

  /* plain complaint counts: Jan..latest month total, or the latest month only (switch on each card); the site count is in the tooltip */
  const AT = D.attr, shadeP = d3.interpolateRgb('#F9A8D4', T.complaints);
  const ALAST = AT.last_label || 'Nov', AFIRST = AT.first_label || 'Jan', AM = window.__attrMode = window.__attrMode || {};
  window.__attrPer = { last: `${ALAST} 2026`, ytd: `${AFIRST}–${ALAST} 2026` };
  const aval = (r, id) => (AM[id] === 'last' ? (r.last || 0) : r.complaints);
  const attrSeg = (sel, draw) => {
    const host = document.querySelector(sel), card = host && host.closest('.card'), head = card && card.querySelector('.head');
    if (!head) return;
    const id = host.id; if (!AM[id]) AM[id] = 'ytd';
    const cap = card.querySelector('.head .cap'), capTxt = () => (AM[id] === 'last' ? `Complaints in ${ALAST} 2026` : `Complaints, ${AFIRST}–${ALAST} 2026 total`);
    if (cap) cap.textContent = capTxt();
    let seg = head.querySelector('.seg.gt');
    if (!seg) { seg = document.createElement('div'); seg.className = 'seg gt'; seg.setAttribute('role', 'group'); head.appendChild(seg); }
    seg.innerHTML = [['ytd', `${AFIRST}–${ALAST}`], ['last', ALAST]].map(([k, l]) => `<button type="button" data-a="${k}"${AM[id] === k ? ' class="on"' : ''}>${l}</button>`).join('');
    seg.onclick = e => { const bt = e.target.closest('button'); if (!bt || AM[id] === bt.dataset.a) return; AM[id] = bt.dataset.a;
      seg.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === bt)); if (cap) cap.textContent = capTxt(); draw(); if (typeof retitle === 'function') retitle(); };
    draw();
  };

  /* ------------------------------------------------ site-level evidence */
  const ab = D.avail_buckets, lb = D.ls_buckets;
  const shade = (rgb, k, nn) => d3.interpolateRgb('#F9A8D4', rgb)(1 - k / Math.max(1, nn - 1));
  /* the 'x vs y per 100' badges under these two charts were removed */
  ['av-badge', 'ls-badge'].forEach(id => { const el = document.getElementById(id); if (el) el.remove(); });
  /* plain complaint counts in each band (Jan..latest month total, or the latest month), switch on the card */
  const bandBars = (sel, B, lab, colOf, what) => attrSeg(sel, () => {
    const id = sel.slice(1), L = AM[id] === 'last';
    C.barsLegend(sel, { h: 270, labels: B.map(lab), values: B.map(b => (L ? (b.last || 0) : b.complaints)), colors: B.map(colOf), yfmt: d3.format(',.0f'), vfmt: d3.format(',.0f'),
      tip: i => `<b>${lab(B[i])} ${what}</b><br>${AFIRST}–${ALAST} 2026: <b>${fmt(B[i].complaints)}</b> complaints<br>${ALAST} 2026: <b>${fmt(B[i].last || 0)}</b> complaints · ${fmt(B[i].last_n || 0)} sites` });
  });
  bandBars('#avbars', ab, b => b.label + '%', (b, i) => shade(T.complaints, i, ab.length), 'availability');
  bandBars('#lsbars', lb, b => b.label, (b, i) => d3.interpolateRgb('#D9D0FF', T.ls)(i / (lb.length - 1)), 'load shedding');

  const G = D.grid;
  attrSeg('#grid2d', () => {
    const L = AM.grid2d === 'last', cv = c => (L ? (c.cl != null ? c.cl : null) : (c.c != null ? c.c : null));
    const gmax = d3.max(G.cells.flat().map(cv).filter(v => v != null)) || 1;
    C.heat('#grid2d', {
      values: G.cells.map(r => r.map(cv)), rowLabels: G.rows.map(r => r + '%'), colLabels: G.cols, left: 52, topPad: 26, cellH: 54, rx: 8,
      cellFmt: v => fmt(v), scale: d3.scaleSequential(d3.interpolateRgb('#FFE9F4', T.complaints)).domain([0, gmax]),
      tip: (r, c, v) => { const x = G.cells[r][c]; return `<b>${G.rows[r]}% availability · ${G.cols[c]} LS</b><br>${AFIRST}–${ALAST} 2026: <b>${fmt(x.c || 0)}</b> complaints<br>${ALAST} 2026: <b>${fmt(x.cl || 0)}</b> complaints · ${fmt(x.nl || 0)} sites`; },
    });
  });
  C.gradient('#grid2d', 'Fewer', 'More complaints', T.complaints);

  /* ------------------------------------------------ explorer: one measure, six teams */
  const MEAS = { avail: { yf: v => d3.format('.1f')(v) + '%' }, ls: { yf: v => d3.format('.1f')(v) + ' h' }, cuts: { yf: fmt }, complaints: { yf: fmt } };
  let meas = 'avail';
  function drawExplorer() {
    /* OFC cuts run to Nov (the other measures to Oct) */
    const CXD = (DATA.complaints || {}).cx, cxs = CXD && (state.basis === 'geo' ? CXD.subs : CXD.fops);
    const OF = meas === 'complaints' ? (CXD && { labels: CXD.labels, subs: cxs }) : (DATA.complaints || {}).ofc;
    const oc = (meas === 'cuts' || meas === 'complaints') && OF && OF.labels && OF.labels.length > D.labels.length && OF.subs;
    const ts = cur().teams.map(t => ({ name: 'C' + t.team, color: teamCol[t.team - 1], values: oc && OF.subs[t.team] ? OF.subs[t.team] : t[meas], w: 2.8 }));
    const mh = document.getElementById('mline'), mh2 = mh && mh.closest('.card') && mh.closest('.card').querySelector('.head h2');
    if (mh2) mh2.textContent = mh2.textContent.replace(/Jan–(Oct|Nov)/, oc ? 'Jan–' + OF.labels[OF.labels.length - 1] : 'Jan–' + D.labels[D.labels.length - 1]);
    C.withLegend('#mline', ts.map(s => ({ key: s.name, label: s.name, color: s.color, type: 'ln' })), hd =>
      C.lines('#mline', { labels: oc ? OF.labels : D.labels, h: 330, zero: meas === 'cuts' || meas === 'complaints', yfmt: MEAS[meas].yf, series: ts.filter(s => !hd.has(s.name)) }));
  }
  document.querySelectorAll('#mseg button').forEach(b => b.addEventListener('click', () => {
    meas = b.dataset.m;
    document.querySelectorAll('#mseg button').forEach(x => x.classList.toggle('on', x === b));
    drawExplorer();
  }));

  /* ------------------------------------------------ toggle */
  function renderAll() {
    renderStory(); drawMatrix(); bubble(); drawExplorer();
    const cap = document.querySelector('#matrix').closest('.card').querySelector('.cap');
    cap.textContent = state.basis === 'fops' ? 'One column per FOPs team · same scale across teams' : 'One column per site region · same scale across regions';
  }
  document.querySelectorAll('#basis button').forEach(b => b.addEventListener('click', () => {
    state.basis = b.dataset.b;
    document.querySelectorAll('#basis button').forEach(x => x.classList.toggle('on', x === b));
    renderAll();
  }));
  renderAll();
  /* ------------------------------------------------ network stats: 2025 vs 2026 */
  const N = D.net, Y25 = '#8896B8';
  const yoy = (sel, k25, k26, color, yf, lf) => {
    /* Jan to the last 2026 month with data (Jan–Nov): no empty Dec at the end */
    let n = N[k26].length; while (n > 1 && N[k26][n - 1] == null) n--;
    const sr = [{ name: '2025', color: Y25, values: N[k25].slice(0, n), w: 2.8 },
      { name: '2026', color, values: N[k26].slice(0, n), w: 3.4 }];
    C.withLegend(sel, sr.map(x => ({ key: x.name, label: x.name, color: x.color, type: 'ln' })), hd =>
      C.lines(sel, { labels: N.labels.slice(0, n), h: 330, yfmt: yf, lfmt: lf, pair: true, noLabels: true, series: sr.filter(x => !hd.has(x.name)) }));
  };
  /* value labels: same rounding as the tooltip, without the unit (the axis shows it) */
  yoy('#availyoy', 'avail25', 'avail26', T.avail, v => f2(v) + '%', v => f2(v));
  yoy('#lsyoy', 'ls25', 'ls26', T.ls, v => f2(v) + ' h', v => f2(v));
  /* outage minutes (sum of the durations of all OFC cuts), month by month: 2025 vs 2026 */
  (() => {
    const host = document.getElementById('outyoy');
    if (!host) return;
    if (!N.outage25 || !N.outage26) { host.innerHTML = '<p class="cap">Outage minutes are not in this saved data yet. Run the data load again to refresh it.</p>'; return; }
    const sr = [{ name: '2025', color: Y25, values: N.outage25, w: 2.8 },
      { name: '2026', color: T.cuts, values: N.outage26.concat(Array(12 - N.outage26.length).fill(null)), w: 3.4 }];
    C.withLegend('#outyoy', sr.map(x => ({ key: x.name, label: x.name, color: x.color, type: 'ln' })), hd =>
      C.lines('#outyoy', { labels: N.labels, h: 330, zero: true, yfmt: v => fmt(v) + ' min', lfmt: v => fmt(v), pair: true, left: 84, noLabels: true, series: sr.filter(x => !hd.has(x.name)) }));
  })();

  /* ------------------------------------------------ cuts vs network stat, both years */
  let nm = 'avail';
  function drawCutScatter() {
    const mk = (ys, cs, yr, color) => cs.map((c, i) => (ys[i] == null ? null : { x: c, y: ys[i], m: N.labels[i], yr, color, label: '' })).filter(Boolean);
    const p25 = mk(N[nm + '25'], N.cuts25, '2025', Y25), p26 = mk(N[nm + '26'], N.cuts26, '2026', T.cuts);
    const fit = ps => { const mx = d3.mean(ps, p => p.x), my = d3.mean(ps, p => p.y); const m = d3.sum(ps, p => (p.x - mx) * (p.y - my)) / d3.sum(ps, p => (p.x - mx) ** 2); return { m, b: my - m * mx }; };
    const all = p25.concat(p26), lo = d3.min(all, p => p.y), hi = d3.max(all, p => p.y), pad = (hi - lo) * 0.15;
    const unit = nm === 'avail' ? v => f2(v) + '%' : v => f1(v) + ' h';
    C.withLegend('#cutscatter', [{ key: '2025', label: '2025 months', color: Y25, type: 'dot' }, { key: '2026', label: '2026 months', color: T.cuts, type: 'dot' }], hd => {
      C.scatter('#cutscatter', { h: 340, r: 9, allPoints: all, points: all.filter(p => !hd.has(p.yr)), color: T.cuts,
        xTitle: 'OFC cuts in the month', yTitle: nm === 'avail' ? 'Cell availability %' : 'Load shedding, h/day', yDomain: [lo - pad, hi + pad],
        fits: [hd.has('2025') ? null : { ...fit(p25), color: Y25 }, hd.has('2026') ? null : { ...fit(p26), color: T.cuts }].filter(Boolean),
        tip: d => `<b>${d.m} ${d.yr}</b>` + row(T.cuts, `OFC cuts: <b>${fmt(d.x)}</b>`) + row(nm === 'avail' ? T.avail : T.ls, `${nm === 'avail' ? 'Availability' : 'Load shedding'}: <b>${unit(d.y)}</b>`) });
    });
  }
  drawCutScatter();
  document.querySelectorAll('#nseg button').forEach(b => b.addEventListener('click', () => {
    nm = b.dataset.m; document.querySelectorAll('#nseg button').forEach(x => x.classList.toggle('on', x === b)); drawCutScatter(); drawNT();
  }));
  function drawNT() {
    if (!document.getElementById('ntable')) return;   /* correlation chart removed from this page */
    const av = nm === 'avail', k25 = av ? 'r_av25' : 'r_ls25', k26 = av ? 'r_av26' : 'r_ls26', c26 = av ? T.avail : T.ls;
    C.rdumbbell('#ntable', { aName: '2025', bName: '2026', aColor: Y25, bColor: c26,
      rows: N.teams.map(t => ({ label: 'C' + t.team, color: teamCol[t.team - 1], a: t[k25], b: t[k26] }))
        .concat({ label: 'All', all: true, a: N.r[nm].y2025, b: N.r[nm].y2026 }) });
  }
  drawNT();

  /* ------------------------------------------------ site attributes (2026 complaints, mapped by site ID) */
  const attrBars = (sel, rows0) => attrSeg(sel, () => {
    const id = sel.slice(1), rows = [...rows0].sort((x, y) => aval(y, id) - aval(x, id) || String(x.label).localeCompare(String(y.label)));
    const tot = d3.sum(rows, r => aval(r, id)) || 1;
    C.barsLegend(sel, { h: 280, labels: rows.map(r => r.label), values: rows.map(r => aval(r, id)),
      colors: rows.map((r, i) => shadeP(1 - i / Math.max(1, rows.length - 1))), yfmt: d3.format(',.0f'), vfmt: d3.format(',.0f'),
      tip: i => `<b>${rows[i].label}</b><br>${AFIRST}–${ALAST} 2026: <b>${fmt(rows[i].complaints)}</b> complaints<br>${ALAST} 2026: <b>${fmt(rows[i].last || 0)}</b> complaints<br>${fmt(rows[i].sites)} sites · ${f1(aval(rows[i], id) / tot * 100)}% of the complaints shown` });
  });
  attrBars('#grpbars', AT.group); attrBars('#bbbars', AT.backup); attrBars('#chrbars', AT.chronic); attrBars('#dgbars', AT.dg);
  attrSeg('#gridrank', () => {
    const top = [...AT.grids].sort((x, y) => aval(y, 'gridrank') - aval(x, 'gridrank') || x.grid.localeCompare(y.grid)).slice(0, 10);
    C.withLegend('#gridrank', [1, 2, 3, 4, 5, 6].map(t => ({ key: String(t), label: 'C' + t, color: teamCol[t - 1] })), hd =>
      C.hbars('#gridrank', { left: 70, rowH: 32, vfmt: v => fmt(v), items: top.filter(g => !hd.has(String(g.team))).map(g => ({
        label: g.grid, v: aval(g, 'gridrank'), color: teamCol[g.team - 1],
        tip: `<b>${g.grid}</b> · C${g.team}<br>${AFIRST}–${ALAST} 2026: <b>${fmt(g.complaints)}</b> complaints<br>${ALAST} 2026: <b>${fmt(g.last || 0)}</b> complaints<br>${fmt(g.sites)} sites · availability ${f2(g.avail)}% · LS ${f1(g.ls)} h` })) }));
  });
  [['#availyoy', 'Jan 2025 – Oct 2026'], ['#lsyoy', 'Jan 2025 – Oct 2026'], ['#outyoy', 'Jan 2025 – Oct 2026'], ['#cutscatter', '2025 and Jan–Oct 2026, by month']].forEach(([s, t]) => C.year(s, t));

  [['#matrix', 'Jan–Oct 2026'], ['#bubble', 'Jan–Oct 2026 · site-months'], ['#mline', 'Jan–Oct 2026'], ].forEach(([s, t]) => C.year(s, t));
})();

};