/* NWD Fuel & CP tab. Data: data/fuel_cp.json (tools/build_fuel_cp.py). Cards and chips come from cross.css. */
(function () {
  'use strict';
  const MET = [
    { k: 'fuel_ltrs', name: 'Fuel consumption', site: 'Ltrs/site', total: 'Ltrs', color: '#0D9488', tone: 't-teal' },
    { k: 'cp_kwh', name: 'CP consumption', site: 'KWh/site', total: 'KWh', color: '#2563EB', tone: 't-blue' },
    { k: 'fuel_pkr', name: 'Fuel cost', site: 'PKR/site', total: 'PKR', color: '#EA580C', tone: 't-coral' },
    { k: 'cp_pkr', name: 'CP energy cost', site: 'PKR/site', total: 'PKR', color: '#7C3AED', tone: 't-gold' }];
  const SEG = { combined: 'Access + Core', access: 'Access', core: 'Core' };
  const TREE = { Central: ['Central-A', 'Central-B', 'Central-1', 'Central-2', 'Central-3', 'Central-4', 'Central-5', 'Central-6'],
    North: ['North-1', 'North-2', 'North-3', 'North-4'], South: ['South-1', 'South-2', 'South-3', 'South-4'], NWD: [] };
  /* buttons on each comparison plot: which areas it shows */
  const GROUPS = { regions: { name: 'All regions', areas: ['Central', 'North', 'South', 'NWD'] },
    Central: { name: 'Central', areas: TREE.Central.filter(a => !/-[AB]$/.test(a)) },
    ab: { name: 'Central A / B', areas: ['Central-A', 'Central-B'] },
    North: { name: 'North', areas: TREE.North }, South: { name: 'South', areas: TREE.South } };
  const st = { seg: 'combined', basis: 'site', area: 'Central', plot: {} };
  const group = m => st.plot[m.k] || (GROUPS[st.area.split('-')[0]] ? st.area.split('-')[0] : 'regions');
  let DATA = null, loading = null, view = null, C0 = null, charts = [];

  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = (v, d = 0) => (v == null ? '–' : v.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d }));
  const short = v => (v == null ? '–' : Math.abs(v) >= 1e9 ? fmt(v / 1e9, 2) + 'B' : Math.abs(v) >= 1e6 ? fmt(v / 1e6, 2) + 'M' : Math.abs(v) >= 1e4 ? fmt(v / 1e3, 1) + 'K' : fmt(v, Math.abs(v) < 100 ? 1 : 0));
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const lab = m => `${MON[+m.slice(5) - 1]}-${m.slice(2, 4)}`;
  const year = () => +DATA.period.slice(0, 4);
  const months = y => DATA.months.filter(m => +m.slice(0, 4) === y);
  const row = (metric, area, kind) => ((DATA.data[st.seg] || {})[`${kind || st.basis}.${metric}`] || {})[area || st.area] || null;
  const at = (r, m) => (r && r.m[m] != null ? r.m[m] : null);
  const change = (a, b) => (a == null || !b ? null : (a - b) / b);
  /* for fuel and energy a rise is bad (red), a fall is good (green) */
  const delta = d => (d == null ? '<span class="fc-d">–</span>' : `<span class="fc-d ${d > 0.0005 ? 'up' : d < -0.0005 ? 'down' : ''}">${d > 0 ? '▲ +' : d < 0 ? '▼ ' : ''}${fmt(d * 100, 1)}%</span>`);
  const unit = m => (st.basis === 'site' ? m.site : m.total);

  function heroes() {
    const last = DATA.period, prev = DATA.months[DATA.months.length - 2], ly = `${year() - 1}${last.slice(4)}`;
    const cards = MET.map(m => {
      const r = row(m.k), v = at(r, last), yoy = change(v, at(r, ly)), mom = change(v, at(r, prev));
      const p = d => (d == null ? '–' : `${d > 0 ? '+' : ''}${fmt(d * 100, 1)}%`);
      return { v: short(v), l: m.name, sub: `${unit(m)} · YoY ${p(yoy)} · MoM ${p(mom)}`, tone: m.tone, sparkColor: m.color };
    });
    const count = k => at(row(k, st.area, 'count'), last);
    cards.push({ v: fmt(count('dg')), l: 'DG count', sub: lab(last), tone: 't-rose', sparkColor: '#E11D48' });
    cards.push({ v: fmt(count('sites')), l: 'Billing sites', sub: lab(last), tone: 't-green', sparkColor: '#16A34A' });
    C0.kpis(cards);
  }

  const card = (cls, title, body, note) => `<article class="card ${cls} fc-card"><div class="head"><h2>${title}</h2>${note ? `<span class="badge neutral">${note}</span>` : ''}</div>${body}</article>`;
  const chips = (key, list, cur, names) => list.map(v => `<button type="button" class="vchip${v === cur ? ' on' : ''}" data-${key}="${v}">${names ? names[v] : v}</button>`).join('');

  function filters() {
    const region = st.area.split('-')[0];
    return `<div class="fc-bar">
      <div><span>Segment</span>${chips('seg', Object.keys(SEG), st.seg, SEG)}</div>
      <div><span>Values</span>${chips('basis', ['site', 'total'], st.basis, { site: 'Per site', total: 'Total' })}</div>
      <div><span>Region</span>${chips('region', Object.keys(TREE), region)}</div>
      <div class="fc-sub"><span>Area</span><button type="button" class="vchip${st.area === region ? ' on' : ''}" data-area="${region}">All ${region}</button>${chips('area', TREE[region], st.area)}</div></div>`;
  }

  function areaTable() {
    const areas = Object.keys(TREE).flatMap(r => [r, ...TREE[r]]), last = DATA.period;
    const head = MET.map(m => `<th>${m.name}<small>${unit(m)} · ${lab(last)}</small></th><th>Pre vs Post</th>`).join('');
    const body = areas.map(a => `<tr class="${TREE[a] ? 'fc-reg' : ''}${a === st.area ? ' fc-on' : ''}" data-pick="${a}"><td>${a}</td>${MET.map(m => {
      const r = row(m.k, a); return `<td>${short(at(r, last))}</td><td>${delta(r ? r.delta : null)}</td>`; }).join('')}</tr>`).join('');
    return `<div class="tscroll fc-scroll"><table class="tbl fc-tbl"><thead><tr><th>Area</th>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
  }

  function opexTable() {
    const O = DATA.opex;
    const show = (r, v) => (v == null ? '–' : /%|availability|efficiency\b.*variance|Variance/i.test(r.metric) && Math.abs(v) <= 1.5 ? fmt(v * 100, 2) + '%' : fmt(v, Math.abs(v) < 100 ? 2 : 0));
    let group = '';
    const body = O.rows.map(r => {
      const g = r.group !== group ? `<tr class="fc-grp"><td colspan="${O.areas.length + 1}">${esc(group = r.group)}</td></tr>` : '';
      return g + `<tr><td>${esc(r.metric)}${r.basis ? `<small>${esc(r.basis)}</small>` : ''}</td>${r.v.map(v => `<td>${show(r, v)}</td>`).join('')}</tr>`;
    }).join('');
    return `<div class="tscroll fc-scroll"><table class="tbl fc-tbl"><thead><tr><th>Metric</th>${O.areas.map(a => `<th>${esc(a)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`;
  }

  function apex(id, height, options) {
    const host = document.getElementById(id);
    if (!options.series.some(s => s.data.some(v => v != null))) { host.innerHTML = '<div class="empty-note">No values in the workbook for this selection.</div>'; return; }
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    const c = new ApexCharts(host, Object.assign({ theme: { mode: dark ? 'dark' : 'light' }, legend: { position: 'top', horizontalAlign: 'right' },
      grid: { borderColor: 'rgba(128,128,128,.18)', strokeDashArray: 4 }, stroke: { show: true, width: 2, colors: ['transparent'] } }, options,
      { chart: Object.assign({ type: 'bar', height, toolbar: { show: false }, background: 'transparent', fontFamily: 'inherit' }, options.chart) }));
    c.render(); charts.push(c);
  }

  function draw() {
    const y = year(), now = months(y), names = now.map(m => MON[+m.slice(5) - 1]), values = window.__vals !== false;
    MET.forEach(m => {
      const r = row(m.k);
      apex('fc-t-' + m.k, 300, { series: [{ name: String(y - 1), data: now.map(x => at(r, `${y - 1}${x.slice(4)}`)) }, { name: String(y), data: now.map(x => at(r, x)) }],
        colors: ['#CBD5E1', m.color], xaxis: { categories: names }, yaxis: { labels: { formatter: short } },
        plotOptions: { bar: { borderRadius: 4, columnWidth: '72%', dataLabels: { position: 'center', orientation: 'vertical' } } },
        dataLabels: { enabled: values, enabledOnSeries: [1], formatter: v => (v == null ? '' : short(v)), offsetY: 0, style: { fontSize: '10px', fontWeight: 800, colors: ['#fff'] } },
        tooltip: { shared: true, intersect: false, y: { formatter: v => (v == null ? '–' : `${fmt(v)} ${unit(m)}`) } } });
    });
    MET.forEach(drawAreas);
  }

  const areaCharts = {};
  function drawAreas(m) {
    const y = year(), values = window.__vals !== false, areas = GROUPS[group(m)].areas;
    const old = areaCharts[m.k];
    if (old) { charts = charts.filter(c => c !== old); try { old.destroy(); } catch (e) { /* already gone */ } delete areaCharts[m.k]; }
    document.getElementById('fc-a-' + m.k).innerHTML = '';
    const before = charts.length;
    apex('fc-a-' + m.k, Math.max(areas.length, 4) * 52 + 70, { series: [{ name: `Jan–Nov ${y - 1}`, data: areas.map(a => (row(m.k, a) || {}).pre ?? null) }, { name: `Jan–Nov ${y}`, data: areas.map(a => (row(m.k, a) || {}).post ?? null) }],
      colors: ['#CBD5E1', m.color], xaxis: { categories: areas, labels: { formatter: short } },
      plotOptions: { bar: { horizontal: true, borderRadius: 3, barHeight: '76%' } },
      dataLabels: { enabled: values, textAnchor: 'start', formatter: v => (v == null ? '' : short(v)), offsetX: 4, style: { fontSize: '10px', fontWeight: 800, colors: ['#0F172A'] } },
      tooltip: { shared: true, intersect: false, y: { formatter: v => (v == null ? '–' : `${fmt(v)} ${unit(m)}`) } } });
    if (charts.length > before) areaCharts[m.k] = charts[charts.length - 1];
  }

  function render() {
    if (!view || location.hash !== '#fuelcp') return;
    charts.splice(0).forEach(c => { try { c.destroy(); } catch (e) { /* already gone */ } });
    Object.keys(areaCharts).forEach(k => delete areaCharts[k]);
    try {
      heroes();
      const y = year();
      view.innerHTML = `<div class="fc">${filters()}
        <section class="grid">${MET.map(m => card('c6', `${m.name} · ${st.area}`, `<div class="chart" id="fc-t-${m.k}"></div>`, `${unit(m)} · Jan–Nov ${y - 1} vs ${y}`)).join('')}</section>
        <section class="grid">${MET.map(m => card('c6', `${m.name} by sub-region`, `<div class="fc-pick">${Object.entries(GROUPS).map(([k, g]) => `<button type="button" class="vchip${k === group(m) ? ' on' : ''}" data-plot="${m.k}" data-group="${k}">${g.name}</button>`).join('')}</div><div class="chart" id="fc-a-${m.k}"></div>`, `${unit(m)} · monthly average`)).join('')}</section>
        <section class="grid">${card('c12', 'Area comparison', areaTable(), 'click a row to select the area')}</section>
        <section class="grid">${card('c12', `Nationwide OPEX metrics · Jan–Nov ${y}`, opexTable(), 'from the OPEX summary sheet')}</section></div>`;
      draw();
    } catch (e) { console.error('Fuel & CP', e); view.innerHTML = `<div class="empty-note">This page could not be drawn: ${esc(e.message)}</div>`; }
  }

  function mount(C, el) {
    C0 = C; view = el;
    if (DATA) return render();
    view.innerHTML = '<div class="empty-note">Loading the Fuel & CP data…</div>';
    const url = (document.getElementById('fuelcp-url') || {}).value;
    loading = loading || fetch(url, { credentials: 'same-origin' }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
    loading.then(d => { DATA = d; render(); })
      .catch(e => { loading = null; view.innerHTML = `<div class="empty-note">Fuel & CP data could not be loaded (${esc(e.message)}).</div>`; });
  }

  const redraw = () => { if (location.hash === '#fuelcp' && DATA) { const at = window.scrollY; render(); window.scrollTo(0, at); } };
  document.addEventListener('click', e => {
    if (e.target.closest('#vals')) { setTimeout(redraw, 0); return; }
    if (!view || !e.target.closest('.fc')) return;
    const b = e.target.closest('[data-seg],[data-basis],[data-region],[data-area],[data-pick],[data-plot]'); if (!b) return;
    const d = b.dataset;
    if (d.plot) {   /* only that plot changes */
      st.plot[d.plot] = d.group;
      b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
      drawAreas(MET.find(m => m.k === d.plot));
      return;
    }
    if (d.region || d.area || d.pick) st.plot = {};   /* a new area: the plots follow its region again */
    if (d.seg) st.seg = d.seg; else if (d.basis) st.basis = d.basis; else st.area = d.region || d.area || d.pick;
    redraw();
  });
  new MutationObserver(() => setTimeout(redraw, 30)).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  window.FuelCp = { mount };
})();
