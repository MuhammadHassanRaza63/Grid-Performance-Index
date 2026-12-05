/* Readable on every screen (module pages: RCTO, Grid, Cross, Chatbot).
   0. Dashboard pages are drawn at 73% (html.fitz, zoom .73 in site/css/fit.css), the size that fits a laptop screen,
      the same as Chrome zoom 90%. The Chatbot page stays at 100%.
   1. Charts fit in one screen: ApexCharts heights are capped to the visible height of the window (Apex lays the chart out
      again at that height). Hand-drawn SVG charts keep their sizes (several of them draw cells at fixed sizes).
   2. Text is never tiny: ApexCharts font sizes are raised in the chart options (so labels are laid out at the new size),
      and any other text (HTML or SVG) smaller than ~12 px on screen (after the 90%) is raised a little.
   Loaded in <head>, before the chart libraries. */
(function () {
  'use strict';
  var Z = 1;
  if (!/^\/chat(\/|$)/.test(location.pathname)) { document.documentElement.classList.add('fitz'); Z = .73; }
  window.__fitZ = Z;
  /* on-screen size for a text that is e px on screen now and o px at 100%: at least 11.5-12 px, never bigger than at 100%
     (except tiny texts, which go up to 11.5) */
  function target(e, o) { return Math.max(e, Math.min(12, Math.max(o, 11.5))); }

  function topBar() {                                 // height of the sticky / fixed bar at the top of the page
    var h = 0;
    document.querySelectorAll('body > *, body > * > header, header').forEach(function (el) {
      var cs = getComputedStyle(el), r = el.getBoundingClientRect();
      if ((cs.position === 'sticky' || cs.position === 'fixed') && r.top <= 1 && r.height < 220 && r.width > innerWidth * .6) h = Math.max(h, r.bottom);
    });
    return h || 70;
  }

  /* ---------- ApexCharts ---------- */
  function px(v) { var n = parseFloat(v); return isNaN(n) ? null : n; }
  /* ApexCharts reads the mouse in screen pixels, so inside the 90% page it picks the wrong point. Each Apex chart box gets
     zoom 1/Z (it is drawn in screen pixels, the mouse matches again) and its height is set to Z times the asked height,
     so it looks the same as the rest of the page. Fonts inside Apex are therefore at zoom 1. */
  var AZ = 1;
  function up(f) { var e = f * AZ, n = target(e, f); return n - e < .15 ? f : Math.round(n / AZ * 10) / 10; }
  function fonts(o, depth) {
    if (!o || typeof o !== 'object' || depth > 7) return;
    if (Array.isArray(o)) { o.forEach(function (x) { fonts(x, depth + 1); }); return; }
    Object.keys(o).forEach(function (k) {
      var v = o[k];
      if (k === 'fontSize' && (typeof v === 'number' || typeof v === 'string')) { var f = px(v); if (f != null && f > 0) o[k] = up(f) + 'px'; return; }
      if (!v || typeof v !== 'object' || v.nodeType || k === 'series' || k === 'data' || k === 'categories') return;
      if (k === 'labels' && Array.isArray(v)) return;
      fonts(v, depth + 1);
    });
  }
  function dflt(o, path, val) {                       // set o.a.b.c = val when it is not set
    for (var i = 0; i < path.length - 1; i++) { if (o[path[i]] == null || typeof o[path[i]] !== 'object') o[path[i]] = {}; o = o[path[i]]; }
    if (o[path[path.length - 1]] == null) o[path[path.length - 1]] = val;
  }
  function tune(opts) {
    if (!opts || typeof opts !== 'object') return opts;
    try {
      var ch = opts.chart || {}, spark = ch.sparkline && ch.sparkline.enabled;
      if (!spark) {
        dflt(opts, ['xaxis', 'labels', 'style', 'fontSize'], '12px');
        (Array.isArray(opts.yaxis) ? opts.yaxis : [opts.yaxis = opts.yaxis || {}]).forEach(function (y) { if (y) dflt(y, ['labels', 'style', 'fontSize'], '12px'); });
        dflt(opts, ['legend', 'fontSize'], '12.5px');
        dflt(opts, ['dataLabels', 'style', 'fontSize'], '11.5px');
        dflt(opts, ['tooltip', 'style', 'fontSize'], '12.5px');
      }
      fonts(opts, 0);
      // height: never taller than the visible part of the window (horizontal bar lists with many rows keep their height)
      var h = typeof ch.height === 'number' ? ch.height : (typeof ch.height === 'string' && /^\d+(px)?$/.test(ch.height) ? parseFloat(ch.height) : null);
      if (h && Z !== 1 && !opts.__fitH) { h = Math.round(h * Z); ch.height = h; opts.__fitH = 1; }
      if (h && !spark) {
        var cap = Math.max(220, Math.round(innerHeight - topBar() - 110));
        var horiz = opts.plotOptions && opts.plotOptions.bar && opts.plotOptions.bar.horizontal;
        var rows = horiz ? ((opts.xaxis && opts.xaxis.categories) || (opts.labels) || ((opts.series && opts.series[0] && opts.series[0].data) || [])).length : 0;
        if (h > cap && !(horiz && rows * 17 > cap)) ch.height = cap;
      }
    } catch (e) { /* leave the options as they were */ }
    return opts;
  }
  function wrap(A) {
    if (!A || A.__fit) return A;
    var F = class extends A {
      constructor(el, o) { if (Z !== 1 && el && el.style) el.style.zoom = String(1 / Z); super(el, tune(o)); }
      updateOptions(o) { var a = Array.prototype.slice.call(arguments); a[0] = tune(o); return super.updateOptions.apply(this, a); }
    };
    F.__fit = true;
    return F;
  }
  var cur = window.ApexCharts ? wrap(window.ApexCharts) : undefined;
  try {
    Object.defineProperty(window, 'ApexCharts', { configurable: true, get: function () { return cur; }, set: function (v) { cur = wrap(v); } });
  } catch (e) {}

  /* ---------- any other text: at least ~12 px on screen ---------- */
  function scaleOf(svg) {                             // on-screen px per SVG unit (includes the page zoom)
    var vb = svg.viewBox && svg.viewBox.baseVal;
    if (!vb || !vb.width) return Z;
    var r = svg.getBoundingClientRect();
    return r.width ? Math.min(r.width / vb.width, r.height ? r.height / vb.height : 9) : Z;
  }
  function fix(root) {
    if (!root || root.nodeType !== 1 || (root.closest && root.closest('.apexcharts-canvas,.fit-skip,.tip,#tip,.nd-tip,.cmap-tip'))) return;
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), seen = new Set(), n;
    while ((n = w.nextNode())) {
      var el = n.parentElement;
      if (!el || seen.has(el) || !n.textContent.trim()) continue;
      seen.add(el);
      if (el.closest('.apexcharts-canvas,.fit-skip,.tip,#tip,.nd-tip,.cmap-tip,script,style')) continue;
      var f = parseFloat(getComputedStyle(el).fontSize);
      if (!f || f * Z >= 12 && !el.ownerSVGElement) continue;
      var svg = el.ownerSVGElement || (el.tagName === 'svg' ? el : null), k = svg ? scaleOf(svg) : Z, e = f * k;
      if (e >= 12 || e < 4) continue;
      var n = target(e, e / Z);
      if (n - e < .15) continue;
      el.style.setProperty('font-size', (n / k).toFixed(2) + 'px', 'important');   /* beats !important rules too */
    }
  }
  var queue = new Set(), timer = null;
  function flush() { timer = null; var q = Array.from(queue); queue.clear(); q.forEach(function (r) { if (r.isConnected) fix(r); }); }
  function add(r) { queue.add(r); if (!timer) timer = setTimeout(flush, 120); }
  document.addEventListener('DOMContentLoaded', function () {
    add(document.body);
    new MutationObserver(function (ms) {
      ms.forEach(function (m) { m.addedNodes.forEach(function (x) { if (x.nodeType === 1) add(x); else if (x.nodeType === 3 && x.parentElement) add(x.parentElement); }); });
    }).observe(document.body, { childList: true, subtree: true });
    window.addEventListener('resize', function () { add(document.body); });
  });
})();
