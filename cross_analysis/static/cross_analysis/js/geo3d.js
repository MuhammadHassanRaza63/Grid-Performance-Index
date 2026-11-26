/* 3D Network Map tab: site prisms (height = chosen KPI, colour = cell availability) or hexagon density,
   fiber cut arcs between the two ends of each cut section, load-shedding heat, city / grid / site search.
   deck.gl over a MapLibre base map. Data: window.GEO3D (geo3d_data.js, built by cross_analysis/tools/build_geo3d.py). */
(function () {
  'use strict';
  /* where this file was served from (…/static/cross_analysis/js/), used to fetch any map file that did not arrive */
  const BASE = ((document.currentScript && document.currentScript.src) || '').replace(/js\/geo3d\.js(\?.*)?$/, '');
  const NEED = [['maplibregl', 'vendor/maplibre-gl.js', 'map engine (maplibre-gl.js)'], ['deck', 'vendor/deckgl.min.js', '3D engine (deckgl.min.js)'],
    ['GEO3D', 'js/geo3d_data.js', 'map data (geo3d_data.js)'], ['PAK_GEO', 'js/pak_geo.js', 'Pakistan outline (pak_geo.js)']];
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
        try { await loadScript(BASE + f, 3); } catch (e) { throw name; }
        if (!window[g]) throw name;
      }
    })().finally(() => { reloading = null; });
    return reloading;
  }
  const fmt = d3.format(','), f1 = d3.format(',.1f'), f2 = d3.format(',.2f');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ---------- palette ---------- */
  /* corporate palette: terracotta -> amber -> sand -> sage -> teal (availability, bad -> good); cool tones for fiber links */
  const TYPE = { FTTS: '#E63946', Metro: '#FF7B7B', LH: '#B3123A' };
  const AV_STOPS = [[94, '#9D4EDD'], [96, '#7B6CF0'], [97.5, '#4F8EF7'], [98.8, '#38B6E8'], [100, '#5EEAD4']];
  const avScale = d3.scaleLinear().domain(AV_STOPS.map(a => a[0])).range(AV_STOPS.map(a => a[1])).interpolate(d3.interpolateLab).clamp(true);
  const rgb = h => { const c = d3.rgb(h); return [c.r, c.g, c.b]; };
  const avRGB = v => (v == null ? [100, 116, 139] : rgb(avScale(v)));
  const HEX_RANGE = ['#9D4EDD', '#7B6CF0', '#5F7FF5', '#4F8EF7', '#38B6E8', '#5EEAD4'].map(rgb);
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
  const METRIC = {
    cp: { n: 'Complaints', btn: 'Complaints', short: 'complaints', agg: 'sum', f: v => fmt(Math.round(v)) },
    ls: { n: 'Load shedding', btn: 'LS', short: 'LS hours / day', agg: 'mean', f: v => f2(v) + ' h' },
    gap: { n: 'Availability gap', btn: 'Avail gap', short: '% below 100', agg: 'mean', f: v => f2(v) + '%' },
  };
  const st = { m: 'all', mode: 'bubbles', metric: 'cp', on: { cols: true, arcs: true, ls: false, dots: false, labels: true, prov: true },
    min: 1, types: { FTTS: true, Metro: true, LH: true }, focus: null, play: null, flat: false };
  let deckgl = null, GEO = null, CC = null, VIEW = null;
  const isLight = () => (document.documentElement.getAttribute('data-theme') || '') === 'light';

  const mean = a => { const v = a.filter(x => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
  const sum = a => a.reduce((s, x) => s + (x || 0), 0);
  const per = (arr, agg) => (st.m === 'all' ? agg(arr) : arr[st.m]);
  const perLabel = () => (st.m === 'all' ? 'Jan–Oct 2026' : GEO.M[st.m] + ' 2026');

  function prep(G) {
    const S = G.sites.map(r => ({ id: r[0], lat: r[1], lon: r[2], grid: r[3], sub: r[4], dist: r[5], cp: r[6], avl: r[7], ls: r[8] }));
    const at = Object.fromEntries(S.map(s => [s.id, s]));
    const A = G.arcs.filter(r => at[r[0]] && at[r[1]]).map(r => ({ a: at[r[0]], b: at[r[1]], type: r[2], n: r[3], h: r[4], sec: r[5] }));
    const uniq = k => [...new Set(S.map(s => s[k]).filter(Boolean))].sort();
    return { S, A, M: G.months, at, dists: uniq('dist'), grids: uniq('grid'), subs: uniq('sub') };
  }
  const inFocus = s => !st.focus || s[st.focus.k] === st.focus.v;

  /* ---------- values for the period / metric ---------- */
  function siteVals() {
    return GEO.S.map(s => {
      const cp = per(s.cp, sum), avl = per(s.avl, mean), ls = per(s.ls, mean);
      const val = st.metric === 'cp' ? cp : st.metric === 'ls' ? ls : (avl == null ? null : Math.max(0, 100 - avl));
      return { s, cp, avl, ls, val, f: inFocus(s) };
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
        ${blk('Height', seg('g3-metric', Object.entries(METRIC).map(([k, m]) => [k, m.btn]), st.metric))}
        ${blk('Layers', `<div class="g3-sw" id="g3-layers">${sw('cols', 'KPI symbols', '#4F8EF7')}${sw('arcs', 'Fiber cut arcs', '#E63946')}${sw('ls', 'Load shedding heat', '#FACC15')}${sw('dots', 'All sites', '#64748B')}${sw('labels', 'Hotspot labels', '#8B5CF6')}${sw('prov', 'Province borders', '#14B8A6')}</div>`)}
        ${blk('Fiber cuts per section', seg('g3-min', [['1', 'All'], ['2', '2+'], ['5', '5+']], String(st.min))
          + `<div class="g3-chips" id="g3-type">${Object.keys(TYPE).map(t => `<button type="button" data-t="${t}" style="--c:${TYPE[t]}"><i></i>${t}</button>`).join('')}</div>`)}
        ${blk('Hotspot sites', '<ol class="g3-hot" id="g3-hot"></ol>', '<em id="g3-hotm"></em>')}
      </aside>

      <div class="g3-wrap">
        <div class="g3-bar g3-top">
          <div class="g3-lgd">
            <div class="g3-lgav"><div class="g3-sub">Colour · cell availability</div>
              <div class="g3-grad"><i style="background:linear-gradient(90deg, ${AV_STOPS.map((x, i) => `${x[1]} ${i / (AV_STOPS.length - 1) * 100}%`).join(',')})"></i>
                <div>${AV_STOPS.map(x => `<span>${x[0] === 100 ? '100%' : x[0] + '%'}</span>`).join('')}</div></div></div>
            <div class="g3-lg2"><span><b class="g3-prism"></b><em id="g3-hlab">Height · complaints</em></span>
              ${Object.keys(TYPE).map(t => `<span><b class="g3-arc" style="--c:${TYPE[t]}"></b>${t} cuts</span>`).join('')}<span><b class="g3-heat"></b>Load shedding</span></div>
          </div>
          <div class="g3-cam">
            <button type="button" id="g3-3d" title="Switch to flat 2D view">${IC.flat}</button>
            <button type="button" id="g3-n" title="Face north">${IC.north}</button>
            <button type="button" id="g3-reset" title="Reset view">${IC.reset}</button>
          </div>
        </div>
        <div class="g3-stage"><div class="g3-map" id="g3-map"></div></div>
        <div class="g3-bar g3-bot">
          <button type="button" class="g3-play" id="g3-play" title="Play Jan to Oct">${IC.play}</button>
          <div class="g3-tl2" id="g3-time"><button type="button" data-m="all">Jan–Oct</button>${GEO.M.map((m, i) => `<button type="button" data-m="${i}">${m}</button>`).join('')}</div>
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
      new deck.SolidPolygonLayer({ id: 'pak-mask', data: [{ polygon: PAK.mask }], getPolygon: d => d.polygon, getFillColor: [221, 231, 243, 246], pickable: false }),
      new deck.SolidPolygonLayer({ id: 'pak-shadow2', data: PAK.outline.map(r => ({ polygon: [shift(shift(r)), r] })), getPolygon: d => d.polygon, getFillColor: [30, 58, 110, 16] }),
      new deck.SolidPolygonLayer({ id: 'pak-shadow', data: PAK.outline.map(r => ({ polygon: [shift(r), r] })), getPolygon: d => d.polygon, getFillColor: [30, 58, 110, 34] }),
      new deck.SolidPolygonLayer({ id: 'pak-land', data: PAK.outline.map(r => ({ polygon: r })), getPolygon: d => d.polygon, getFillColor: [255, 255, 255, 185] }),
      new deck.SolidPolygonLayer({ id: 'punjab', data: PAK.punjab.map(r => ({ polygon: r })), getPolygon: d => d.polygon, getFillColor: [79, 142, 247, 13] }),
    ] : [
      new deck.SolidPolygonLayer({ id: 'pak-mask', data: [{ polygon: PAK.mask }], getPolygon: d => d.polygon, getFillColor: [5, 10, 18, 251], pickable: false }),
      new deck.SolidPolygonLayer({ id: 'punjab', data: PAK.punjab.map(r => ({ polygon: r })), getPolygon: d => d.polygon, getFillColor: [42, 157, 143, 16] }),
    ];
    if (st.on.prov) L.push(new deck.PathLayer({ id: 'prov', data: PAK.prov, getPath: d => d.path, getColor: light ? [71, 85, 105, 150] : [148, 163, 184, 90], getWidth: light ? 1.2 : 1, widthUnits: 'pixels' }));
    L.push(new deck.PathLayer({ id: 'pak-glow', data: PAK.outline, getPath: d => d, getColor: light ? [79, 142, 247, 70] : [42, 157, 143, 60], getWidth: light ? 9 : 7, widthUnits: 'pixels' }));
    L.push(new deck.PathLayer({ id: 'pak-line', data: PAK.outline, getPath: d => d, getColor: light ? [30, 58, 138, 235] : [94, 204, 189, 220], getWidth: light ? 2 : 1.6, widthUnits: 'pixels' }));
    return L;
  }
  const clampView = vs => ({ ...vs, longitude: Math.min(BOUNDS.lon[1], Math.max(BOUNDS.lon[0], vs.longitude)), latitude: Math.min(BOUNDS.lat[1], Math.max(BOUNDS.lat[0], vs.latitude)),
    zoom: Math.min(BOUNDS.zoom[1], Math.max(BOUNDS.zoom[0], vs.zoom)) });

  /* ---------------------------------------------------------------- layers */
  function layers() {
    const v = siteVals(), out = [...pakLayers()];
    const shown = v.filter(x => x.f), dim = st.focus ? v.filter(x => !x.f) : [];
    const vmax = Math.max(1e-6, d3.quantile(shown.map(x => x.val || 0).filter(x => x > 0).sort(d3.ascending), 0.995) || 1);

    if (st.on.ls) out.push(new deck.HeatmapLayer({
      id: 'ls', data: shown.filter(x => x.ls > 0), getPosition: x => [x.s.lon, x.s.lat], getWeight: x => x.ls,
      radiusPixels: 50, intensity: 1.1, threshold: 0.05, opacity: 0.6, updateTriggers: { getWeight: [st.m] },
      colorRange: LS_RANGE }));

    if (st.on.dots || dim.length) out.push(new deck.ScatterplotLayer({
      id: 'dots', data: st.on.dots ? v : dim, getPosition: x => [x.s.lon, x.s.lat], getRadius: 450, radiusMinPixels: 1, radiusMaxPixels: 4,
      getFillColor: x => (x.f ? [...avRGB(x.avl), 160] : [100, 116, 139, 60]), pickable: true, updateTriggers: { getFillColor: [st.m, st.focus && st.focus.v] } }));

    if (st.on.arcs) {
      const A = GEO.A.map(a => ({ a, n: per(a.n, sum), h: per(a.h, sum) }))
        .filter(x => x.n > 0 && x.n >= st.min && st.types[x.a.type] !== false && (!st.focus || inFocus(x.a.a) || inFocus(x.a.b)));
      const hm = Math.max(1, d3.max(A, x => x.h) || 1);
      const base = { data: A, getSourcePosition: x => [x.a.a.lon, x.a.a.lat], getTargetPosition: x => [x.a.b.lon, x.a.b.lat],
        getHeight: x => 0.35 + Math.min(1, x.h / hm) * 1.2, greatCircle: false, updateTriggers: { getWidth: [st.m, st.min], getHeight: [st.m] } };
      const col = x => rgb(TYPE[x.a.type] || '#94A3B8');
      const ga = isLight() ? 42 : 55;
      out.push(new deck.ArcLayer({ ...base, id: 'arcs-glow', getSourceColor: x => [...col(x), ga], getTargetColor: x => [...col(x), ga], getWidth: x => 5 + Math.sqrt(x.n) * 3, widthMinPixels: 3 }));
      out.push(new deck.ArcLayer({ ...base, id: 'arcs', pickable: true, autoHighlight: true, highlightColor: [255, 255, 255, 220],
        getSourceColor: x => [...col(x), 215], getTargetColor: x => [...col(x).map(c => Math.min(255, c + 45)), 215], getWidth: x => 1 + Math.sqrt(x.n) * 1.1, widthMinPixels: 1 }));
    }

    if (st.on.cols && st.mode === 'bubbles') {
      /* proportional symbols: area ~ value, colour = availability, white keyline; largest drawn first */
      const data = shown.filter(x => x.val > 0).sort((a, b) => b.val - a.val);
      const r = x => Math.sqrt(Math.min(1, x.val / vmax)) * (st.focus ? 2600 : 7800) + (st.focus ? 160 : 420);
      out.push(new deck.ScatterplotLayer({ id: 'bub-halo', data: data.slice(0, 60), getPosition: x => [x.s.lon, x.s.lat], getRadius: x => r(x) * 1.55,
        radiusMinPixels: 4, radiusMaxPixels: 60, getFillColor: x => [...avRGB(x.avl), isLight() ? 48 : 34], stroked: false, updateTriggers: { getRadius: [st.m, st.metric, st.focus && st.focus.v], getFillColor: [st.m] } }));
      out.push(new deck.ScatterplotLayer({ id: 'bubbles', data, getPosition: x => [x.s.lon, x.s.lat], getRadius: r, radiusUnits: 'meters',
        radiusMinPixels: 2.2, radiusMaxPixels: 42, filled: true, stroked: true, getFillColor: x => [...avRGB(x.avl), isLight() ? 228 : 205],
        getLineColor: isLight() ? [255, 255, 255, 255] : [244, 247, 250, 210], lineWidthUnits: 'pixels', getLineWidth: 1, lineWidthMinPixels: 0.8,
        pickable: true, autoHighlight: true, highlightColor: [255, 255, 255, 110],
        transitions: { getRadius: { duration: 600, easing: t => 1 - Math.pow(1 - t, 3) } },
        updateTriggers: { getRadius: [st.m, st.metric, st.focus && st.focus.v], getFillColor: [st.m] } }));
    } else if (st.on.cols && st.mode === 'hex') {
      out.push(new deck.HexagonLayer({
        id: 'hex', data: shown.filter(x => x.val != null), getPosition: x => [x.s.lon, x.s.lat], radius: st.focus ? 1800 : 4200, coverage: 0.86,
        extruded: true, pickable: true, autoHighlight: true, highlightColor: [255, 255, 255, 90], elevationUpperPercentile: 96, upperPercentile: 100,
        getElevationWeight: x => x.val || 0, elevationAggregation: METRIC[st.metric].agg === 'sum' ? 'SUM' : 'MEAN', elevationRange: [0, 38000],
        getColorWeight: x => (x.avl == null ? 99 : x.avl), colorAggregation: 'MEAN', colorDomain: [95, 100], colorRange: HEX_RANGE,
        material: { ambient: 0.6, diffuse: 0.55, shininess: 60, specularColor: [70, 80, 90] },
        transitions: { elevationScale: 600 }, updateTriggers: { getElevationWeight: [st.m, st.metric], getColorWeight: [st.m] } }));
    } else if (st.on.cols) {
      const data = shown.filter(x => x.val > 0);
      out.push(new deck.ColumnLayer({
        id: 'cols', data, diskResolution: 6, angle: 30, radius: st.focus ? 800 : 1600, coverage: 1, extruded: true, pickable: true,
        autoHighlight: true, highlightColor: [255, 255, 255, 120],
        getPosition: x => [x.s.lon, x.s.lat], getElevation: x => Math.min(1, x.val / vmax) * 28000 + 300,
        getFillColor: x => [...avRGB(x.avl), 240], getLineColor: [255, 255, 255, 40],
        material: { ambient: 0.5, diffuse: 0.65, shininess: 70, specularColor: [90, 100, 110] },
        transitions: { getElevation: { duration: 700, easing: t => 1 - Math.pow(1 - t, 3) } },
        updateTriggers: { getElevation: [st.m, st.metric, st.focus && st.focus.v], getFillColor: [st.m] } }));
      /* soft footprint under each prism */
      out.push(new deck.ScatterplotLayer({ id: 'base', data, getPosition: x => [x.s.lon, x.s.lat], getRadius: st.focus ? 1300 : 2200, radiusMinPixels: 2,
        getFillColor: x => [...avRGB(x.avl), 38], stroked: false, updateTriggers: { getFillColor: [st.m] } }));
    }

    if (st.on.labels) {
      const top = shown.filter(x => x.val > 0).sort((a, b) => b.val - a.val).slice(0, st.focus ? 6 : 5);
      out.push(new deck.TextLayer({
        id: 'labels', data: top, getPosition: x => [x.s.lon, x.s.lat, st.mode === 'sites' ? Math.min(1, x.val / vmax) * 28000 + 2500 : st.mode === 'hex' ? 9000 : 0],
        getText: x => `${x.s.id} · ${METRIC[st.metric].f(x.val)}`, getSize: 17, sizeUnits: 'pixels', getColor: isLight() ? [15, 23, 42, 255] : [241, 245, 249, 255],
        fontFamily: 'Segoe UI, Inter, Arial, sans-serif', fontWeight: 700, background: true, getBackgroundColor: isLight() ? [255, 255, 255, 245] : [11, 18, 30, 225],
        backgroundPadding: [8, 4, 8, 4], getBorderColor: isLight() ? [30, 58, 138, 110] : [148, 163, 184, 120], getBorderWidth: 1, billboard: true,
        getTextAnchor: 'middle', getAlignmentBaseline: 'bottom',
        getPixelOffset: x => [0, st.mode === 'bubbles' ? -Math.min(48, 8 + Math.sqrt(Math.min(1, x.val / vmax)) * 30) : -12],
        updateTriggers: { getPosition: [st.m, st.metric, st.mode], getText: [st.m, st.metric], getPixelOffset: [st.mode, st.m, st.metric] } }));
    }
    return out;
  }

  function tip(info) {
    const o = info && info.object; if (!o) return null;
    const box = h => ({ html: h, className: 'g3-tip' });
    if (o.a && o.a.a) {
      const x = o.a;
      return box(`<b>${esc(x.sec)}</b><span style="color:${TYPE[x.type] || '#94A3B8'}">${esc(x.type)} link</span><div>${perLabel()}: <b>${fmt(o.n)}</b> cut${o.n === 1 ? '' : 's'} · <b>${f1(o.h)}</b> h down</div><div class="g3-tm">Site ${esc(x.a.id)} ↔ ${esc(x.b.id)} · ${esc(x.a.dist)}</div>`);
    }
    if (o.s) return box(`<b>Site ${esc(o.s.id)}</b><span>${esc(o.s.dist)} · ${esc(o.s.grid)} · ${esc(o.s.sub)}</span><div>${perLabel()}: <b>${fmt(o.cp)}</b> complaints</div><div>Availability <b style="color:${avScale(o.avl == null ? 99 : o.avl)}">${o.avl == null ? '–' : f2(o.avl) + '%'}</b> · LS <b>${o.ls == null ? '–' : f2(o.ls)} h</b></div>`);
    if (o.points || o.count != null) {
      const pts = (o.points || []).map(p => p.source || p);
      const cp = sum(pts.map(p => p.cp)), av = mean(pts.map(p => p.avl));
      return box(`<b>${fmt(o.count || pts.length)} sites</b><span>${esc([...new Set(pts.map(p => p.s && p.s.dist))].slice(0, 3).join(', '))}</span><div>${perLabel()}: <b>${fmt(cp)}</b> complaints</div><div>Avg availability <b>${av == null ? '–' : f2(av) + '%'}</b></div>`);
    }
    return null;
  }

  /* ---------------------------------------------------------------- side panels + KPIs */
  function side() {
    const P = perLabel(), M = METRIC[st.metric];
    document.getElementById('g3-per').textContent = (st.focus ? st.focus.v + ' · ' : '') + P;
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
    document.getElementById('g3-hotm').textContent = M.n;
    document.getElementById('g3-hot').innerHTML = hot.map(x => `<li data-id="${esc(x.s.id)}"><b>${esc(x.s.id)}</b><span>${esc(x.s.dist)}</span><em>${M.f(x.val)}</em><i style="--c:${avScale(x.avl == null ? 99 : x.avl)}">${x.avl == null ? '–' : f1(x.avl) + '%'}</i></li>`).join('')
      || '<li class="g3-none">No values in this period</li>';

    const A = GEO.A.filter(a => !st.focus || inFocus(a.a) || inFocus(a.b));
    const cuts = sum(A.map(a => per(a.n, sum))), cps = sum(v.map(x => x.cp));
    const low = v.filter(x => x.avl != null && x.avl < 97.5).length;
    const by = st.focus ? 'grid' : 'sub';
    const grp = d3.rollups(v.filter(x => x.avl != null), r => d3.mean(r, x => x.avl), x => x.s[by]).sort((a, b) => a[1] - b[1]);
    const hotArc = A.map(a => ({ a, n: per(a.n, sum) })).sort((a, b) => b.n - a.n)[0];
    const where = st.focus ? st.focus.v.toUpperCase() : 'CENTRAL';
    CC.kpis([
      { v: fmt(cps), l: `COMPLAINTS · ${where} · ${P.toUpperCase()}`, sub: `${fmt(v.filter(x => x.cp > 0).length)} of ${fmt(v.length)} sites`, tone: 't-rose' },
      { v: fmt(cuts), l: 'FIBER CUTS ON MAP', sub: `${fmt(A.filter(a => per(a.n, sum) > 0).length)} sections cut`, tone: 't-coral' },
      { v: fmt(low), l: 'SITES BELOW 97.5% AVAILABILITY', sub: v.length ? `${f1(low / v.length * 100)}% of sites` : '', tone: 't-gold' },
      { v: grp.length ? esc(grp[0][0]) : '–', l: `LOWEST AVAILABILITY · ${by === 'sub' ? 'SUB-REGION' : 'GRID'}`, sub: grp.length ? `${f2(grp[0][1])}% site average` : '', tone: 't-blue' },
      { v: hotArc && hotArc.n ? fmt(hotArc.n) : '–', l: 'MOST CUT FIBER SECTION', sub: hotArc && hotArc.n ? esc(hotArc.a.sec.slice(0, 44)) : '', tone: 't-coral' },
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
      st.m = st.m === 'all' || st.m >= 9 ? 0 : st.m + 1;
      st.play = setInterval(() => { if (!$('g3-map')) return stop(); if (st.m >= 9) return stop(); st.m += 1; redraw(); }, 1500);
      redraw();
    };
    seg('g3-mode', v => { st.mode = v; });
    seg('g3-metric', v => { st.metric = v; });
    seg('g3-min', v => { st.min = +v; });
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
