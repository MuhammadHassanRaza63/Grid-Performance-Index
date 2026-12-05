/* NiceDonut: one donut look for every module, the same as the RCTO FOPs donut
   ("Share of complaints handled by each FOPs team"): rounded segments with a small gap, the number written white inside
   each segment, the segment grows on hover, the total in the centre. Needs d3 (dashboard/js/d3.min.js).

   NiceDonut(el, {
     labels, values, colors,            // one entry per segment
     h: 250,                            // height in px
     total, centerLabel,                // centre: big number (default: sum of values) and the small line under it
     inside: 'pct' | 'value',           // what is written inside a segment (default 'pct')
     minShare: .05,                     // segments smaller than this share get no inside label
     fmt: n => n.toLocaleString(),      // number format
     tip: i => html,                    // tooltip (default: label · value (share%))
     onClick: i => {},                  // segment / legend click
     legend: 'top' | 'bottom' | false,  // legend chips (default 'bottom')
     legendVal: 'pct' | 'value' | 'both' | false,
     legendLayout: 'chips' | 'list'     // 'list' = one row per segment, in order, columns: colour · name · value · %
   }) */
(function () {
  'use strict';
  var css = function (v) { return getComputedStyle(document.documentElement).getPropertyValue(v).trim(); };
  var tipEl = null;
  function tip() {
    if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'nd-tip'; document.body.appendChild(tipEl); }
    return tipEl;
  }
  function showTip(html, ev) {
    var t = tip(); t.innerHTML = html; t.style.opacity = '1';
    var x = ev.clientX + 14, y = ev.clientY + 14;
    if (x + t.offsetWidth > innerWidth - 8) x = ev.clientX - t.offsetWidth - 14;
    if (y + t.offsetHeight > innerHeight - 8) y = ev.clientY - t.offsetHeight - 14;
    t.style.left = x + 'px'; t.style.top = y + 'px';
  }
  function hideTip() { if (tipEl) tipEl.style.opacity = '0'; }

  function style() {
    if (document.getElementById('nd-style')) return;
    var s = document.createElement('style'); s.id = 'nd-style';
    s.textContent =
      '.nd{position:relative}.nd svg{display:block;width:100%;overflow:visible}' +
      '.nd path.seg{cursor:pointer;transition:opacity .15s}' +
      '.nd-lg{display:flex;flex-wrap:wrap;gap:8px 18px;justify-content:center;margin:6px 4px 2px;font-size:12.5px;color:var(--muted,#66739A)}' +
      '.nd-lg.top{margin:0 4px 6px}' +
      '.nd-lg span{display:inline-flex;align-items:center;gap:7px;cursor:pointer;white-space:nowrap}' +
      '.nd-lg span:hover{color:var(--fg,var(--ink,#0F172A))}' +
      '.nd-lg i{width:11px;height:11px;border-radius:3px;flex:none}' +
      '.nd-lg.list{display:grid;grid-template-columns:auto minmax(0,1fr) auto auto;gap:6px 9px;align-items:center;width:max-content;max-width:100%;margin:10px auto 2px}' +
      '.nd-lg.list span{display:contents}.nd-lg.list em{font-style:normal;white-space:nowrap}' +
      '.nd-lg.list b{text-align:right}.nd-lg.list small{font-size:12px;color:var(--muted,#66739A);text-align:right;min-width:34px}' +
      '.nd-lg b{font-weight:700;color:var(--fg,var(--ink,#0F172A))}' +
      '.nd-tip{position:fixed;z-index:9999;pointer-events:none;opacity:0;transition:opacity .12s;padding:8px 11px;border-radius:10px;font-size:12.5px;line-height:1.45;' +
      'background:var(--surface,#fff);color:var(--fg,var(--ink,#0F172A));border:1px solid var(--line,#E5E7EB);box-shadow:0 8px 24px rgba(15,23,42,.16);max-width:280px}';
    document.head.appendChild(s);
  }

  function NiceDonut(el, o) {
    if (!el || !window.d3) return;
    style();
    var d3 = window.d3, values = o.values.map(function (v) { return +v || 0; }), sum = d3.sum(values);
    var fmt = o.fmt || function (n) { return Math.round(n).toLocaleString(); };
    var share = function (i) { return sum ? values[i] / sum : 0; };
    var pctTxt = function (i) { return Math.round(share(i) * 100) + '%'; };
    var H = o.h || 250, ink = css('--fg') || css('--ink') || '#0F172A', muted = css('--muted') || '#66739A';

    function legendHtml() {
      if (o.legend === false) return '';
      if (o.legendLayout === 'list') return '<div class="nd-lg list">' + o.labels.map(function (l, i) {
        return '<span data-i="' + i + '"><i style="background:' + o.colors[i] + '"></i><em>' + l + '</em><b>' + fmt(values[i]) + '</b><small>' + (share(i) * 100).toFixed(0) + '%</small></span>';
      }).join('') + '</div>';
      var lv = o.legendVal === undefined ? 'pct' : o.legendVal;
      return '<div class="nd-lg' + (o.legend === 'top' ? ' top' : '') + '">' + o.labels.map(function (l, i) {
        var v = lv === 'value' ? fmt(values[i]) : lv === 'both' ? fmt(values[i]) + ' · ' + (share(i) * 100).toFixed(1) + '%' : lv ? (share(i) * 100).toFixed(1) + '%' : '';
        return '<span data-i="' + i + '"><i style="background:' + o.colors[i] + '"></i>' + l + (v ? ' <b>' + v + '</b>' : '') + '</span>';
      }).join('') + '</div>';
    }

    function render(animate) {
      var w = Math.max(160, el.clientWidth || 300);
      el.innerHTML = '';
      el.classList.add('nd');
      if (o.legend === 'top') el.insertAdjacentHTML('beforeend', legendHtml());
      var svg = d3.select(el).append('svg').attr('width', w).attr('height', H).attr('viewBox', '0 0 ' + w + ' ' + H);
      var r = Math.min(w, H) / 2 - 8, g = svg.append('g').attr('transform', 'translate(' + w / 2 + ',' + H / 2 + ')');
      var pie = d3.pie().sort(null).padAngle(sum ? 0.02 : 0)(values.map(function (v) { return v || 0; }));
      var arc = d3.arc().innerRadius(r * 0.64).outerRadius(r).cornerRadius(7);
      var arcH = d3.arc().innerRadius(r * 0.62).outerRadius(r + 6).cornerRadius(7);
      if (!sum) g.append('circle').attr('r', r * 0.82).attr('fill', 'none').attr('stroke', css('--line') || '#E5E7EB').attr('stroke-width', r * 0.36);
      var paths = g.selectAll('path.seg').data(pie.filter(function (d) { return d.value > 0; })).join('path').attr('class', 'seg')
        .attr('fill', function (d) { return o.colors[d.index]; }).attr('d', arc);
      if (animate) paths.attr('opacity', 0).transition().delay(function (d, i) { return 80 + i * 80; }).duration(550).attr('opacity', 1);
      g.selectAll('text.pc').data(pie.filter(function (d) { return d.value > 0 && share(d.index) >= (o.minShare === undefined ? 0.05 : o.minShare); })).join('text')
        .attr('class', 'pc').attr('pointer-events', 'none').attr('text-anchor', 'middle').attr('dy', 4)
        .attr('transform', function (d) { return 'translate(' + arc.centroid(d) + ')'; })
        .style('fill', '#fff').style('font-weight', 700).style('font-size', '12.5px')
        .text(function (d) { return o.inside === 'value' ? fmt(d.value) : pctTxt(d.index); });
      paths.on('mousemove', function (ev, d) {
        d3.select(this).attr('d', arcH);
        showTip(o.tip ? o.tip(d.index) : '<b>' + o.labels[d.index] + '</b> · ' + fmt(d.value) + ' (' + (share(d.index) * 100).toFixed(1) + '%)', ev);
      }).on('mouseleave', function () { d3.select(this).attr('d', arc); hideTip(); })
        .on('click', function (ev, d) { hideTip(); if (o.onClick) o.onClick(d.index); });
      var big = Math.max(20, Math.min(32, r * 0.34));
      g.append('text').attr('text-anchor', 'middle').attr('y', o.centerLabel === '' ? big * 0.35 : 4).style('font-weight', 700).style('font-size', big + 'px').style('fill', ink)
        .text(o.total !== undefined ? (typeof o.total === 'number' ? fmt(o.total) : o.total) : fmt(sum));
      if (o.centerLabel !== '') g.append('text').attr('text-anchor', 'middle').attr('y', 4 + Math.max(16, big * 0.7)).style('font-weight', 500).style('font-size', '12.5px').style('fill', muted)
        .text(o.centerLabel || 'total');
      if (o.legend !== 'top') el.insertAdjacentHTML('beforeend', legendHtml());
      el.querySelectorAll('.nd-lg span').forEach(function (s) { s.addEventListener('click', function () { if (o.onClick) o.onClick(+s.dataset.i); }); });
      el.__ndW = w;
    }
    render(o.animate !== false && !el.__nd);
    el.__nd = true;
    if (el.__ndRO) el.__ndRO.disconnect();
    if (window.ResizeObserver) {
      var t = null;
      el.__ndRO = new ResizeObserver(function () {
        if (!el.isConnected) { el.__ndRO.disconnect(); return; }
        if (Math.abs((el.clientWidth || 0) - (el.__ndW || 0)) < 4 || !el.clientWidth) return;
        clearTimeout(t); t = setTimeout(function () { render(false); }, 120);
      });
      el.__ndRO.observe(el);
    }
  }
  window.NiceDonut = NiceDonut;
})();
