/* Critical Alarms tab: the weekly Huawei alarms, packet loss and TNL drops of Central-1, 4 and 6 (data: data/alarms.json, tools/build_alarms.py).
   Alarms: every filter (dates, sub-region, grid, status, category) works on the count, both grid charts, the map and the list. */
(function () {
  'use strict';
  const LIGHT = { 'Availability issue': '#118DFF', 'Cell Unavailable': '#12239E', 'RF Unit Alarms': '#E66C37', VSWR: '#8A1C9C', 'CPRI Alarms': '#E044A7', RTWP: '#6B4FC0', 'RTWP Alarms': '#1AA03C', Interference: '#0F6E66' };
  const DARK = { 'Availability issue': '#4DB0FF', 'Cell Unavailable': '#7C8CFF', 'RF Unit Alarms': '#FF8A57', VSWR: '#D77BE8', 'CPRI Alarms': '#FF7CC8', RTWP: '#A58CFF', 'RTWP Alarms': '#4FD873', Interference: '#3FC9BC' };
  const SPARE = ['#0891B2', '#B45309', '#64748B', '#BE123C'];
  const TITLE = { al: 'Critical alarms', pl: 'Packet loss', tnl: 'TNL drops' };
  const F0 = { from: '', to: '', sub: 'All', grid: 'All', status: 'All', cat: '' };
  let DATA = null, loading = null, SEC = 'al', F = { ...F0 }, Q = '', VIEW = null, MAP = null;
  const dark = () => document.documentElement.getAttribute('data-theme') !== 'light';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = d3.format(','), $ = id => document.getElementById(id), vals = () => window.__vals !== false;
  const day = s => { const [y, m, d] = s.slice(0, 10).split('-'); return `${+d} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${y}`; };
  const cats = () => [...new Set(DATA.alarms.map(r => r.cat))].sort();
  const catCol = c => (dark() ? DARK : LIGHT)[c] || SPARE[cats().filter(x => !LIGHT[x]).indexOf(c) % SPARE.length] || '#64748B';
  const statCol = s => (s === 'New' ? (dark() ? '#4DB0FF' : '#118DFF') : (dark() ? '#7C8CFF' : '#12239E'));
  const subCol = s => THEME.teams[(+String(s).slice(-1) || 6) - 1];
  const count = (rows, f) => d3.rollups(rows, v => v.length, f).sort((a, b) => b[1] - a[1] || d3.ascending(a[0], b[0]));

  /* ---------- tooltip ---------- */
  function hover(sel, html) {
    const t = $('tip');
    sel.on('mousemove', (e, d) => {
      t.innerHTML = html(d); t.style.opacity = 1; const w = t.offsetWidth, x = e.clientX + 14;
      t.style.left = (x + w > innerWidth - 8 ? e.clientX - w - 14 : x) + 'px'; t.style.top = Math.min(e.clientY + 14, innerHeight - t.offsetHeight - 8) + 'px';
    }).on('mouseleave', () => { t.style.opacity = 0; });
  }
  const row = (c, t) => `<div class="row"><i style="background:${c}"></i>${t}</div>`;

  /* ---------- charts ---------- */
  function svgOf(id, h) {
    const el = $(id); el.innerHTML = ''; const w = Math.max(260, el.clientWidth);
    return [d3.select(el).append('svg').attr('width', w).attr('height', h).attr('viewBox', `0 0 ${w} ${h}`).attr('role', 'img'), w];
  }
  const empty = id => { $(id).innerHTML = '<div class="empty-note">Nothing matches these filters.</div>'; };
  const axis = (svg, y, l, x1) => y.ticks(4).filter(Number.isInteger).forEach(v => {
    svg.append('line').attr('x1', l).attr('x2', x1).attr('y1', y(v)).attr('y2', y(v)).style('stroke', 'var(--line)').attr('stroke-dasharray', v ? '2 5' : null);
    svg.append('text').attr('class', 'al-ax').attr('x', l - 8).attr('y', y(v) + 4).attr('text-anchor', 'end').text(fmt(v));
  });
  /* groups: [{g, bars: [{k, v, c, o, tip}]}]: only the bars that exist take room, the group name stands below them */
  function grouped(id, groups, o = {}) {
    groups = groups.filter(g => g.bars.length); if (!groups.length) return empty(id);
    const n = d3.sum(groups, g => g.bars.length), gap = 1.1, H = o.h || 300, foot = o.names ? 94 : 30;
    const [svg, W] = svgOf(id, H), l = 34, x1 = W - 6, step = (x1 - l) / (n + gap * groups.length), bw = Math.min(step * 0.78, 34);
    const y = d3.scaleLinear([0, d3.max(groups, g => d3.max(g.bars, b => b.v))], [H - foot, 22]).nice(4);
    axis(svg, y, l, x1);
    let at = l;
    groups.forEach((g, i) => {
      const w = step * (g.bars.length + gap);
      if (i) svg.append('line').attr('x1', at).attr('x2', at).attr('y1', H - foot).attr('y2', H - 6).style('stroke', 'var(--line)');
      g.bars.forEach((b, j) => {
        const cx = at + step * (j + gap / 2 + 0.5);
        const r = svg.append('rect').datum(b).attr('x', cx - bw / 2).attr('width', bw).attr('y', y(b.v)).attr('height', Math.max(1, y(0) - y(b.v))).attr('rx', Math.min(3, bw / 4)).attr('fill', b.c).attr('opacity', b.o || 1);
        hover(r, d => d.tip); if (o.click) r.style('cursor', 'pointer').on('click', () => { $('tip').style.opacity = 0; o.click(g.g, b.k); });
        if (vals()) svg.append('text').attr('class', 'al-v').attr('x', cx).attr('y', y(b.v) - 5).attr('text-anchor', 'middle').text(fmt(b.v));
        if (o.names) svg.append('text').attr('class', 'al-ax').attr('transform', `translate(${cx + 4},${H - foot + 7}) rotate(-90)`).attr('text-anchor', 'end').text(b.k);
      });
      svg.append('text').attr('class', 'al-g').attr('x', at + w / 2).attr('y', H - 8).attr('text-anchor', 'middle').text(g.g).attr('textLength', w < g.g.length * 8.8 ? w - 6 : null).attr('lengthAdjust', 'spacingAndGlyphs');
      at += w;
    });
  }
  function donut(id, items, o = {}) {
    items = items.filter(d => d.v > 0); if (!items.length) return empty(id);
    const H = o.h || 250, [svg, W] = svgOf(id, H), R = Math.min(H / 2 - 26, Math.max(48, W / 2 - 116)), tot = d3.sum(items, d => d.v), g = svg.append('g').attr('transform', `translate(${W / 2},${H / 2})`);
    const pie = d3.pie().sort(null).value(d => d.v)(items), arc = d3.arc().innerRadius(R * 0.6).outerRadius(R).padAngle(0.012).cornerRadius(3);
    const p = g.selectAll('path').data(pie).join('path').attr('d', arc).attr('fill', d => d.data.c);
    hover(p, d => `<b>${esc(d.data.k)}</b>${row(d.data.c, `${fmt(d.data.v)} ${o.unit} · ${(d.data.v / tot * 100).toFixed(1)}%`)}`);
    g.append('text').attr('class', 'al-dn').attr('text-anchor', 'middle').attr('y', 5).text(fmt(tot));
    g.append('text').attr('class', 'al-ax').attr('text-anchor', 'middle').attr('y', 22).text(o.unit);
    /* outside labels, moved apart when they would touch */
    const L = pie.map(d => { const a = (d.startAngle + d.endAngle) / 2; return { d, a, r: a < Math.PI, x: Math.sin(a) * R, y: -Math.cos(a) * (R + 12) }; });
    [true, false].forEach(side => {
      const s = L.filter(q => q.r === side).sort((a, b) => a.y - b.y); let last = -1e9, lim = H / 2 - 6;
      s.forEach(q => { q.ly = Math.max(q.y, last + 15); last = q.ly; });
      s.reverse().forEach(q => { q.ly = Math.min(q.ly, lim); lim = q.ly - 15; });
    });
    L.forEach(q => {
      const sx = q.r ? 1 : -1, x2 = sx * (R + 12);
      g.append('path').attr('fill', 'none').style('stroke', 'var(--muted)').attr('opacity', 0.6).attr('d', `M${q.x * 1.02},${-Math.cos(q.a) * R * 1.02}L${x2},${q.ly}h${sx * 4}`);
      g.append('text').attr('class', 'al-l').attr('x', x2 + sx * 7).attr('y', q.ly + 4).attr('text-anchor', q.r ? 'start' : 'end').text(`${q.d.data.k} · ${o.pct ? (q.d.data.v / tot * 100).toFixed(0) + '%' : fmt(q.d.data.v)}`);
    });
  }
  function hbars(id, items, o = {}) {
    if (!items.length) return empty(id);
    const rh = 27, H = items.length * rh + 6, [svg, W] = svgOf(id, H), lw = o.lw || Math.min(310, W * 0.5), x = d3.scaleLinear([0, d3.max(items, d => d.v)], [0, W - lw - 46]);
    const max = Math.floor(lw / 7);
    items.forEach((d, i) => {
      const y = i * rh + 3;
      svg.append('text').attr('class', 'al-l').attr('x', lw - 10).attr('y', y + 15).attr('text-anchor', 'end').text(d.k.length > max ? d.k.slice(0, max - 1) + '…' : d.k);
      hover(svg.append('rect').datum(d).attr('x', lw).attr('y', y + 2).attr('height', rh - 9).attr('width', Math.max(2, x(d.v))).attr('rx', 4).attr('fill', d.c), q => `<b>${esc(q.k)}</b>${row(q.c, `${fmt(q.v)} ${o.unit}`)}`);
      if (vals()) svg.append('text').attr('class', 'al-v').attr('x', lw + x(d.v) + 7).attr('y', y + 15).text(fmt(d.v));
    });
  }
  function stacked(id, rows) {
    const G = count(rows, r => r.grid); if (!G.length) return empty(id);
    const H = 300, [svg, W] = svgOf(id, H), l = 34, x = d3.scaleBand(G.map(g => g[0]), [l, W - 6]).padding(0.42), y = d3.scaleLinear([0, G[0][1]], [H - 30, 20]).nice(4);
    axis(svg, y, l, W - 6);
    G.forEach(([g, tot]) => {
      let a = 0; const w = Math.min(x.bandwidth(), 54), x0 = x(g) + (x.bandwidth() - w) / 2, num = s => rows.filter(r => r.grid === g && r.status === s).length;
      ['New', 'Repeat'].forEach(s => {
        const n = num(s); if (!n) return;
        hover(svg.append('rect').datum(g).attr('x', x0).attr('width', w).attr('y', y(a + n)).attr('height', Math.max(1, y(a) - y(a + n) - 1)).attr('rx', 3).attr('fill', statCol(s)),
          () => `<b>${esc(g)}: ${tot} sites</b>${['New', 'Repeat'].map(k => row(statCol(k), `${k}: ${num(k)}`)).join('')}`);
        if (vals() && y(a) - y(a + n) > 15) svg.append('text').attr('class', 'al-in').attr('x', x0 + w / 2).attr('y', (y(a) + y(a + n)) / 2 + 4).attr('text-anchor', 'middle').text(n);
        a += n;
      });
      svg.append('text').attr('class', 'al-g').attr('x', x0 + w / 2).attr('y', H - 8).attr('text-anchor', 'middle').text(g);
    });
  }

  /* ---------- map ---------- */
  const BLANK = () => ({ version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': dark() ? '#0B1712' : '#EEF2F0' } }] });
  function sitesOf(rows, col, label, value) {
    const by = d3.group(rows.filter(r => r.lat != null), r => r.site);
    return { type: 'FeatureCollection', features: [...by].map(([s, q]) => {
      const c = count(q, label);
      return { type: 'Feature', geometry: { type: 'Point', coordinates: [q[0].lon, q[0].lat] },
        properties: { site: s, n: q.length, v: value ? d3.sum(q, value) : q.length, c: col(c[0][0]), t: c[0][0] + (c.length > 1 ? ` +${c.length - 1}` : '') } };
    }) };
  }
  const box = fc => { const b = new maplibregl.LngLatBounds(); fc.features.forEach(f => b.extend(f.geometry.coordinates)); return b; };
  const say = t => { $('al-off').textContent = t; $('al-off').hidden = !t; };
  function drawMap(fc, heat, html) {
    const el = $('al-map'); if (!el) return;
    say(fc.features.length ? '' : 'No site to show on the map.');
    if (MAP && MAP.el === el) {
      MAP.fc = fc; MAP.html = html;
      if (MAP.ready) { MAP.m.getSource('s').setData(fc); if (MAP.m.getSource('names')) MAP.m.getSource('names').setData(fc); if (fc.features.length) MAP.m.fitBounds(box(fc), { padding: 46, maxZoom: 12.5, duration: 700 }); }
      return;
    }
    if (MAP) MAP.m.remove(); MAP = null;
    if (!window.maplibregl) return say('The map library did not load.');
    let m;
    try {
      m = new maplibregl.Map({ container: el, style: `https://basemaps.cartocdn.com/gl/${dark() ? 'dark-matter' : 'voyager'}-gl-style/style.json`, center: [73.9, 31], zoom: 6.6,
        attributionControl: { compact: true }, preserveDrawingBuffer: true, dragRotate: false });
    } catch (e) { console.error(e); return say('This browser cannot draw the map (WebGL is off).'); }
    const S = MAP = { m, el, fc, html, ready: false }; let blank = false;
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    const plain = () => { if (!S.ready && !blank) { blank = true; m.setStyle(BLANK()); } };       /* no internet: the sites on a plain background */
    m.on('error', plain); setTimeout(() => { if (MAP === S) plain(); }, 12000);
    m.on('style.load', () => {
      if (S.ready) return; S.ready = true;
      /* the font of the town names, which the map has loaded already */
      const fonts = (m.getStyle().layers || []).filter(l => l.type === 'symbol' && l.layout && Array.isArray(l.layout['text-font']) && !/italic/i.test(l.layout['text-font'].join()));
      const named = fonts.find(l => l.id === 'place_town') || fonts[0];
      m.addSource('s', { type: 'geojson', data: S.fc });
      if (heat) m.addLayer({ id: 'heat', type: 'heatmap', source: 's', paint: {
        'heatmap-weight': ['interpolate', ['linear'], ['get', 'v'], 0, 0.35, d3.max(S.fc.features, f => f.properties.v) || 1, 1],
        'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 6, 20, 11, 44], 'heatmap-intensity': 1.1, 'heatmap-opacity': 0.85,
        'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(123,97,255,0)', 0.2, 'rgba(123,97,255,.55)', 0.45, '#C0267E', 0.7, '#F0442E', 1, '#FFE93B'] } });
      m.addLayer({ id: 'dot', type: 'circle', source: 's', paint: { 'circle-color': ['get', 'c'], 'circle-radius': heat ? 5 : ['interpolate', ['linear'], ['get', 'n'], 1, 7, 6, 13],
        'circle-stroke-color': '#fff', 'circle-stroke-width': 1.6, 'circle-opacity': 0.92 } });
      /* the names have their own source: a font that does not load can never hide the sites */
      if (named) m.addSource('names', { type: 'geojson', data: S.fc });
      if (named) m.addLayer({ id: 'name', type: 'symbol', source: 'names', layout: { 'text-field': ['get', 't'], 'text-font': named.layout['text-font'], 'text-size': 12, 'text-offset': [0, -1.1], 'text-anchor': 'bottom' },
        paint: { 'text-color': dark() ? '#fff' : '#0A1A10', 'text-halo-color': dark() ? '#04110B' : '#fff', 'text-halo-width': 1.6 } });
      if (S.fc.features.length) m.fitBounds(box(S.fc), { padding: 46, maxZoom: 12.5, duration: 0 });
      const pop = new maplibregl.Popup({ closeButton: false, className: 'al-pop', maxWidth: '320px', offset: 12 });
      const at = e => { m.getCanvas().style.cursor = 'pointer'; const f = e.features[0]; pop.setLngLat(f.geometry.coordinates).setHTML(S.html(f.properties.site)).addTo(m); };
      m.on('mousemove', 'dot', at); m.on('click', 'dot', at); m.on('mouseleave', 'dot', () => { m.getCanvas().style.cursor = ''; pop.remove(); });
    });
  }

  /* ---------- filters ---------- */
  const source = () => DATA[SEC === 'al' ? 'alarms' : SEC];
  const pass = (r, skip) => (skip === 'cat' || !F.cat || r.cat === F.cat) && (F.sub === 'All' || r.sub === F.sub) && (F.grid === 'All' || r.grid === F.grid) && (F.status === 'All' || r.status === F.status)
    && (!r.at || ((!F.from || r.at.slice(0, 10) >= F.from) && (!F.to || r.at.slice(0, 10) <= F.to)));
  const rowsNow = skip => source().filter(r => pass(r, skip));
  const sel = (k, label, list) => `<label class="ctr-f"><span>${label}</span><select data-k="${k}" class="${F[k] !== 'All' ? 'on' : ''}">${['All', ...list].map(v => `<option${v === F[k] ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select></label>`;
  const date = (k, label) => `<label class="ctr-f"><span>${label}</span><input type="date" data-k="${k}" min="${DATA.from}" max="${DATA.to}" value="${F[k] || DATA[k]}"></label>`;
  function filters() {
    const all = source(), subs = [...new Set(all.map(r => r.sub))].sort(), grids = [...new Set(all.filter(r => F.sub === 'All' || r.sub === F.sub).map(r => r.grid))].sort();
    return (SEC === 'al' ? date('from', 'From') + date('to', 'To') : '') + sel('sub', 'Sub-region', subs) + sel('grid', 'Grid', grids) + sel('status', 'New / repeat', ['New', 'Repeat'])
      + `<button type="button" class="ctr-reset" id="al-reset"${Object.keys(F0).some(k => F[k] !== F0[k]) ? '' : ' disabled'}>Reset</button>`;
  }
  const card = (cls, title, body, extra = '') => `<article class="card ${cls}"><div class="head"><h2>${title}</h2>${extra}</div>${body}</article>`;
  const key = items => `<div class="al-key">${items.map(i => `<span><i style="background:${i[1]}"></i>${esc(i[0])}</span>`).join('')}</div>`;
  const statKey = () => key([['New', statCol('New')], ['Repeat', statCol('Repeat')]]);
  const mapCard = t => card('c6 al-mapc', t, '<div class="al-mapw"><div id="al-map"></div><p id="al-off" class="al-off" hidden></p></div>');
  const ch = id => `<div class="al-ch" id="${id}"></div>`;

  /* ---------- page ---------- */
  function shell() {
    const al = SEC === 'al', W = al ? DATA.week : DATA.land_week, Y = al ? DATA.year : DATA.land_year;
    VIEW.innerHTML = `<div class="ctr al">
      <div class="ctr-bar"><div class="ctr-views">${Object.keys(TITLE).map(k => `<button type="button" class="vchip${k === SEC ? ' on' : ''}" data-sec="${k}">${TITLE[k]}</button>`).join('')}</div>
        <span class="ctr-count"><b>Week ${W}, ${Y}</b>${al ? ` · alarms of ${day(DATA.from)} to ${day(DATA.to)}` : ''}</span></div>
      <div class="ctr-fs" id="al-f"></div>
      ${al ? `<div class="grid"><div class="al-left"><div class="al-tiles" id="al-t"></div><div class="al-cats" id="al-c" role="group" aria-label="Category"></div>
          ${card('', 'Alarms by grid and category', '<div id="al-key"></div>' + ch('al-grid'))}</div>${mapCard('Alarm sites by category')}</div>
        <div class="grid">${card('c6', 'New and repeat alarms by grid', statKey() + ch('al-nr'))}${card('c6', 'Alarms by sub-region and week', ch('al-week'))}</div>
        <div class="grid">${card('c5', 'Alarms by week', ch('al-pie'))}${card('c7', 'Top 10 alarm names', ch('al-name'))}</div>`
      : `<div class="grid"><div class="al-left"><div class="al-tiles" id="al-t"></div>${card('', 'Sites by grid', statKey() + ch('al-grid'))}</div>${mapCard(SEC === 'pl' ? 'Packet loss count &gt; 0.5' : 'TNL drops &gt; 100')}</div>
        <div class="grid">${card('c4', 'Sites by sub-region', ch('al-sub'))}${card('c4', 'Impacted grids', ch('al-ig'))}${card('c4', 'Sites by city', ch('al-city'))}</div>`}
      <div class="grid">${card('c12', al ? 'Alarm list' : 'Site list', '<div class="al-tw" id="al-tab" tabindex="0"></div>', `<input type="search" id="al-q" placeholder="Search site, grid${al ? ' or alarm' : ' or city'}" aria-label="Search the list" value="${esc(Q)}">`)}</div>
    </div>`;
    update();
  }
  const tiles = L => { $('al-t').innerHTML = L.map((t, i) => `<div class="al-tile${i ? '' : ' big'}"><b>${t[1]}</b><span>${t[0]}</span></div>`).join(''); };

  function alarms(rows) {
    const nN = rows.filter(r => r.status === 'New').length, W = DATA.weeks, last = W[W.length - 1], lab = h => (h.year === last.year ? '' : `${h.year} `) + `Week ${h.week}`;
    tiles([['Alarms', fmt(rows.length)], ['New', fmt(nN)], ['Repeat', fmt(rows.length - nN)], ['Sites', fmt(new Set(rows.map(r => r.site)).size)]]);
    const per = new Map(count(rowsNow('cat'), r => r.cat)), order = cats();
    $('al-c').innerHTML = order.map(c => `<button type="button" data-cat="${esc(c)}" aria-pressed="${F.cat === c}" class="${F.cat === c ? 'on' : F.cat ? 'dim' : ''}" style="--c:${catCol(c)}"${per.get(c) || F.cat === c ? '' : ' disabled'}><span>${esc(c)}</span><b>${per.get(c) || 0}</b></button>`).join('');
    const G = d3.groups(rows, r => r.grid).sort((a, b) => d3.ascending(a[0], b[0]));
    grouped('al-grid', G.map(([g, q]) => ({ g, bars: count(q, r => r.cat).sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]))
      .map(([k, v]) => ({ k, v, c: catCol(k), tip: `<b>${esc(g)}</b>${row(catCol(k), `${esc(k)}: ${v} of ${q.length} alarms`)}` })) })),
    { h: 330, click: (g, k) => { const same = F.grid === g && F.cat === k; set({ grid: same ? 'All' : g, cat: same ? '' : k }); } });
    $('al-key').innerHTML = key(order.filter(c => rows.some(r => r.cat === c)).map(c => [c, catCol(c)]));
    grouped('al-nr', G.map(([g, q]) => ({ g, bars: ['New', 'Repeat'].map(k => ({ k, v: q.filter(r => r.status === k).length, c: statCol(k) })).filter(b => b.v)
      .map(b => ({ ...b, tip: `<b>${esc(g)}</b>${row(b.c, `${b.k}: ${b.v} of ${q.length} alarms`)}` })) })), { h: 340 });
    /* the weeks hold totals per sub-region only, so of the filters just the sub-region applies here */
    const subs = [...new Set(W.flatMap(h => Object.keys(h.subs)))].sort().filter(s => F.sub === 'All' || s === F.sub), OR = '#E66C37';
    grouped('al-week', subs.map(s => ({ g: s, bars: W.map(h => ({ k: lab(h), v: h.subs[s] || 0, c: OR, o: h === last ? 1 : 0.5, tip: `<b>${s}</b>${row(OR, `${lab(h)}: ${fmt(h.subs[s] || 0)} alarms`)}` })) })), { h: 366, names: true });
    const P = ['#5B9BE6', '#D9A441', '#2E9DB8', '#A46BB5', '#E08AC0', '#8D7FA8', '#6DB37F', '#7A8F8C'];
    donut('al-pie', W.map((h, i) => ({ k: lab(h), v: d3.sum(subs, s => h.subs[s] || 0), c: h === last ? OR : P[i % P.length] })), { h: 290, unit: 'alarms' });
    const own = new Map(d3.groups(rows, r => r.alarm).map(([k, q]) => [k, count(q, r => r.cat)[0][0]]));       /* a name can have two categories: the colour of the larger one */
    hbars('al-name', count(rows, r => r.alarm).slice(0, 10).map(([k, v]) => ({ k, v, c: catCol(own.get(k)) })), { unit: 'alarms' });
    drawMap(sitesOf(rows, catCol, r => r.cat), false, s => {
      const q = rowsNow().filter(r => r.site === s); if (!q.length) return '';
      return `<b>${esc(q[0].name)}</b><small>Site ${esc(s)} · ${esc(q[0].grid)} · ${esc(q[0].city)}</small>${q.slice(0, 8).map(r => row(catCol(r.cat), `${esc(r.alarm)} · ${esc(r.status)}`)).join('')}${q.length > 8 ? `<small>and ${q.length - 8} more</small>` : ''}`;
    });
  }
  function transmission(rows) {
    const unit = SEC === 'pl' ? 'Count &gt; 0.5' : 'Drops &gt; 100', nN = rows.filter(r => r.status === 'New').length;
    tiles([['Sites', fmt(rows.length)], ['New', fmt(nN)], ['Repeat', fmt(rows.length - nN)], [unit, fmt(d3.sum(rows, r => r.v))]]);
    stacked('al-grid', rows);
    donut('al-sub', count(rows, r => r.sub).map(([k, v]) => ({ k, v, c: subCol(k) })), { unit: 'sites', pct: true });
    const C10 = ['#E044A7', '#E66C37', '#1AA03C', '#8A1C9C', '#64748B', '#2EB8A6', '#118DFF', '#6B4FC0', '#B45309', '#0891B2'];
    donut('al-ig', count(rows, r => r.grid).map(([k, v], i) => ({ k, v, c: C10[i % 10] })), { unit: 'sites', pct: true });
    hbars('al-city', count(rows, r => r.city).slice(0, 9).map(([k, v]) => ({ k, v, c: statCol('New') })), { unit: 'sites', lw: 150 });
    drawMap(sitesOf(rows, statCol, r => r.status, r => r.v), true, s => {
      const r = rowsNow().find(q => q.site === s); if (!r) return '';
      return `<b>${esc(r.name)}</b><small>Site ${esc(s)} · ${esc(r.grid)} · ${esc(r.city)}</small>${row(statCol(r.status), `${esc(r.status)} · ${unit}: ${fmt(r.v)}`)}`;
    });
  }
  function update() {
    if (F.grid !== 'All' && F.sub !== 'All' && !source().some(r => r.grid === F.grid && r.sub === F.sub)) F.grid = 'All';
    const rows = rowsNow(); $('al-f').innerHTML = filters();
    if (SEC === 'al') alarms(rows); else transmission(rows);
    table();
  }
  function table() {
    const q = Q.trim().toLowerCase(), al = SEC === 'al', rows = rowsNow().filter(r => !q || [r.site, r.name, r.grid, r.city, r.alarm, r.cat].some(v => v && v.toLowerCase().includes(q)));
    const chip = r => `<em class="al-st ${r.status === 'New' ? 'n' : 'r'}">${esc(r.status)}</em>`;
    const head = al ? ['Occurred on', 'Site', 'Sub-region', 'Grid', 'Category', 'Alarm', 'Severity', 'Status'] : ['Site', 'Sub-region', 'Grid', 'City', 'Status', SEC === 'pl' ? 'Count &gt; 0.5' : 'Drops &gt; 100'];
    $('al-tab').innerHTML = !rows.length ? '<div class="empty-note">Nothing matches these filters.</div>'
      : `<table><thead><tr>${head.map((h, i) => `<th${!al && i === 5 ? ' class="num"' : ''}>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => (al
        ? `<tr><td class="nw">${day(r.at).slice(0, -5)}, ${r.at.slice(11)}</td><td>${esc(r.name)}</td><td class="nw">${esc(r.sub)}</td><td>${esc(r.grid)}</td><td class="nw"><i style="background:${catCol(r.cat)}"></i>${esc(r.cat)}</td><td>${esc(r.alarm)}</td><td>${esc(r.sev)}</td><td>${chip(r)}</td></tr>`
        : `<tr><td>${esc(r.name)}</td><td class="nw">${esc(r.sub)}</td><td>${esc(r.grid)}</td><td>${esc(r.city)}</td><td>${chip(r)}</td><td class="num">${fmt(r.v)}</td></tr>`)).join('')}</tbody></table>`;
  }
  function set(p) { Object.assign(F, p); update(); }

  document.addEventListener('change', e => {
    const k = e.target.dataset && e.target.dataset.k; if (!k || !e.target.closest('#al-f')) return;
    set({ [k]: (k === 'from' || k === 'to') && e.target.value === DATA[k] ? '' : e.target.value });
    const n = document.querySelector(`#al-f [data-k="${k}"]`); if (n) n.focus();
  });
  document.addEventListener('input', e => { if (e.target.id === 'al-q') { Q = e.target.value; table(); } });
  const here = () => location.hash === '#alarms' && DATA && VIEW && $('al-f');
  document.addEventListener('click', e => {
    const s = e.target.closest('[data-sec]'), c = e.target.closest('#al-c [data-cat]');
    if (s && VIEW && VIEW.contains(s)) { SEC = s.dataset.sec; F = { ...F0 }; Q = ''; shell(); VIEW.querySelector(`[data-sec="${SEC}"]`).focus(); }
    else if (c) { const k = c.dataset.cat; set({ cat: F.cat === k ? '' : k }); const b = document.querySelector(`#al-c [data-cat="${CSS.escape(k)}"]`); if (b) b.focus(); }
    else if (e.target.closest('#al-reset')) set({ ...F0 });
    else if (e.target.closest('#vals')) setTimeout(() => { if (here()) update(); }, 0);
  });
  let rz; window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (here()) update(); }, 200); });
  window.addEventListener('hashchange', () => { if (location.hash !== '#alarms' && MAP) { MAP.m.remove(); MAP = null; } });
  new MutationObserver(() => setTimeout(() => { if (here()) { const y = scrollY; shell(); scrollTo(0, y); } }, 30)).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  function mount(view) {
    VIEW = view; if (DATA) return shell();
    view.innerHTML = '<div class="empty-note">Loading the critical alarms…</div>';
    loading = loading || fetch($('alarms-url').value, { credentials: 'same-origin' }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
    loading.then(d => { DATA = d; if (location.hash === '#alarms') shell(); })
      .catch(e => { console.error(e); view.innerHTML = `<div class="empty-note">The critical alarms could not be loaded (${esc(e.message)}).</div>`; loading = null; });
  }
  window.AlarmsTab = { mount };
})();
