/* Grid dashboard: click a legend item in a card heading (.legend > span) to hide / show it.
   An item whose text names a series hides that series; otherwise it hides the bars, slices or tiles
   drawn in the item's colour. The chart is redrawn, and the hidden items stay hidden when filters change. */
window.GDL = (function () {
  'use strict';
  var LAST = {}, REDRAW = {}, probe = null, seen = {};
  var ITEMS = '.legend > span';
  function rgb(c) {
    if (c == null || typeof c !== 'string') return null;
    if (seen[c] !== undefined) return seen[c];
    if (!probe) { probe = document.createElement('i'); probe.style.display = 'none'; document.body.appendChild(probe); }
    probe.style.color = ''; probe.style.color = c;
    var m = probe.style.color ? /rgba?\(([^)]+)\)/.exec(getComputedStyle(probe).color) : null;
    return (seen[c] = m ? m[1].split(/[ ,/]+/).slice(0, 3).join(',') : null);
  }
  function sw(it) { var i = it.querySelector('i'); if (!i) return null; var m = /rgba?\(([^)]+)\)/.exec(getComputedStyle(i).backgroundColor); return m ? m[1].split(/[ ,/]+/).slice(0, 3).join(',') : null; }
  var txt = function (it) { return it.textContent.replace(/\s+/g, ' ').trim(); };
  var norm = function (s) { return String(s).replace(/\s+/g, ' ').trim().toLowerCase(); };
  function names(opts) { return (opts.series || []).filter(function (s) { return s && typeof s === 'object' && typeof s.name === 'string'; }).map(function (s) { return s.name; }); }
  function byName(opts, label) {
    var L = norm(label);
    return names(opts).filter(function (n) { var N = norm(n); return N === L || norm(n.replace('Central-', 'C-')) === L; });
  }
  /* single-series charts coloured point by point (distributed bars, treemap) */
  function pointCols(opts) {
    var s = opts.series || [];
    if (s.length !== 1 || !s[0] || !Array.isArray(s[0].data) || !Array.isArray(opts.colors)) return null;
    if (opts.colors.length !== s[0].data.length || opts.colors.length < 2) return null;
    return opts.colors.map(rgb);
  }
  function applies(opts, it) {
    if (byName(opts, txt(it)).length) return true;
    var pc = pointCols(opts), c = sw(it);
    return !!(pc && c && pc.indexOf(c) >= 0);
  }
  function card(el) { return el && el.closest('.card'); }
  /* the off state is kept on the card by item text, so it survives legends that are rebuilt on every filter change */
  function offItems(el) { var c = card(el); if (!c) return []; var mem = c.__gdlOff || {};
    return [].slice.call(c.querySelectorAll(ITEMS)).filter(function (it) { var off = !!mem[txt(it)]; it.classList.toggle('off', off); return off; }); }

  function prep(id, opts, el, redraw) {
    LAST[id] = opts; REDRAW[id] = redraw;
    var off = offItems(el), hide = [];
    if (!off.length) return { opts: opts, hide: hide };
    var o = Object.assign({}, opts), pc = pointCols(opts), cols = [];
    off.forEach(function (it) { var n = byName(opts, txt(it)); if (n.length) hide = hide.concat(n); else { var c = sw(it); if (c) cols.push(c); } });
    if (pc && cols.length) {
      var keep = pc.map(function (c) { return cols.indexOf(c) < 0; });
      var type = (opts.chart && opts.chart.type) || '';
      if (type === 'treemap') {
        o.series = [Object.assign({}, opts.series[0], { data: opts.series[0].data.filter(function (_, i) { return keep[i]; }) })];
        o.colors = opts.colors.filter(function (_, i) { return keep[i]; });
        if (!o.series[0].data.length) o.noData = { text: 'Everything is hidden. Click a legend item to show it again.' };
      } else {
        var ser = [Object.assign({}, opts.series[0], { data: opts.series[0].data.map(function (v, i) { return keep[i] ? v : null; }) })];
        o = safeFmt(o); o.series = ser;
      }
    }
    if (hide.length) { var sr = o.series; o = safeFmt(o); o.series = sr; }
    return { opts: o, hide: hide };
  }
  /* hidden bars become null: every formatter must cope with that */
  function safeFmt(x) {
    if (Array.isArray(x)) return x.map(safeFmt);
    if (!x || typeof x !== 'object' || x.nodeType) return x;
    var o = {};
    Object.keys(x).forEach(function (k) {
      var v = x[k];
      if (k === 'series' || k === 'data') o[k] = v;
      else if (k === 'formatter' && typeof v === 'function') o[k] = function (a) { return a == null ? '' : v.apply(this, arguments); };
      else o[k] = (v && typeof v === 'object' && (Array.isArray(v) || Object.getPrototypeOf(v) === Object.prototype)) ? safeFmt(v) : v;
    });
    return o;
  }
  function done(ch, p) { (p.hide || []).forEach(function (n) { try { ch.hideSeries(n); } catch (e) {} }); }

  document.addEventListener('click', function (ev) {
    var it = ev.target.closest && ev.target.closest(ITEMS); if (!it) return;
    var c = card(it); if (!c) return;
    var ids = Object.keys(LAST).filter(function (id) { var el = document.getElementById(id); return el && c.contains(el); });
    if (!ids.some(function (id) { return applies(LAST[id], it); })) return;   /* a scale or note, not a series */
    var mem = c.__gdlOff = c.__gdlOff || {}; mem[txt(it)] = !mem[txt(it)]; it.classList.toggle('off', mem[txt(it)]);
    ids.forEach(function (id) { if (REDRAW[id]) REDRAW[id](); });
  });
  var st = document.createElement('style');
  st.textContent = '.legend > span{cursor:pointer;user-select:none;border-radius:999px;padding:1px 6px;transition:opacity .15s,background .15s}.legend > span:hover{background:var(--surface2,rgba(0,0,0,.05))}.legend > span.off{opacity:.38;text-decoration:line-through}';
  document.head.appendChild(st);
  return { prep: prep, done: done };
})();
