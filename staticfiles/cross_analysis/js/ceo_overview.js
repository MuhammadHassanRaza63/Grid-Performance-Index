/* CEO Executive Performance Overview — 4 plots built from tracker.json (via /api/ceo-overview/). */
(function () {
  "use strict";
  const URL_ = window.CEO_OVERVIEW_URL;
  let root = document.getElementById("ceo-overview");

  const $ = id => document.getElementById(id);
  const fmt = (n, d = 0) => Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const dark = () => document.documentElement.dataset.theme !== "light";

  const SR_COLORS = ["#38BDF8", "#34D399", "#F59E0B", "#A78BFA", "#F472B6", "#94A3B8"];
  const COL = { rev: "#38BDF8", avail: "#2DD4A0", ls: "#F59E0B", fuel: "#F472B6" };
  const BANDS = [
    { key: "hi",   label: "≥ 99.0%",     color: "#16A34A", test: a => a >= 99 },
    { key: "mid",  label: "98.5 – 99.0%", color: "#FACC15", test: a => a >= 98.5 && a < 99 },
    { key: "low",  label: "98.0 – 98.5%", color: "#F97316", test: a => a >= 98 && a < 98.5 },
    { key: "crit", label: "< 98.0%",     color: "#DC2626", test: a => a < 98 }
  ];

  const S = {
    data: null, charts: {}, showValues: true, mode: "avail",
    hidden: { c1: new Set(), c2: new Set(), c3: new Set(), c4avail: new Set(), c4region: new Set() }
  };

  /* ---------- helpers ---------- */
  const fore = () => (dark() ? "#9AA7BD" : "#5B6676");
  const ink = () => (dark() ? "#E6ECF5" : "#1B2433");
  const edge = () => (dark() ? "#1B2433" : "#FFFFFF");
  const srColor = {};              // sub-region name -> colour (stable)

  function base(height) {
    const d = dark();
    return {
      chart: { height, background: "transparent", foreColor: fore(), fontFamily: "inherit", toolbar: { show: false }, animations: { enabled: true, speed: 400 } },
      grid: { borderColor: d ? "rgba(255,255,255,.08)" : "#E8EDF3", strokeDashArray: 4, padding: { left: 6, right: 10 } },
      legend: { show: false },
      theme: { mode: d ? "dark" : "light" },
      tooltip: { theme: d ? "dark" : "light" },
      noData: { text: "No data for the current selection", style: { color: fore() } }
    };
  }

  function destroy(id) { if (S.charts[id]) { try { S.charts[id].destroy(); } catch (_) {} delete S.charts[id]; } }

  function mount(id, opts, hiddenSet) {
    const el = $(id);
    if (!el) return;
    if (!window.ApexCharts) { el.innerHTML = '<div class="ceo-error">Chart library could not be loaded. Check the network and reload.</div>'; return; }
    destroy(id);
    const ch = new ApexCharts(el, opts);
    S.charts[id] = ch;
    ch.render().then(() => { if (hiddenSet) hiddenSet.forEach(n => { try { ch.hideSeries(n); } catch (_) {} }); });
  }

  /* interactive legend: items = [{key,label,color,type}] ; onToggle(key, nowHidden) */
  function legend(id, items, hiddenSet, onToggle) {
    const host = $(id);
    if (!host) return;
    const paint = () => {
      host.innerHTML = items.map(i =>
        `<button type="button" class="ceo-lg${hiddenSet.has(i.key) ? " off" : ""}" data-k="${esc(i.key)}" aria-pressed="${!hiddenSet.has(i.key)}" title="Click to ${hiddenSet.has(i.key) ? "show" : "hide"}"><i class="${i.type || "sq"}" style="background:${i.color}"></i>${esc(i.label)}</button>`
      ).join("");
    };
    host.onclick = e => {
      const b = e.target.closest(".ceo-lg");
      if (!b) return;
      const k = b.dataset.k;
      hiddenSet.has(k) ? hiddenSet.delete(k) : hiddenSet.add(k);
      paint();
      onToggle(k, hiddenSet.has(k));
    };
    paint();
  }

  /* ---------- chart 1 & 2: column + line, dual axis ---------- */
  function combo(chartId, legendId, hiddenKey, o) {
    const hs = S.hidden[hiddenKey];
    const opts = Object.assign(base(330), {
      series: [{ name: o.bar.name, type: "column", data: o.bar.data }, { name: o.line.name, type: "line", data: o.line.data }],
      colors: [o.bar.color, o.line.color],
      stroke: { width: [0, 3], curve: "straight" },
      markers: { size: [0, 6], shape: ["circle", o.line.shape || "circle"], strokeColors: edge(), strokeWidth: 2 },
      plotOptions: { bar: { columnWidth: "38%", borderRadius: 3, dataLabels: { position: "top" } } },
      dataLabels: {
        enabled: S.showValues, enabledOnSeries: [0, 1], offsetY: -8, background: { enabled: false },
        style: { fontSize: "10px", fontWeight: 650, colors: [o.bar.color, o.line.color] },
        formatter: (v, ctx) => (v == null ? "" : ctx.seriesIndex === 0 ? o.bar.fmt(v) : o.line.fmt(v))
      },
      xaxis: { categories: o.cats, axisBorder: { show: false }, axisTicks: { show: false } },
      yaxis: [
        { seriesName: o.bar.name, min: o.barAxis.min, max: o.barAxis.max, tickAmount: 5, title: { text: o.barAxis.title, style: { color: o.bar.color, fontWeight: 600 } }, labels: { formatter: o.barAxis.fmt, style: { colors: o.bar.color } } },
        { seriesName: o.line.name, opposite: true, min: o.lineAxis.min, max: o.lineAxis.max, tickAmount: 5, title: { text: o.lineAxis.title, style: { color: o.line.color, fontWeight: 600 } }, labels: { formatter: o.lineAxis.fmt, style: { colors: o.line.color } } }
      ]
    });
    opts.chart.type = "line";
    opts.tooltip = Object.assign(opts.tooltip, { shared: true, intersect: false, y: [{ formatter: v => (v == null ? "" : o.bar.tip(v)) }, { formatter: v => (v == null ? "" : o.line.tip(v)) }] });
    mount(chartId, opts, hs);
    legend(legendId, [
      { key: o.bar.name, label: o.bar.name, color: o.bar.color, type: "sq" },
      { key: o.line.name, label: o.line.name, color: o.line.color, type: "ln" }
    ], hs, k => { const ch = S.charts[chartId]; if (ch) ch.toggleSeries(k); });
  }

  function drawCombos() {
    const sr = S.data.sub_regions;
    const cats = sr.map(s => s.name);
    const av = sr.map(s => s.availability);
    const avMin = Math.floor(Math.min(...av.filter(v => v != null))) - 1;
    combo("ceo-c1", "ceo-l1", "c1", {
      cats,
      bar:  { name: "Revenue (PKR M)", color: COL.rev, data: sr.map(s => +s.revenue_m.toFixed(1)), fmt: v => `${fmt(v)}M`, tip: v => `PKR ${fmt(v, 1)} M` },
      line: { name: "Avg cell availability (%)", color: COL.avail, data: sr.map(s => (s.availability == null ? null : +s.availability.toFixed(2))), fmt: v => `${v.toFixed(1)}%`, tip: v => `${v.toFixed(2)} %` },
      barAxis:  { title: "Revenue (PKR Millions)", min: 0, fmt: v => fmt(v) },
      lineAxis: { title: "Avg cell availability (%)", min: avMin, max: 100, fmt: v => `${v.toFixed(1)}` }
    });
    combo("ceo-c2", "ceo-l2", "c2", {
      cats,
      bar:  { name: `${S.data.ls_month || S.data.month} avg load shedding (%)`, color: COL.ls, data: sr.map(s => (s.load_shedding == null ? null : +s.load_shedding.toFixed(2))), fmt: v => `${v.toFixed(2)}%`, tip: v => `${v.toFixed(2)} %` },
      line: { name: `${S.data.fuel_month || S.data.month} fuel (K litres)`, color: COL.fuel, shape: "square", data: sr.map(s => +s.fuel_k.toFixed(1)), fmt: v => `${v.toFixed(1)}K`, tip: v => `${v.toFixed(1)} K litres` },
      barAxis:  { title: "Avg load shedding (%)", min: 0, fmt: v => v.toFixed(1) },
      lineAxis: { title: "Fuel (K litres)", min: 0, fmt: v => fmt(v) }
    });
  }

  /* ---------- chart 3: top 10 grids (re-ranked among visible sub-regions) ---------- */
  function drawTop10() {
    const hs = S.hidden.c3;
    const list = S.data.grids.filter(g => !hs.has(g.sub_region)).slice(0, 10);   // grids already sorted by revenue desc
    const opts = Object.assign(base(330), {
      series: [{ name: "Revenue (PKR M)", data: list.map(g => +g.revenue_m.toFixed(1)) }],
      colors: list.map(g => srColor[g.sub_region] || "#818CF8"),
      plotOptions: { bar: { horizontal: true, distributed: true, barHeight: "68%", borderRadius: 3 } },
      dataLabels: {
        enabled: S.showValues, textAnchor: "end", offsetX: -6,
        style: { fontSize: "10.5px", fontWeight: 700, colors: ["#0B1220"] },
        formatter: v => `${fmt(v)}M`
      },
      xaxis: { categories: list.map(g => g.grid), title: { text: `${S.data.month} revenue (PKR Millions)` }, labels: { formatter: v => fmt(v) }, axisBorder: { show: false } },
      yaxis: { labels: { style: { fontWeight: 650 } } },
      tooltip: Object.assign(base(0).tooltip, {
        custom: ({ dataPointIndex }) => {
          const g = list[dataPointIndex];
          return `<div class="ceo-tip"><b>${esc(g.grid)}</b><span>${esc(g.sub_region)}</span><div>Revenue: PKR ${fmt(g.revenue_m, 1)} M</div><div>Availability: ${g.availability == null ? "–" : g.availability.toFixed(2) + " %"}</div><div>Sites: ${fmt(g.sites)}</div></div>`;
        }
      })
    });
    opts.chart.type = "bar";
    opts.legend = { show: false };
    destroy("ceo-c3");
    mount("ceo-c3", opts);
  }

  function drawTop10Legend() {
    const names = [...new Set(S.data.grids.map(g => g.sub_region))].sort();
    legend("ceo-l3", names.map(n => ({ key: n, label: n, color: srColor[n], type: "sq" })), S.hidden.c3, () => drawTop10());
  }

  /* ---------- chart 4: scatter, data volume vs revenue ---------- */
  function drawScatter() {
    const grids = S.data.grids.filter(g => g.availability != null);
    const top = new Set(grids.slice(0, 5).map(g => g.grid));
    const pt = g => ({ x: g.data_tb, y: +(g.revenue_m / 1000).toFixed(4), grid: g.grid, sr: g.sub_region, rev: g.revenue_m, avail: g.availability, sites: g.sites, top: top.has(g.grid) });
    let groups;
    if (S.mode === "avail") {
      groups = BANDS.map(b => ({ key: b.label, label: b.label, color: b.color, pts: grids.filter(g => b.test(g.availability)).map(pt) }));
    } else {
      const names = [...new Set(grids.map(g => g.sub_region))].sort();
      groups = names.map(n => ({ key: n, label: n, color: srColor[n], pts: grids.filter(g => g.sub_region === n).map(pt) }));
    }
    groups = groups.filter(g => g.pts.length);
    const hs = S.hidden[S.mode === "avail" ? "c4avail" : "c4region"];
    const xs = grids.map(g => g.data_tb);
    const opts = Object.assign(base(330), {
      series: groups.map(g => ({ name: g.key, data: g.pts })),
      colors: groups.map(g => g.color),
      markers: { size: 8, strokeColors: edge(), strokeWidth: 1.5, fillOpacity: 0.92, hover: { sizeOffset: 3 } },
      dataLabels: {
        enabled: S.showValues, offsetY: -11, offsetX: 16, background: { enabled: false },
        style: { fontSize: "10px", fontWeight: 650, colors: groups.map(() => ink()) },
        formatter: (v, { seriesIndex, dataPointIndex, w }) => { const p = w.config.series[seriesIndex].data[dataPointIndex]; return p && p.top ? p.grid : ""; }
      },
      xaxis: { type: "numeric", min: Math.max(0, Math.floor((Math.min(...xs) - 0.01) * 100) / 100), tickAmount: 8, title: { text: `${S.data.month} data traffic (TB)` }, labels: { formatter: v => Number(v).toFixed(2) } },
      yaxis: { title: { text: `${S.data.month} revenue (PKR Billions)` }, labels: { formatter: v => Number(v).toFixed(3) } },
      tooltip: Object.assign(base(0).tooltip, {
        custom: ({ seriesIndex, dataPointIndex, w }) => {
          const p = w.config.series[seriesIndex].data[dataPointIndex];
          return `<div class="ceo-tip"><b>${esc(p.grid)}</b><span>${esc(p.sr)}</span><div>Revenue: PKR ${fmt(p.rev, 1)} M</div><div>Data: ${p.x.toFixed(3)} TB</div><div>Availability: ${p.avail.toFixed(2)} %</div><div>Sites: ${fmt(p.sites)}</div></div>`;
        }
      })
    });
    opts.chart.type = "scatter";
    opts.chart.zoom = { enabled: false };
    mount("ceo-c4", opts, hs);
    legend("ceo-l4", groups.map(g => ({ key: g.key, label: g.label, color: g.color, type: "dot" })), hs, k => { const ch = S.charts["ceo-c4"]; if (ch) ch.toggleSeries(k); });
  }

  /* ---------- orchestration ---------- */
  function drawAll() {
    drawCombos();
    drawTop10Legend();
    drawTop10();
    drawScatter();
  }

  function bindControls() {
    $("ceo-values-btn").onclick = e => {
      S.showValues = !S.showValues;
      e.currentTarget.classList.toggle("active", S.showValues);
      e.currentTarget.setAttribute("aria-pressed", String(S.showValues));
      drawAll();
    };
    $("ceo-legends-btn").onclick = e => {
      const on = root.classList.toggle("ceo-no-legend");   // class present => legends hidden
      e.currentTarget.classList.toggle("active", !on);
      e.currentTarget.setAttribute("aria-pressed", String(!on));
    };
    root.querySelectorAll("[data-ceo-mode]").forEach(b => {
      b.onclick = () => {
        S.mode = b.dataset.ceoMode;
        root.querySelectorAll("[data-ceo-mode]").forEach(x => x.classList.toggle("active", x === b));
        drawScatter();
      };
    });
    // follow the site's light / dark toggle
    if (!S.themeWatch) {
      S.themeWatch = new MutationObserver(() => { if (S.data && document.getElementById("ceo-overview")) drawAll(); });
      S.themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    }
  }

  function init() {
    bindControls();
    fetch(URL_, { headers: { Accept: "application/json" } })
      .then(r => r.json().then(j => { if (!r.ok) throw new Error(j.error || r.statusText); return j; }))
      .then(d => {
        if (!document.getElementById("ceo-overview")) return;
        S.data = d;
        d.sub_regions.forEach((s, i) => { srColor[s.name] = SR_COLORS[i % SR_COLORS.length]; });
        $("ceo-month").textContent = d.month;
        drawAll();
      })
      .catch(err => {
        ["ceo-c1", "ceo-c2", "ceo-c3", "ceo-c4"].forEach(id => { const el = $(id); if (el) el.innerHTML = `<div class="ceo-error">Could not load CEO overview data: ${esc(err.message)}<br>Run <code>python manage.py build_tracker_json</code> if tracker.json is missing.</div>`; });
      });
  }

  /* Called by the Cross Analysis "Traffic & Revenue" tab each time its markup is (re)drawn. */
  function boot() {
    root = document.getElementById("ceo-overview");
    if (!URL_ || !root) return;
    Object.keys(S.charts).forEach(destroy);
    S.data = null; S.showValues = true; S.mode = "avail";
    Object.keys(S.hidden).forEach(k => { S.hidden[k] = new Set(); });
    init();
  }
  function teardown() {
    Object.keys(S.charts).forEach(destroy);
    S.data = null;
    root = null;
  }
  window.CeoOverview = { init: boot, destroy: teardown };

  /* Stand-alone page: start straight away. In the tab the markup does not exist yet, so nothing runs until boot(). */
  if (URL_ && root) { if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init(); }
})();