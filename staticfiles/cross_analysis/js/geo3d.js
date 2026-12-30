/* 3D Network Map tab: site prisms (height = chosen KPI, colour = cell availability) or hexagon density,
   fiber cut arcs between the two ends of each cut section, load-shedding heat, city / grid / site search.
   deck.gl over a MapLibre base map. Data: window.GEO3D (geo3d_data.js, built by cross_analysis/tools/build_geo3d.py). */
(function () {
  'use strict';
  /* where this file was served from (…/static/cross_analysis/js/), used to fetch any map file that did not arrive */
  const BASE = ((document.currentScript && document.currentScript.src) || '').replace(/js\/geo3d\.js(\?.*)?$/, '');
  const NEED = [['maplibregl', 'vendor/maplibre-gl.js', 'map engine (maplibre-gl.js)'], ['deck', 'vendor/deckgl.min.js', '3D engine (deckgl.min.js)'],
    ['GEO3D', '/cross/data/geo3d_data.js', 'map data (geo3d_data.js)'], ['PAK_GEO', 'js/pak_geo.js', 'Pakistan outline (pak_geo.js)']];
  const missing = () => NEED.filter(([g]) => !window[g]);
  const loadScript = (src, tries) => new Promise((ok, no) => {
    const el = document.createElement('script'); el.src = src + (src.includes('?') ? '&' : '?') + 'r=' + Date.now(); el.async = false;
    el.onload = ok; el.onerror = () => (tries > 1 ? loadScript(src, tries - 1).then(ok, no) : no());
    document.head.appendChild(el);
  });
  let reloading = null;
  function loadMissing() {
    if (!reloading) reloading = (async () => {
      for (const [g, f, name] of missing()) {
        try { await loadScript(f[0] === '/' ? f : BASE + f, 3); } catch (e) { throw name; }
        if (!window[g]) throw name;
      }
    })().finally(() => { reloading = null; });
    return reloading;
  }
  const fmt = d3.format(','), f1 = d3.format(',.1f'), f2 = d3.format(',.2f');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ---------- palette ---------- */
  /* corporate palette: terracotta -> amber -> sand -> sage -> teal (availability, bad -> good); cool tones for fiber links */
  /* one colour per measure: complaints blue, fiber cuts red, repeated violet, outage light orange, MTTR green, LS yellow.
     On the map: complaints, fiber cuts (red rings + links), load shedding. Repeated cuts, outage hrs, MTTR and availability are in the summary panel only. */
  const COL = { cp: '#2563EB', fc: '#DC2626', rfc: '#8B5CF6', out: '#FDBA74', mtr: '#10B981', ls: '#EAB308' };
  const TYPE = { FTTS: '#F97316', Metro: '#FDBA74', LH: '#C2410C' };
  const AV_STOPS = [[94, '#9D4EDD'], [96, '#7B6CF0'], [97.5, '#4F8EF7'], [98.8, '#38B6E8'], [100, '#5EEAD4']];
  const avScale = d3.scaleLinear().domain(AV_STOPS.map(a => a[0])).range(AV_STOPS.map(a => a[1])).interpolate(d3.interpolateLab).clamp(true);
  const rgb = h => { const c = d3.rgb(h); return [c.r, c.g, c.b]; };
  const avRGB = v => (v == null ? [100, 116, 139] : rgb(avScale(v)));
  const HEX_RANGE = ['#DBEAFE', '#93C5FD', '#60A5FA', '#3B82F6', '#1D4ED8', '#1E3A8A'].map(rgb);
  const LS_RANGE = [[255, 249, 196], [255, 238, 140], [255, 222, 89], [252, 200, 45], [240, 174, 20], [214, 142, 8]];
  /* Pakistan only: camera bounds */
  const BOUNDS = { lon: [60.5, 78], lat: [23.4, 37.2], zoom: [5.3, 15] };

  /* ---------- icons (stroke, 24 grid) ---------- */
  const I = (p, w) => `<svg width="${w || 16}" height="${w || 16}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const IC = {
    play: I('<path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none"/>'),
    pause: I('<rect x="6.5" y="5" width="3.6" height="14" rx="1" fill="currentColor" stroke="none"/><rect x="13.9" y="5" width="3.6" height="14" rx="1" fill="currentColor" stroke="none"/>'),
    reset: I('<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/>'),
    tilt: I('<path d="M12 2.8 4 7.3v9.4l8 4.5 8-4.5V7.3z"/><path d="M4 7.3 12 12l8-4.7M12 12v9.2"/>'),
    flat: I('<path d="M9 4 3 6.2v13.8l6-2.2 6 2.2 6-2.2V4l-6 2.2z"/><path d="M9 4v13.8M15 6.2V20"/>'),
    north: I('<circle cx="12" cy="12" r="9.2"/><path d="M12 4.6 14.6 12H9.4z" fill="#E0745C" stroke="none"/><path d="M12 19.4 9.4 12h5.2z" fill="currentColor" fill-opacity=".45" stroke="none"/>', 18),
    search: I('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
    close: I('<path d="M6 6l12 12M18 6 6 18"/>'),
    globe: I('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3z"/>', 18),
    pin: I('<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'),
  };

  const VIEW0 = { longitude: 72.25, latitude: 30.05, zoom: 6.6, pitch: 50, bearing: -12, minZoom: 5.3, maxZoom: 15 };
  const hrs = v => (v >= 100 ? fmt(Math.round(v)) : f1(v)) + ' h';
  const METRIC = {
    all: { n: 'All', btn: 'All · complaints + fiber cuts', short: 'complaints + fiber cuts', agg: 'sum', f: v => fmt(Math.round(v)) },
    cp: { n: 'Complaints', btn: 'Complaints', short: 'complaints', agg: 'sum', f: v => fmt(Math.round(v)) },
    fc: { n: 'Fiber cuts', btn: 'Fiber cuts', short: 'fiber cuts', agg: 'sum', f: v => fmt(Math.round(v)) },
    ls: { n: 'Load shedding', btn: 'LS', short: 'LS hours / day', agg: 'mean', f: v => f2(v) + ' h' },
  };
  /* the value in words, with its unit, for map labels and the top-sites list */
  const SAY = {
    all: v => `${fmt(Math.round(v))} issue${Math.round(v) === 1 ? '' : 's'}`,
    cp: v => `${fmt(Math.round(v))} complaint${Math.round(v) === 1 ? '' : 's'}`,
    fc: v => `${fmt(Math.round(v))} fiber cut${Math.round(v) === 1 ? '' : 's'}`,
    rfc: v => `${fmt(Math.round(v))} repeated cut${Math.round(v) === 1 ? '' : 's'}`,
    out: v => `Outage ${hrs(v)}`,
    mtr: v => `MTTR ${hrs(v)}`,
    ls: v => `LS ${f2(v)} h/day`,
    gap: v => `Availability ${f2(100 - v)}%`,
  };
  const place = s => s.dist || s.grid || s.sub || '';
  const plural = (n, w) => `${fmt(Math.round(n))} ${w}${Math.round(n) === 1 ? '' : 's'}`;
  /* everything about one site, in plain words: used by map labels and the top-sites list */
  const lineA = x => `${plural(x.cp, 'complaint')} · ${x.fc ? plural(x.fc, 'fiber cut') + ' on its links' + (x.rfc ? ` (${fmt(x.rfc)} repeated)` : '') : 'no fiber cut on its links'}`;
  const lineB = x => [x.out != null ? `Outage ${hrs(x.out)}` : '', x.avl != null ? `${f2(x.avl)}% avail` : '', x.mtr != null ? `MTTR ${hrs(x.mtr)}` : ''].filter(Boolean).join(' · ');
  const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];   /* days of the 2026 months */
  /* fiber cuts run to Nov; complaints, availability and LS to Oct (CM = index of their last month) */
  const CMI = () => (GEO && GEO.R && GEO.R.complaints ? GEO.R.complaints.length - 1 : 9);
  const noCp = () => st.m !== 'all' && st.m > CMI();
  const ALL = () => `Jan–${GEO.M[GEO.M.length - 1]}`;
  const outH = (a, i) => (a == null ? null : Math.max(0, 100 - a) / 100 * DAYS[i] * 24);
  const st = { m: 'init', mode: 'bubbles', metric: 'all', on: { cols: true, cp: true, arcs: true, ls: true, dots: false, labels: false, prov: true },
    tot: true, min: 1, types: { FTTS: true, Metro: true, LH: true }, focus: null, play: null, flat: false };
  let deckgl = null, GEO = null, CC = null, VIEW = null;
  const isLight = () => (document.documentElement.getAttribute('data-theme') || '') === 'light';

  const mean = a => { const v = a.filter(x => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
  const sum = a => a.reduce((s, x) => s + (x || 0), 0);
  const per = (arr, agg) => (st.m === 'all' ? agg(arr) : arr[st.m]);
  const perLabel = () => (st.m === 'all' ? ALL() + ' 2026' : GEO.M[st.m] + ' 2026');

  function prep(G) {
    const S = G.sites.map(r => ({ id: r[0], lat: r[1], lon: r[2], grid: r[3], sub: r[4], dist: r[5], cp: r[6], avl: r[7], ls: r[8] }));
    const at = Object.fromEntries(S.map(s => [s.id, s]));
    /* b = null: only one end of the section is a known site, so it counts for that site but has no arc */
    const A = G.arcs.filter(r => at[r[0]] && (!r[1] || at[r[1]])).map(r => ({ a: at[r[0]], b: r[1] ? at[r[1]] : null, type: r[2], n: r[3], h: r[4], sec: r[5], k: r[6] || r[3], bs: r[7] || null, ts: r[8] || null }));
    S.forEach(s => { s.secs = []; });
    A.forEach(x => { x.a.secs.push(x); if (x.b) x.b.secs.push(x); });
    const uniq = k => [...new Set(S.map(s => s[k]).filter(Boolean))].sort();
    /* every register section (drawn or not): fiber totals for Central / a sub-region */
    const Q = (G.secs || []).map(r => ({ a: null, b: null, sec: r[0], ts: r[1] }));
    return { S, A, Q, CE: G.cuts_to || 0, M: G.months, R: G.register, at, dists: uniq('dist'), grids: uniq('grid'), subs: uniq('sub') };
  }
  const inFocus = s => !st.focus || s[st.focus.k] === st.focus.v;
  const secIn = x => !st.focus || inFocus(x.a) || (x.b && inFocus(x.b));
  /* a section's cuts for the current area: whole section; for a sub-region only the cuts the register puts in that sub-region;
     for a city / grid the section when one of its end sites is there */
  /* a section's monthly cuts (n), restore hours (h) and cuts with a Duration (k), counting each cut by its own network type:
     sub = one sub-region only (the register's Sub-Region), only = one type only (else the FTTS / Metro / LH filter) */
  function pick(a, sub, only) {
    if (!a.ts) {                                   /* older data without the type split: whole section by its main type */
      if (only ? a.type !== only : !typeOn(a)) return null;
      if (!sub) return a;
      const y = a.bs && a.bs[sub]; return y ? { n: y[0], h: y[1], k: y[2] } : null;
    }
    const n = GEO.M.map(() => 0), h = n.slice(), k = n.slice(); let any = false;
    for (const t in a.ts) {
      if (only ? t !== only : st.types[t] === false) continue;
      for (const sr in a.ts[t]) {
        if (sub && sr !== sub) continue;
        const y = a.ts[t][sr];
        for (let i = 0; i < n.length; i++) { n[i] += y[0][i] || 0; h[i] += y[1][i] || 0; k[i] += y[2][i] || 0; }
        any = true;
      }
    }
    return any ? { n, h, k } : null;
  }
  /* cached per type filter: used per site and for the whole map */
  const typed = a => { const kk = tkey(); if (a._tk !== kk) { a._tk = kk; a._ty = pick(a, null, null); } return a._ty; };
  /* a section's cuts for the current area: whole section; a sub-region counts only the cuts the register puts there;
     a city / grid takes the section when one of its end sites is there */
  function part(a, only) {
    if (st.focus && st.focus.k === 'sub') return pick(a, st.focus.v, only);
    if (st.focus && !secIn(a)) return null;
    return only ? pick(a, null, only) : typed(a);
  }
  const typeOn = x => st.types[x.type] !== false;
  const tkey = () => Object.keys(TYPE).filter(t => st.types[t] !== false).join();

  /* ---------- values for the period / metric ---------- */
  function siteVals() {
    return GEO.S.map(s => {
      const cp = per(s.cp, sum), avl = per(s.avl, mean), ls = per(s.ls, mean);
      const out = st.m === 'all' ? (s.avl.some(a => a != null) ? sum(s.avl.map(outH)) : null) : outH(s.avl[st.m], st.m);
      /* fiber: every cut on a section that ends at this site; repeated = cuts on sections cut 2+ times in the period */
      /* MTTR = restore hours / cuts that have a Duration (cuts with a blank Duration are not counted as 0 h) */
      let fc = 0, rfc = 0, hr = 0, kd = 0;
      for (const x of s.secs) {
        const p = typed(x); if (!p) continue;
        const n = per(p.n, sum); if (!n) continue;
        fc += n; hr += per(p.h, sum); kd += per(p.k, sum); if (n >= 2) rfc += n;
      }
      const mtr = kd ? hr / kd : null;
      const gap = avl == null ? null : Math.max(0, 100 - avl);
      const val = { all: cp + fc, cp, fc, rfc, out, mtr, ls, gap }[st.metric];
      return { s, cp, avl, ls, out, fc, rfc, hr, kd, mtr, val, f: inFocus(s) };
    });
  }

  /* ---------------------------------------------------------------- page */
  function html() {
    const seg = (id, opts, cur) => `<div class="g3-seg" id="${id}">${opts.map(o => `<button type="button" data-v="${o[0]}"${o[0] === cur ? ' class="on"' : ''}>${o[1]}</button>`).join('')}</div>`;
    const sw = (k, label, c) => `<button type="button" data-l="${k}"><i style="--c:${c}"></i><span>${label}</span></button>`;
    const blk = (title, body, extra) => `<div class="g3-blk"><div class="g3-sub">${title}${extra || ''}</div>${body}</div>`;
    return `<section class="grid"><article class="card c12 g3-card"><div class="g3-shell">
      <aside class="g3-side">
        <div class="g3-title"><span class="g3-logo">${IC.globe}</span><div><b>Network Impact 3D</b><span id="g3-per"></span></div></div>
        <div class="g3-search"><span class="g3-si">${IC.search}</span>
          <input id="g3-q" list="g3-ql" placeholder="City, grid or site ID" autocomplete="off" spellcheck="false">
          <button type="button" id="g3-qx" class="g3-qx" title="Clear" hidden>${IC.close}</button>
          <datalist id="g3-ql">${GEO.dists.map(d => `<option value="${esc(d)}">City / district</option>`).join('')}${GEO.grids.map(g => `<option value="${esc(g)}">Grid</option>`).join('')}${GEO.subs.map(g => `<option value="${esc(g)}">Sub-region</option>`).join('')}</datalist>
        </div>
        <div class="g3-focus" id="g3-focus" hidden></div>
        ${blk('Sub-region', `<div class="g3-chips g3-fly" id="g3-fly"><button type="button" data-s="">Central</button>${GEO.subs.map(x => `<button type="button" data-s="${esc(x)}">${esc(x.replace('Central-', 'C-'))}</button>`).join('')}</div>`)}
        ${blk('View', seg('g3-mode', [['bubbles', 'Bubbles'], ['sites', '3D prisms'], ['hex', 'Hex density']], st.mode))}
        ${blk('Height · size', seg('g3-metric', Object.entries(METRIC).map(([k, m]) => [k, m.btn]), st.metric).replace('class="g3-seg"', 'class="g3-seg g3-seg3"'))}
        ${blk('Layers', `<div class="g3-sw" id="g3-layers">${sw('cols', 'Site symbols', COL.cp)}${sw('arcs', 'Fiber cut links', COL.fc)}${sw('ls', 'Load shedding heat', '#FACC15')}${sw('dots', 'All sites', '#64748B')}${sw('labels', 'Top 5 site labels', '#8B5CF6')}${sw('prov', 'Province borders', '#14B8A6')}</div>`)}
        ${blk('Fiber cuts per section', seg('g3-min', [['1', 'All'], ['2', '2+'], ['5', '5+']], String(st.min))
          + `<div class="g3-chips" id="g3-type">${Object.keys(TYPE).map(t => `<button type="button" data-t="${t}" style="--c:${TYPE[t]}"><i></i>${t}</button>`).join('')}</div>`)}
        ${blk('Top sites by', '<ol class="g3-hot" id="g3-hot"></ol>', ' <em id="g3-hotm"></em>')}
      </aside>

      <div class="g3-wrap">
        <div class="g3-bar g3-top">
          <div class="g3-lgd">
            <div class="g3-lgav" id="g3-lgav"></div><div class="g3-lgav" id="g3-lgavsc" hidden><div class="g3-sub">Colour · cell availability</div>
              <div class="g3-grad"><i style="background:linear-gradient(90deg, ${AV_STOPS.map((x, i) => `${x[1]} ${i / (AV_STOPS.length - 1) * 100}%`).join(',')})"></i>
                <div>${AV_STOPS.map(x => `<span>${x[0] === 100 ? '100%' : x[0] + '%'}</span>`).join('')}</div></div></div>
            <div class="g3-lg2"><span><b class="g3-prism"></b><em id="g3-hlab">Height · complaints</em></span>
              </div>
          </div>
          <div class="g3-cam">
            <button type="button" id="g3-3d" title="Switch to flat 2D view">${IC.flat}</button>
            <button type="button" id="g3-n" title="Face north">${IC.north}</button>
            <button type="button" id="g3-reset" title="Reset view">${IC.reset}</button>
          </div>
        </div>
        <div class="g3-stage"><div class="g3-map" id="g3-map"></div><div class="g3-tot" id="g3-tot"></div></div>
        <div class="g3-bar g3-bot">
          <button type="button" class="g3-play" id="g3-play" title="Play Jan to ${GEO.M[GEO.M.length - 1]}">${IC.play}</button>
          <div class="g3-tl2" id="g3-time"><button type="button" data-m="all">${ALL()}</button>${GEO.M.map((m, i) => `<button type="button" data-m="${i}">${m}</button>`).join('')}</div>
          <div class="g3-off" id="g3-off" hidden>Base map needs internet · data layers still shown</div>
        </div>
      </div>
    </div></article></section>`;
  }

  /* ---------------------------------------------------------------- Pakistan only */
  let PAK = null;
  function pakLayers() {
    const P = window.PAK_GEO; if (!P || !P.country || !P.country.length) return [];
    if (!PAK) {
      const world = [[-179, -84], [179, -84], [179, 84], [-179, 84], [-179, -84]];
      PAK = { mask: [world, ...P.country], outline: P.country, prov: P.provinces.flatMap(p => p.rings.map(r => ({ name: p.name, path: r }))),
        punjab: P.provinces.filter(p => /punjab/i.test(p.name)).flatMap(p => p.rings) };
    }
    const light = isLight();
    const shift = r => r.map(([x, y]) => [x + 0.10, y - 0.16]);
    const L = light ? [
      new deck.SolidPolygonLayer({ id: 'pak-mask', data: [{ polygon: PAK.mask }], getPolygon: d => d.polygon, getFillColor: [233, 242, 224, 246], pickable: false }),
      new deck.SolidPolygonLayer({ id: 'pak-shadow2', data: PAK.outline.map(r => ({ polygon: [shift(shift(r)), r] })), getPolygon: d => d.polygon, getFillColor: [30, 80, 30, 16] }),
      new deck.SolidPolygonLayer({ id: 'pak-shadow', data: PAK.outline.map(r => ({ polygon: [shift(r), r] })), getPolygon: d => d.polygon, getFillColor: [30, 80, 30, 34] }),
      new deck.SolidPolygonLayer({ id: 'pak-land', data: PAK.outline.map(r => ({ polygon: r })), getPolygon: d => d.polygon, getFillColor: [255, 255, 255, 185] }),
      new deck.SolidPolygonLayer({ id: 'punjab', data: PAK.punjab.map(r => ({ polygon: r })), getPolygon: d => d.polygon, getFillColor: [126, 211, 33, 16] }),
    ] : [
      new deck.SolidPolygonLayer({ id: 'pak-mask', data: [{ polygon: PAK.mask }], getPolygon: d => d.polygon, getFillColor: [4, 14, 9, 251], pickable: false }),
      new deck.SolidPolygonLayer({ id: 'punjab', data: PAK.punjab.map(r => ({ polygon: r })), getPolygon: d => d.polygon, getFillColor: [126, 211, 33, 14] }),
    ];
    if (st.on.prov) L.push(new deck.PathLayer({ id: 'prov', data: PAK.prov, getPath: d => d.path, getColor: light ? [71, 85, 105, 150] : [148, 163, 184, 90], getWidth: light ? 1.2 : 1, widthUnits: 'pixels' }));
    L.push(new deck.PathLayer({ id: 'pak-glow', data: PAK.outline, getPath: d => d, getColor: light ? [126, 211, 33, 80] : [126, 211, 33, 55], getWidth: light ? 9 : 7, widthUnits: 'pixels' }));
    L.push(new deck.PathLayer({ id: 'pak-line', data: PAK.outline, getPath: d => d, getColor: light ? [22, 101, 52, 235] : [180, 240, 60, 200], getWidth: light ? 2 : 1.6, widthUnits: 'pixels' }));
    return L;
  }
  const clampView = vs => ({ ...vs, longitude: Math.min(BOUNDS.lon[1], Math.max(BOUNDS.lon[0], vs.longitude)), latitude: Math.min(BOUNDS.lat[1], Math.max(BOUNDS.lat[0], vs.latitude)),
    zoom: Math.min(BOUNDS.zoom[1], Math.max(BOUNDS.zoom[0], vs.zoom)) });

  /* ---------------------------------------------------------------- layers */
  function layers() {
    const v = siteVals(), out = [...pakLayers()];
    const shown = v.filter(x => x.f), dim = st.focus ? v.filter(x => !x.f) : [];
    const vmax = Math.max(1e-6, d3.quantile(shown.map(x => x.val || 0).filter(x => x > 0).sort(d3.ascending), 0.995) || 1);
    const fillOf = x => (st.metric === 'gap' ? avRGB(x.avl) : rgb(COL[st.metric] || COL.cp));

    if (st.on.ls) out.push(new deck.HeatmapLayer({
      id: 'ls', data: shown.filter(x => x.ls > 0), getPosition: x => [x.s.lon, x.s.lat], getWeight: x => x.ls,
      radiusPixels: 50, intensity: 1.1, threshold: 0.05, opacity: 0.35, updateTriggers: { getWeight: [st.m] },
      colorRange: LS_RANGE }));

    if (st.on.dots || dim.length) out.push(new deck.ScatterplotLayer({
      id: 'dots', data: st.on.dots ? v : dim, getPosition: x => [x.s.lon, x.s.lat], getRadius: 450, radiusMinPixels: 1, radiusMaxPixels: 4,
      getFillColor: x => (x.f ? [100, 116, 139, 150] : [100, 116, 139, 60]), pickable: true, updateTriggers: { getFillColor: [st.m, st.focus && st.focus.v] } }));

    if (st.on.arcs) {
      const A = fiber(GEO.A.filter(a => a.b)).A.filter(x => x.n >= st.min);
      const hm = Math.max(1, d3.max(A, x => x.h) || 1);
      const base = { data: A, getSourcePosition: x => [x.a.a.lon, x.a.a.lat], getTargetPosition: x => [x.a.b.lon, x.a.b.lat],
        getHeight: x => 0.35 + Math.min(1, x.h / hm) * 1.2, greatCircle: false, updateTriggers: { getWidth: [st.m, st.min], getHeight: [st.m], getSourceColor: [st.m], getTargetColor: [st.m] } };
      const col = () => rgb(COL.fc);
      const ga = isLight() ? 42 : 55;
      out.push(new deck.ArcLayer({ ...base, id: 'arcs-glow', getSourceColor: x => [...col(x), ga], getTargetColor: x => [...col(x), ga], getWidth: x => 5 + Math.sqrt(x.n) * 3, widthMinPixels: 3 }));
      out.push(new deck.ArcLayer({ ...base, id: 'arcs', pickable: true, autoHighlight: true, highlightColor: [255, 255, 255, 220],
        getSourceColor: x => [...col(x), 215], getTargetColor: x => [...col(x).map(c => Math.min(255, c + 45)), 215], getWidth: x => 1 + Math.sqrt(x.n) * 1.1, widthMinPixels: 1 }));
    }

    /* site symbols: complaints = see-through blue circle, fiber cuts = red ring at the same site (repeated, outage, MTTR, availability: summary panel only) */
    const R = (val, vm) => Math.sqrt(Math.min(1, val / vm)) * (st.focus ? 2600 : 7800) + (st.focus ? 160 : 420);
    const q995 = arr => Math.max(1e-6, d3.quantile(arr.filter(x => x > 0).sort(d3.ascending), 0.995) || 1);
    const trig = [st.m, st.metric, st.focus && st.focus.v, tkey()];
    const keyline = isLight() ? [255, 255, 255, 255] : [244, 247, 250, 200];
    const cpD = shown.filter(x => x.cp > 0).sort((a, b) => b.cp - a.cp);
    if (st.on.cols && st.mode === 'bubbles' && st.metric === 'all') {
      if (!st.on.cp) cpD.length = 0;
      const mc = q995(shown.map(x => x.cp)), mf = q995(shown.map(x => x.fc));
      const fcD = st.on.arcs ? shown.filter(x => x.fc > 0).sort((a, b) => b.fc - a.fc) : [];
      out.push(new deck.ScatterplotLayer({ id: 'bub-cp', data: cpD, getPosition: x => [x.s.lon, x.s.lat], getRadius: x => R(x.cp, mc), radiusUnits: 'meters',
        radiusMinPixels: 2.2, radiusMaxPixels: 36, filled: true, stroked: true, getFillColor: [...rgb(COL.cp), 140],
        getLineColor: [255, 255, 255, 200], lineWidthUnits: 'pixels', getLineWidth: 1, pickable: true, autoHighlight: true, highlightColor: [255, 255, 255, 110],
        transitions: { getRadius: { duration: 600, easing: t => 1 - Math.pow(1 - t, 3) } }, updateTriggers: { getRadius: trig } }));
      out.push(new deck.ScatterplotLayer({ id: 'bub-fc', data: fcD, getPosition: x => [x.s.lon, x.s.lat], getRadius: x => R(x.fc, mf), radiusUnits: 'meters',
        radiusMinPixels: 3.5, radiusMaxPixels: 40, filled: false, stroked: true, getLineColor: [...rgb(COL.fc), 240], lineWidthUnits: 'pixels', getLineWidth: 2.4,
        lineWidthMinPixels: 1.6, pickable: true, autoHighlight: true, highlightColor: [255, 255, 255, 160],
        transitions: { getRadius: { duration: 600, easing: t => 1 - Math.pow(1 - t, 3) } }, updateTriggers: { getRadius: trig } }));
    } else if (st.on.cols && st.mode === 'bubbles') {
      /* one measure: area ~ value, filled in that measure's colour */
      const data = shown.filter(x => x.val > 0).sort((a, b) => b.val - a.val);
      out.push(new deck.ScatterplotLayer({ id: 'bubbles', data, getPosition: x => [x.s.lon, x.s.lat], getRadius: x => R(x.val, vmax), radiusUnits: 'meters',
        radiusMinPixels: 2.2, radiusMaxPixels: 42, filled: true, stroked: true, getFillColor: x => [...fillOf(x), isLight() ? 220 : 205],
        getLineColor: keyline, lineWidthUnits: 'pixels', getLineWidth: 1, lineWidthMinPixels: 0.8,
        pickable: true, autoHighlight: true, highlightColor: [255, 255, 255, 110],
        transitions: { getRadius: { duration: 600, easing: t => 1 - Math.pow(1 - t, 3) } },
        updateTriggers: { getRadius: trig, getFillColor: [st.m, st.metric] } }));
    } else if (st.on.cols && st.mode === 'hex') {
      out.push(new deck.HexagonLayer({
        id: 'hex', data: shown.filter(x => x.val != null), getPosition: x => [x.s.lon, x.s.lat], radius: st.focus ? 1800 : 4200, coverage: 0.86,
        extruded: true, pickable: true, autoHighlight: true, highlightColor: [255, 255, 255, 90], elevationUpperPercentile: 96, upperPercentile: 100,
        getElevationWeight: x => x.val || 0, elevationAggregation: METRIC[st.metric].agg === 'sum' ? 'SUM' : 'MEAN', elevationRange: [0, 38000],
        getColorWeight: x => x.val || 0, colorAggregation: METRIC[st.metric].agg === 'sum' ? 'SUM' : 'MEAN', colorRange: HEX_RANGE,
        material: { ambient: 0.6, diffuse: 0.55, shininess: 60, specularColor: [70, 80, 90] },
        transitions: { elevationScale: 600 }, updateTriggers: { getElevationWeight: [st.m, st.metric, tkey()], getColorWeight: [st.m, st.metric, tkey()] } }));
    } else if (st.on.cols) {
      /* 3D prisms: height = the chosen measure; in All two per site: complaints (blue, west) and fiber cuts (red, east) */
      const prism = (id, data, pos, elev, color) => new deck.ColumnLayer({
        id, data, diskResolution: 6, angle: 30, radius: st.focus ? 700 : 1400, coverage: 1, extruded: true, pickable: true,
        autoHighlight: true, highlightColor: [255, 255, 255, 120], getPosition: pos, getElevation: elev, getFillColor: color, getLineColor: [255, 255, 255, 40],
        material: { ambient: 0.5, diffuse: 0.65, shininess: 70, specularColor: [90, 100, 110] },
        transitions: { getElevation: { duration: 700, easing: t => 1 - Math.pow(1 - t, 3) } }, updateTriggers: { getElevation: trig, getFillColor: [st.m, st.metric] } });
      if (st.metric === 'all') {
        const d = st.focus ? 0.008 : 0.016, mc = q995(shown.map(x => x.cp)), mf = q995(shown.map(x => x.fc));
        if (st.on.arcs) out.push(prism('cols-fc', shown.filter(x => x.fc > 0), x => [x.s.lon + d, x.s.lat], x => Math.min(1, x.fc / mf) * 28000 + 300, [...rgb(COL.fc), 235]));
        if (st.on.cp) out.push(prism('cols-cp', shown.filter(x => x.cp > 0), x => [x.s.lon - d, x.s.lat], x => Math.min(1, x.cp / mc) * 28000 + 300, [...rgb(COL.cp), 200]));
      } else {
        out.push(prism('cols', shown.filter(x => x.val > 0), x => [x.s.lon, x.s.lat], x => Math.min(1, x.val / vmax) * 28000 + 300, x => [...fillOf(x), 240]));
      }
    }

    if (st.on.labels) {
      const top = shown.filter(x => x.val > 0).sort((a, b) => b.val - a.val).slice(0, st.focus ? 6 : 5);
      out.push(new deck.TextLayer({
        id: 'labels', data: top, getPosition: x => [x.s.lon, x.s.lat, st.mode === 'sites' ? Math.min(1, x.val / vmax) * 28000 + 2500 : st.mode === 'hex' ? 9000 : 0],
        /* rank + place, then what the map shows: complaints and fiber cuts */
        getText: (x, { index }) => [`#${index + 1}  ${place(x.s)} · Site ${x.s.id}`, plural(x.cp, 'complaint') + ` · ${plural(x.fc, 'fiber cut')}`].filter(Boolean).join('\n'),
        characterSet: 'auto', lineHeight: 1.25, getSize: 11, sizeUnits: 'pixels', getColor: isLight() ? [15, 23, 42, 235] : [241, 245, 249, 235],
        fontFamily: 'Segoe UI, Inter, Arial, sans-serif', fontWeight: 600, background: true, getBackgroundColor: isLight() ? [255, 255, 255, 120] : [11, 18, 30, 115],
        backgroundPadding: [5, 3, 5, 3], getBorderColor: isLight() ? [30, 58, 138, 45] : [148, 163, 184, 50], getBorderWidth: 1, billboard: true,
        getTextAnchor: 'middle', getAlignmentBaseline: 'bottom',
        getPixelOffset: x => [0, st.mode === 'bubbles' ? -Math.min(48, 8 + Math.sqrt(Math.min(1, x.val / vmax)) * 30) : -12],
        updateTriggers: { getPosition: [st.m, st.metric, st.mode, tkey()], getText: [st.m, st.metric, tkey()], getPixelOffset: [st.mode, st.m, st.metric, tkey()] } }));
    }
    return out;
  }

  function tip(info) {
    const o = info && info.object; if (!o) return null;
    const box = h => ({ html: h, className: 'g3-tip' });
    if (o.a && o.a.a) {
      const x = o.a;
      return box(`<b>${esc(x.sec)}</b><span style="color:${TYPE[x.type] || '#94A3B8'}">${esc(x.type)} link${o.n >= 2 ? ' · repeated' : ''}</span><div>${perLabel()}: <b>${fmt(o.n)}</b> cut${o.n === 1 ? '' : 's'} · MTTR <b>${o.k ? hrs(o.h / o.k) : '–'}</b></div><div class="g3-tm">Site ${esc(x.a.id)} ↔ ${esc(x.b.id)} · ${esc(x.a.dist)}</div>`);
    }
    const kv = (l, v) => `<div class="g3-kv"><span>${l}</span><b>${v}</b></div>`;
    const rows = o => kv('Complaints', fmt(o.cp)) + kv('Fiber cuts on its links', fmt(o.fc)) + kv('Repeated fiber cuts', fmt(o.rfc))
      + kv('Outage hrs', o.out == null ? '–' : hrs(o.out)) + kv('MTTR', o.mtr == null ? '–' : hrs(o.mtr));
    if (o.s) return box(`<b>Site ${esc(o.s.id)}</b><span>${esc(o.s.dist)} · ${esc(o.s.grid)} · ${esc(o.s.sub)} · ${perLabel()}</span>${rows(o)}<div>Availability <b style="color:${avScale(o.avl == null ? 99 : o.avl)}">${o.avl == null ? '–' : f2(o.avl) + '%'}</b> · LS <b>${o.ls == null ? '–' : f2(o.ls)} h</b></div>`);
    if (o.points || o.count != null) {
      const pts = (o.points || []).map(p => p.source || p);
      const t = k => sum(pts.map(p => p[k])), av = mean(pts.map(p => p.avl));
      const F = fiber([...new Set(pts.flatMap(p => (p.s ? p.s.secs : [])))]);
      const agg = { cp: t('cp'), fc: F.cuts, rfc: F.rep, out: pts.some(p => p.out != null) ? t('out') : null, mtr: F.mtr };
      return box(`<b>${fmt(o.count || pts.length)} sites</b><span>${esc([...new Set(pts.map(p => p.s && p.s.dist))].slice(0, 3).join(', '))} · ${perLabel()}</span>${rows(agg)}<div>Avg availability <b>${av == null ? '–' : f2(av) + '%'}</b></div>`);
    }
    return null;
  }

  /* fiber totals over a list of sections, for the period and the type filter: each cut counted once */
  function fiber(secs, only) {
    const A = secs.map(a => { const p = part(a, only); return p && { a, n: per(p.n, sum), h: per(p.h, sum), k: per(p.k, sum) }; }).filter(x => x && x.n > 0);
    const R = A.filter(x => x.n >= 2), hours = sum(A.map(x => x.h)), kd = sum(A.map(x => x.k));
    return { A, R, cuts: sum(A.map(x => x.n)), rep: sum(R.map(x => x.n)), hours, kd, mtr: kd ? hours / kd : null };
  }

  /* register totals (every cut, with or without a site location) for the period, Central or one sub-region; null for other focus kinds */
  function reg(t) {
    const R = GEO.R && GEO.R.cuts_sub; if (!R || (st.focus && st.focus.k !== 'sub')) return null;
    const subs = st.focus ? [st.focus.v] : Object.keys(R), ts = t ? [t] : Object.keys(TYPE).filter(x => st.types[x] !== false);
    const c = subs.flatMap(s => ts.map(x => (R[s] || {})[x]).filter(Boolean));
    const n = sum(c.map(y => per(y[0], sum))), h = sum(c.map(y => per(y[1], sum))), k = sum(c.map(y => per(y[2], sum)));
    return { cuts: n, hours: h, kd: k, mtr: k ? h / k : null };
  }
  /* fiber totals for cards and summary: sections from the map, cut counts and MTTR from the register */
  const fibR = () => (st.focus && st.focus.k !== 'sub') ? fiber(GEO.A) : fiber(GEO.Q.length ? GEO.Q : GEO.A);

  /* map totals, top-right of the map: same period, area and type filter as everything drawn */
  function totals(v, F, ov, outSum) {
    const DL = new Set((GEO.R && GEO.R.dl) || []);   /* Dismantled/Locked sites (Grid Tracker): not counted as repeated */
    /* repeated complaint sites: complaints in the month and in the month before (Jan–Nov: complaints in 2+ months), Dismantled/Locked left out */
    const rep = v.filter(x => !DL.has(x.s.id) && (st.m === 'all' ? x.s.cp.filter(c => c > 0).length >= 2 : st.m > 0 && x.s.cp[st.m] > 0 && x.s.cp[st.m - 1] > 0)).length;
    const cnt = t => { const r = reg(t); return r ? r.cuts : fiber(GEO.A, t).cuts; };
    const el = document.getElementById('g3-tot'); if (!el) return;
    const av = mean(v.map(x => x.avl)), ls = mean(v.map(x => x.ls));
    const row = (l, val, c, k) => (k
      ? `<button type="button" class="g3-tr2 g3-tg${st.on[k] ? ' on' : ''}" data-l="${k}" title="${st.on[k] ? 'Hide' : 'Show'} on the map"><span><i style="--c:${c}"></i>${l}</span><b>${val}</b></button>`
      : `<div class="g3-tr2"><span>${c ? `<i style="--c:${c}"></i>` : ''}${l}</span><b>${val}</b></div>`);
    let miss = '';
    if (!st.focus && Object.keys(TYPE).every(t => st.types[t] !== false) && GEO.R) {
      const cutsAll = per(GEO.R.cuts, sum) - sum(GEO.A.map(a => per(a.n, sum)));
      /* the same unplaced cuts, by type: register count minus the cuts drawn on the map */
      const byT = GEO.R.cuts_type ? Object.keys(TYPE).map(t => [t, per(GEO.R.cuts_type[t] || [], sum) - fiber(GEO.A, t).cuts]).filter(x => x[1] > 0) : [];
      const cpAll = per(GEO.R.complaints, sum) - sum(GEO.S.map(s => per(s.cp, sum)));
      const bits = [cutsAll > 0 ? `${fmt(cutsAll)} cut${cutsAll === 1 ? '' : 's'}${byT.length ? ` (${byT.map(x => `${x[0]} ${fmt(x[1])}`).join(', ')})` : ''}` : '', cpAll > 0 ? `${fmt(cpAll)} complaint${cpAll === 1 ? '' : 's'}` : ''].filter(Boolean);
      if (bits.length) miss = `<div class="g3-tmiss">No site location: ${bits.join(' · ')}</div>`;
    }
    /* header opens / closes the panel; the chips under it show or hide map layers (same switches as the sidebar) */
    const head = `<button type="button" class="g3-th" data-tot aria-expanded="${st.tot}" title="${st.tot ? 'Hide' : 'Show'} map totals"><b>${perLabel()}</b><span>${esc(st.focus ? st.focus.v : 'Central')}</span>`
      + `<svg class="g3-chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>`;
    el.classList.toggle('g3-closed', !st.tot);
    if (!st.tot) { el.innerHTML = head; return; }
    const tg = (k, label, cls, c) => `<button type="button" class="g3-lt${st.on[k] ? ' on' : ''}" data-l="${k}" title="Show / hide on the map"><i class="${cls}" style="--c:${c}"></i>${label}</button>`;
    el.innerHTML = head
      + `<div class="g3-lts">${tg('dots', 'All sites', 'g3-ld', '#94A3B8')}${tg('labels', 'Top 5 labels', 'g3-ll', '#8B5CF6')}</div>`
      + row('Sites', fmt(v.length))
      + row('Complaints', noCp() ? '–' : fmt(sum(v.map(x => x.cp))), COL.cp, 'cp')
      + row('Sites with complaints', noCp() ? '–' : fmt(v.filter(x => x.cp > 0).length))
      + row(st.m === 'all' ? 'Repeated complaint sites' : st.m ? `Repeated complaint sites (${GEO.M[st.m - 1]} & ${GEO.M[st.m]})` : 'Repeated complaint sites', noCp() || st.m === 0 ? '–' : fmt(rep), COL.rfc)
      + row('Fiber cuts', fmt(F.cuts), COL.fc, 'arcs')
      + Object.keys(TYPE).map(t => `<button type="button" class="g3-tr2 g3-tg g3-ty${st.types[t] !== false ? ' on' : ''}" data-t="${t}" title="${st.types[t] !== false ? 'Hide' : 'Show'} ${t} cuts">`
        + `<span><i style="--c:${TYPE[t]}"></i>${t}</span><b>${fmt(cnt(t))}</b></button>`).join('')
      + row('Repeated fiber cuts', fmt(F.rep), COL.rfc)
      + row('Sections cut', fmt(F.A.length))
      + row('Sites with fiber cuts', fmt(v.filter(x => x.fc > 0).length))
      + row('Outage hrs (all sites)', ov.length && !noCp() ? hrs(outSum) : '–', COL.out)
      + row('MTTR', F.mtr == null ? '–' : hrs(F.mtr), COL.mtr)
      + row('Avg availability', av == null ? '–' : f2(av) + '%')
      + row('Avg load shedding', ls == null ? '–' : f2(ls) + ' h/day', COL.ls, 'ls')
      + miss;
  }

  /* ---------------------------------------------------------------- side panels + KPIs */
  function side() {
    const P = perLabel(), M = METRIC[st.metric];
    const ce = GEO.CE, short = ce && ce < GEO.M.length && (st.m === 'all' || st.m >= ce);   /* the OFC file ends before the other files */
    document.getElementById('g3-per').textContent = (st.focus ? st.focus.v + ' · ' : '') + P + (short ? ` · ${st.m === 'all' ? 'fiber cuts to' : 'no fiber cuts after'} ${GEO.M[ce - 1]}` : '')
      + (CMI() < GEO.M.length - 1 && (st.m === 'all' || noCp()) ? ` · ${st.m === 'all' ? 'complaints to' : 'no complaints after'} ${GEO.M[CMI()]}` : '');
    /* colour key above the map: complaints vs fiber cuts in "All", the measure's colour for one measure, availability scale for gap / hex */
    const avKey = false;   /* availability is in the summary panel, not on the map */
    document.getElementById('g3-lgavsc').hidden = !avKey;
    const kk = document.getElementById('g3-lgav'); kk.hidden = avKey;
    const key = (cls, c, l) => `<span><b class="${cls}" style="--c:${c}"></b>${l}</span>`;
    kk.innerHTML = `<div class="g3-sub">Colour</div><div class="g3-keys">` + (st.metric === 'all'
      ? key('g3-kdot', COL.cp, 'Complaints') + key(st.mode === 'bubbles' ? 'g3-kring' : 'g3-kdot', COL.fc, 'Fiber cuts') + key('g3-kline', COL.fc, 'Fiber cut link') + key('g3-kheat', COL.ls, 'Load shedding')
      : key('g3-kdot', COL[st.metric] || COL.cp, esc(M.n))) + '</div>';
    document.getElementById('g3-hlab').textContent = (st.mode === 'bubbles' ? 'Size · ' : 'Height · ') + M.short;
    const pr = document.querySelector('.g3-prism'); if (pr) pr.classList.toggle('g3-bub', st.mode === 'bubbles');
    const mark = (sel, attr, val) => document.querySelectorAll(sel).forEach(b => b.classList.toggle('on', b.dataset[attr] === String(val)));
    mark('#g3-time [data-m]', 'm', st.m); mark('#g3-mode [data-v]', 'v', st.mode); mark('#g3-metric [data-v]', 'v', st.metric); mark('#g3-min [data-v]', 'v', st.min);
    document.querySelectorAll('#g3-layers [data-l]').forEach(b => b.classList.toggle('on', !!st.on[b.dataset.l]));
    document.querySelectorAll('#g3-type [data-t]').forEach(b => b.classList.toggle('on', st.types[b.dataset.t] !== false));
    document.querySelectorAll('#g3-fly [data-s]').forEach(b => b.classList.toggle('on', st.focus ? (st.focus.k === 'sub' && st.focus.v === b.dataset.s) : b.dataset.s === ''));
    document.getElementById('g3-play').innerHTML = st.play ? IC.pause : IC.play;

    const fb = document.getElementById('g3-focus');
    fb.hidden = !st.focus;
    if (st.focus) fb.innerHTML = `${IC.pin}<span><b>${esc(st.focus.v)}</b><em>${esc(st.focus.kind)}</em></span><button type="button" id="g3-fx" title="Show all">${IC.close}</button>`;
    document.getElementById('g3-qx').hidden = !document.getElementById('g3-q').value;

    const v = siteVals().filter(x => x.f);
    const hot = v.filter(x => x.val > 0).sort((a, b) => b.val - a.val).slice(0, 8);
    document.getElementById('g3-hotm').textContent = st.metric === 'all' ? 'complaints + fiber cuts' : st.metric === 'mtr' ? 'MTTR' : st.metric === 'out' ? 'outage hrs' : M.n.toLowerCase();
    document.getElementById('g3-hot').innerHTML = hot.map(x => `<li data-id="${esc(x.s.id)}" title="Click to zoom to this site"><b>Site ${esc(x.s.id)} <small>${esc(place(x.s))}</small></b><em>${st.metric === 'gap' ? f2(x.val) + '% gap' : SAY[st.metric](x.val)}</em><span>${esc(lineA(x))}</span><span>${esc(lineB(x))}</span></li>`).join('')
      || '<li class="g3-none">No values in this period</li>';

    /* fiber KPIs count each cut once (per section), not once per end site */
    const F = fibR(), A = F.A, cuts = F.cuts, hours = F.hours, rep = F.R, cps = sum(v.map(x => x.cp));
    const hotArc = rep.slice().sort((a, b) => b.n - a.n)[0];
    const ov = v.filter(x => x.out != null), outSum = sum(ov.map(x => x.out));
    totals(v, F, ov, outSum);
    const by = st.focus ? 'grid' : 'sub';
    const grp = d3.rollups(v.filter(x => x.avl != null), r => d3.mean(r, x => x.avl), x => x.s[by]).sort((a, b) => a[1] - b[1]);
    const where = st.focus ? st.focus.v.toUpperCase() : 'CENTRAL';
    const PM = st.m === 'all' ? ALL().toUpperCase() : GEO.M[st.m].toUpperCase();
    /* line plot in every card: the same measure, month by month (Jan..Oct), for the same area and type filter */
    const S0 = GEO.S.filter(inFocus);
    const monthly = fn => { const keep = st.m; const out = GEO.M.map((_, i) => { st.m = i; return fn(i); }); st.m = keep; return out; };
    const fm = monthly(() => fibR());
    const low = grp.length ? grp[0][0] : null;
    const spark = (arr, name, color, f) => ({ spark: arr, sparkLabels: GEO.M, sparkName: name, sparkColor: color, sparkFmt: f });
    /* same intent as the Insights cards: "<name> Oct-26", the month's value, Q3 (Jul–Sep) average under it, badge = Q3 -> month */
    const one = st.m !== 'all', PL = one ? `${GEO.M[st.m]}-26` : `${ALL()} 26`, CML = GEO.M[CMI()], NC = noCp();
    const q3 = a => mean((a || []).slice(6, 9));
    const jo = a => mean(a || []);   /* line under each number: monthly average over the months with data */
    const badge = (q, now, lo, dg) => {
      if (!one || q == null || now == null || !q) return '';
      const p = (now - q) / Math.abs(q) * 100, up = p >= 0, good = lo ? !up : up;
      return `<div class="k-dl" title="Q3: Jul–Sep 26 average vs ${PL}"><span class="${Math.abs(p) < 0.005 ? '' : good ? 'g' : 'b'}"><i>Q3</i>${up ? '▲' : '▼'} ${Math.abs(p).toFixed(dg || 1)}%</span></div>`;
    };
    const sCp = monthly(i => (i > CMI() ? null : sum(S0.map(s => s.cp[i])))), sFc = fm.map(x => x.cuts), sRf = fm.map(x => x.rep);
    const sOut = monthly(i => (i > CMI() ? null : sum(S0.map(s => outH(s.avl[i], i) || 0))));
    /* MTTR: monthly series, and Q3 as total restore hours / cuts with a Duration over Jul–Sep (not an average of three averages) */
    const sMt = fm.map(x => x.mtr), qK = sum(fm.slice(6, 9).map(x => x.kd)), qMt = qK ? sum(fm.slice(6, 9).map(x => x.hours)) / qK : null;
    const yK = sum(fm.map(x => x.kd)), yMt = yK ? sum(fm.map(x => x.hours)) / yK : null;   /* Jan–Nov MTTR, same method */
    const sLow = low ? monthly(i => mean(S0.filter(s => s[by] === low).map(s => s.avl[i]))) : null;
    const lowNow = low ? grp[0][1] : null;
    CC.kpis([
      { v: NC ? '–' : fmt(cps), l: `Customer Complaints ${PL}`, sub: `Jan–${CML} ${fmt(Math.round(jo(sCp)))}`, tone: 't-blue',
        delta: NC ? '' : badge(q3(sCp), cps, 1), ...spark(sCp, 'Customer complaints', COL.cp, v => fmt(Math.round(v))) },
      { v: fmt(cuts), l: `Fiber Cuts ${PL}`, sub: `${ALL()} ${fmt(Math.round(jo(sFc)))}`, tone: 't-red',
        delta: badge(q3(sFc), cuts, 1), ...spark(sFc, 'Fiber cuts', COL.fc, v => fmt(Math.round(v))) },
      { v: fmt(sum(rep.map(x => x.n))), l: `Repeated Fiber Cuts ${PL}`, sub: `${ALL()} ${fmt(Math.round(jo(sRf)))}`, tone: 't-violet',
        delta: badge(q3(sRf), sum(rep.map(x => x.n)), 1), ...spark(sRf, 'Repeated fiber cuts', COL.rfc, v => fmt(Math.round(v))) },
      { v: NC ? '–' : fmt(Math.round(outSum)), unit: NC ? '' : ' h', l: `Site Outage hrs ${PL}`, sub: `Jan–${CML} ${fmt(Math.round(jo(sOut)))} h`, tone: 't-lorange',
        delta: NC ? '' : badge(q3(sOut), outSum, 1), ...spark(sOut, 'Outage hrs', '#F97316', v => fmt(Math.round(v)) + ' h') },
      { v: F.mtr == null ? '–' : f1(F.mtr), unit: F.mtr == null ? '' : ' h', l: `MTTR (h) ${PL}`, sub: `${ALL()} ${yMt == null ? '–' : f1(yMt) + ' h'}`, tone: 't-mint',
        delta: badge(qMt, F.mtr, 1), ...spark(sMt, 'MTTR', COL.mtr, v => f1(v) + ' h') },
      { v: low ? esc(low) : '–', l: `Lowest Availability · ${by === 'sub' ? 'Sub-region' : 'Grid'} ${PL}`, sub: low ? `Jan–${CML} ${f2(jo(sLow))}%` : '', tone: 't-gold',
        delta: low ? badge(q3(sLow), lowNow, 0, 2) : '', ...(low ? spark(sLow, `Availability · ${low}`, '#CA8A04', v => f2(v) + '%') : {}) },
    ]);
  }

  /* ---------------------------------------------------------------- camera */
  const curView = () => { const vs = deckgl && deckgl.viewState; return vs ? (vs['default-view'] || vs) : VIEW0; };
  function fly(v, ms) {
    if (!deckgl) return;
    deckgl.setProps({ initialViewState: { ...VIEW0, ...v, transitionDuration: ms || 1600, transitionInterpolator: new deck.FlyToInterpolator() } });
  }
  function flyTo(sites) {
    if (!sites.length) return;
    const la = d3.extent(sites, s => s.lat), lo = d3.extent(sites, s => s.lon);
    const span = Math.max(la[1] - la[0], (lo[1] - lo[0]) * 0.85, 0.04);
    fly({ latitude: (la[0] + la[1]) / 2 - span * 0.12, longitude: (lo[0] + lo[1]) / 2, zoom: Math.min(13, Math.log2(470 / span)), pitch: st.flat ? 0 : 55, bearing: st.flat ? 0 : -14 });
  }

  /* focus from the search box: city / district, grid, sub-region or site id */
  function setFocus(q) {
    q = String(q || '').trim(); if (!q) return clearFocus();
    const lc = q.toLowerCase();
    const site = GEO.at[q] || GEO.at[q.replace(/\D/g, '')];
    if (site) { st.focus = null; redraw(); fly({ latitude: site.lat - 0.03, longitude: site.lon, zoom: 12.2, pitch: st.flat ? 0 : 60, bearing: st.flat ? 0 : -20 }); highlight(site.id); return; }
    const find = (list, k, kind) => { const m = list.find(x => x.toLowerCase() === lc) || list.find(x => x.toLowerCase().startsWith(lc)) || list.find(x => x.toLowerCase().includes(lc)); return m ? { k, v: m, kind } : null; };
    const f = find(GEO.dists, 'dist', 'City / district') || find(GEO.grids, 'grid', 'Grid') || find(GEO.subs, 'sub', 'Sub-region');
    if (!f) { const el = document.getElementById('g3-q'); el.classList.add('g3-bad'); setTimeout(() => el.classList.remove('g3-bad'), 900); return; }
    st.focus = f; document.getElementById('g3-q').value = f.v; redraw(); flyTo(GEO.S.filter(inFocus));
  }
  function clearFocus() { st.focus = null; const q = document.getElementById('g3-q'); if (q) q.value = ''; redraw(); fly({ pitch: st.flat ? 0 : VIEW0.pitch, bearing: st.flat ? 0 : VIEW0.bearing }); }
  function highlight(id) { document.querySelectorAll('#g3-hot li').forEach(li => li.classList.toggle('on', li.dataset.id === id)); }

  function redraw() { if (deckgl) deckgl.setProps({ layers: layers() }); side(); }

  function mount(C, view) {
    if (missing().length) {
      /* a map file did not arrive (slow network, blocked or stale cache): fetch it again, then draw */
      view.innerHTML = '<div class="empty-note">Loading the 3D map…</div>';
      loadMissing().then(() => { if (location.hash === '#map3d') mount(C, view); })
        .catch(name => { view.innerHTML = `<div class="empty-note">The 3D map could not load: ${esc(name)} did not download. Check the internet connection, then press Ctrl+F5.</div>`; });
      return;
    }
    if (deckgl) { try { deckgl.finalize(); } catch (e) { /* gone */ } deckgl = null; }
    if (st.play) { clearInterval(st.play); st.play = null; }
    CC = C; GEO = GEO || prep(window.GEO3D);
    if (st.m === 'init') st.m = CMI();   /* opens on Oct, the latest month with every layer; Nov (fiber cuts only) is on the timeline */
    /* large KPI cards only on this tab */
    document.body.classList.add('g3-on');
    if (!window.__g3hash) { window.__g3hash = true; window.addEventListener('hashchange', () => { if (location.hash !== '#map3d') document.body.classList.remove('g3-on'); }); }
    view.innerHTML = html();
    VIEW = view;
    if (!window.__g3theme) { window.__g3theme = true; new MutationObserver(() => { if (location.hash === '#map3d' && VIEW && document.getElementById('g3-map')) mount(CC, VIEW); })
      .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); }
    const light = isLight();
    const style = light ? 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json' : 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';
    try {
      deckgl = new deck.DeckGL({
        container: 'g3-map', mapStyle: window.maplibregl ? style : undefined, initialViewState: VIEW0,
        controller: { inertia: 300, scrollZoom: { speed: 0.02, smooth: true }, touchRotate: true }, layers: layers(), getTooltip: tip,
        onViewStateChange: ({ viewState }) => clampView(viewState),
        onError: e => console.error('3D map', e),
      });
      const mp = deckgl.getMapboxMap && deckgl.getMapboxMap();
      if (mp && mp.on) mp.on('error', () => { const o = document.getElementById('g3-off'); if (o) o.hidden = false; });
      /* bigger city / place names on the base map, for screenshots */
      if (mp && mp.on) mp.on('load', () => {
        try {
          (mp.getStyle().layers || []).filter(l => l.type === 'symbol' && /place|label|city|town/i.test(l.id)).forEach(l => {
            mp.setLayoutProperty(l.id, 'text-size', ['interpolate', ['linear'], ['zoom'], 5, 13, 8, 15.5, 11, 18, 14, 20]);
            mp.setPaintProperty(l.id, 'text-halo-width', 1.4);
          });
        } catch (e) { /* style without these layers */ }
      });
    } catch (e) { console.error(e); view.insertAdjacentHTML('afterbegin', '<div class="empty-note">WebGL is not available in this browser, so the 3D map cannot be drawn.</div>'); }
    side();

    const $ = id => document.getElementById(id);
    const stop = () => { if (st.play) { clearInterval(st.play); st.play = null; side(); } };
    const seg = (id, fn) => { $(id).onclick = e => { const b = e.target.closest('[data-v]'); if (b) { fn(b.dataset.v); redraw(); } }; };
    $('g3-time').onclick = e => { const b = e.target.closest('[data-m]'); if (!b) return; stop(); st.m = b.dataset.m === 'all' ? 'all' : +b.dataset.m; redraw(); };
    $('g3-play').onclick = () => {
      if (st.play) return stop();
      st.m = st.m === 'all' || st.m >= GEO.M.length - 1 ? 0 : st.m + 1;
      st.play = setInterval(() => { if (!$('g3-map')) return stop(); if (st.m >= GEO.M.length - 1) return stop(); st.m += 1; redraw(); }, 1500);
      redraw();
    };
    seg('g3-mode', v => { st.mode = v; });
    seg('g3-metric', v => { st.metric = v; });
    seg('g3-min', v => { st.min = +v; });
    $('g3-tot').onclick = e => {
      if (e.target.closest('[data-tot]')) { st.tot = !st.tot; side(); return; }
      const ty = e.target.closest('[data-t]'); if (ty) { st.types[ty.dataset.t] = st.types[ty.dataset.t] === false; redraw(); return; }
      const b = e.target.closest('[data-l]'); if (b) { st.on[b.dataset.l] = !st.on[b.dataset.l]; redraw(); }
    };
    $('g3-layers').onclick = e => { const b = e.target.closest('[data-l]'); if (!b) return; st.on[b.dataset.l] = !st.on[b.dataset.l]; redraw(); };
    $('g3-type').onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; st.types[b.dataset.t] = st.types[b.dataset.t] === false; redraw(); };
    $('g3-fly').onclick = e => { const b = e.target.closest('[data-s]'); if (!b) return; if (!b.dataset.s) return clearFocus(); setFocus(b.dataset.s); };
    $('g3-hot').onclick = e => { const li = e.target.closest('[data-id]'); if (!li) return; const s = GEO.at[li.dataset.id]; if (!s) return; highlight(s.id);
      fly({ latitude: s.lat - 0.03, longitude: s.lon, zoom: 12.2, pitch: st.flat ? 0 : 60, bearing: st.flat ? 0 : -20 }); };
    const q = $('g3-q');
    q.addEventListener('change', () => setFocus(q.value));
    q.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); setFocus(q.value); } if (e.key === 'Escape') clearFocus(); });
    q.addEventListener('input', () => { $('g3-qx').hidden = !q.value; });
    $('g3-qx').onclick = clearFocus;
    $('g3-focus').onclick = e => { if (e.target.closest('#g3-fx')) clearFocus(); };
    $('g3-reset').onclick = () => { st.flat = false; $('g3-3d').innerHTML = IC.flat; $('g3-3d').title = 'Switch to flat 2D view'; if (st.focus) flyTo(GEO.S.filter(inFocus)); else fly(VIEW0); };
    $('g3-n').onclick = () => fly({ ...curView(), bearing: 0 }, 900);
    $('g3-3d').onclick = () => { st.flat = !st.flat; $('g3-3d').innerHTML = st.flat ? IC.tilt : IC.flat; $('g3-3d').title = st.flat ? 'Switch to 3D view' : 'Switch to flat 2D view'; fly({ ...curView(), pitch: st.flat ? 0 : 52, bearing: st.flat ? 0 : -14 }, 1000); };
  }

  /* HD export: draw the base map and the 3D layers again at a higher pixel ratio, read both canvases, then go back */
  const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));
  async function capture(k) {
    const host = document.getElementById('g3-map'); if (!deckgl || !host) return null;
    const mp = deckgl.getMapboxMap && deckgl.getMapboxMap();
    const pr = Math.max(1, Math.min(3, Math.ceil(k || 2))), dpr0 = window.devicePixelRatio || 1;
    try {
      if (mp && mp.setPixelRatio) mp.setPixelRatio(pr);
      deckgl.setProps({ useDevicePixels: pr });
      await nextFrame(); await nextFrame(); await nextFrame();
      /* WebGL buffers are only readable in the same task as the draw: redraw both, then copy them onto one 2D canvas */
      if (mp && mp.redraw) mp.redraw();
      deckgl.redraw('hd');
      const base = mp && mp.getCanvas ? mp.getCanvas() : null, top = deckgl.canvas || host.querySelector(':scope > canvas');
      const W = host.clientWidth, H = host.clientHeight, out = document.createElement('canvas');
      out.width = Math.round(W * pr); out.height = Math.round(H * pr);
      const g = out.getContext('2d');
      if (base) g.drawImage(base, 0, 0, out.width, out.height);
      if (top) g.drawImage(top, 0, 0, out.width, out.height);
      return { url: out.toDataURL('image/png'), canvases: [base, top].filter(Boolean) };
    } finally {
      if (mp && mp.setPixelRatio) mp.setPixelRatio(dpr0);
      deckgl.setProps({ useDevicePixels: true });
    }
  }

  window.Geo3D = { mount, capture };
})();
