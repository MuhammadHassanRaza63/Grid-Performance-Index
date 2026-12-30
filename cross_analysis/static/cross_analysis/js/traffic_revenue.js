(function () {
  "use strict";

  const $ = id => document.getElementById(id);
  const fmt = (n, digits = 0) => Number(n || 0).toLocaleString("en-US", {
    maximumFractionDigits: digits, minimumFractionDigits: digits
  });
  const compact = n => {
    const v = Number(n || 0);
    const a = Math.abs(v);
    if (a >= 1e9) return `${(v / 1e9).toFixed(1)}B`;
    if (a >= 1e6) return `${(v / 1e6).toFixed(1)}M`;
    if (a >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
    return fmt(v, 0);
  };
  const rsM = n => `${Number(n || 0) < 0 ? "−" : "+"}Rs ${fmt(Math.abs(Number(n || 0)) / 1e6, 1)}M`;
  const signed = (n, digits = 1) => `${Number(n || 0) < 0 ? "−" : "+"}${fmt(Math.abs(Number(n || 0)), digits)}`;
  const pct = n => `${fmt(n, 1)}%`;
  const esc = value => String(value == null ? "" : value).replace(/[&<>"']/g, c => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
  }[c]));
  const colors = {
    red: "#E15B64", green: "#12A875", amber: "#D6A33C",
    blue: "#3D7FEA", teal: "#19A6A0", purple: "#8B75D7",
    muted: "#8B95A7", grid: "rgba(148,163,184,.22)"
  };
  let data = null;
  let charts = {};
  let activeTrend = "traffic";

  function destroyCharts() {
    Object.values(charts).forEach(chart => {
      try { chart.destroy(); } catch (_) {}
    });
    charts = {};
  }

  function baseChart(type, height) {
    return {
      chart: {
        type, height, toolbar: { show: false }, animations: { enabled: true, speed: 450 },
        fontFamily: "inherit", background: "transparent", foreColor: "#7B8797"
      },
      dataLabels: { enabled: false },
      grid: { borderColor: colors.grid, strokeDashArray: 4, padding: { left: 5, right: 8 } },
      legend: { show: false },
      tooltip: { theme: document.documentElement.dataset.theme === "dark" ? "dark" : "light" },
      noData: { text: "No source records available" }
    };
  }

  function renderChart(id, options) {
    const el = $(id);
    if (!el || !window.ApexCharts) {
      if (el) el.innerHTML = '<div class="tr-empty">Chart library could not be loaded. Check the network connection and reload.</div>';
      return;
    }
    if (charts[id]) charts[id].destroy();
    charts[id] = new ApexCharts(el, options);
    charts[id].render();
  }

  function renderKpis(d) {
    const s = d.summary;
    const threshold = d.meta && d.meta.traffic_threshold_gb_day;
    const trafficNote = Number.isFinite(threshold) ? `Change below −${fmt(threshold)} GB/day` : "Traffic decline threshold";
    const cards = [
      ["t-blue", "Sites analysed", fmt(s.analysed_sites), "Assessed sites"],
      ["t-violet", "Aligned movement", fmt(s.aligned_sites), pct(s.aligned_share_pct) + " of sites"],
      ["t-rose", "Traffic decline", fmt(s.traffic_down_sites), trafficNote],
      ["t-green", "Revenue held / up", fmt(s.traffic_down_revenue_held_or_up_sites), pct(s.traffic_down_revenue_held_or_up_pct) + " of drop sites"],
      ["t-teal", "Revenue up, no traffic growth", fmt(s.revenue_up_without_traffic_growth_sites), rsM(s.revenue_up_without_traffic_growth_delta_rs_month) + " / month"],
      ["t-amber", "Traffic up, revenue not", fmt(s.traffic_up_revenue_not_up_sites), signed(s.traffic_up_revenue_not_up_delta_traffic_gb_day, 0) + " GB/day"]
    ];
    $("tr-kpis").innerHTML = cards.map(([tone, label, value, note]) =>
      `<div class="kpi-ref ${tone}"><div class="k-head">${esc(label)}</div><div class="k-val">${value}</div><div class="k-sub">${esc(note)}</div></div>`
    ).join("");
  }

  function renderSplit(d) {
    const r = d.regions;
    renderChart("tr-split-chart", {
      ...baseChart("bar", 270),
      chart: { ...baseChart("bar", 270).chart, stacked: true },
      series: [
        { name: "Revenue ↑", data: r.map(x => x.traffic_down_revenue_up_sites) },
        { name: "Revenue →", data: r.map(x => x.traffic_down_revenue_flat_sites) },
        { name: "Revenue ↓", data: r.map(x => x.traffic_down_revenue_down_sites) }
      ],
      colors: [colors.green, colors.amber, colors.red],
      plotOptions: { bar: { columnWidth: "46%", borderRadius: 3 } },
      xaxis: { categories: r.map(x => x.sub_region.replace("Central-", "C-")) },
      yaxis: { labels: { formatter: v => fmt(v) } },
      legend: { show: true, position: "bottom" },
      tooltip: { ...baseChart("bar", 270).tooltip, shared: true, intersect: false, y: { formatter: v => `${fmt(v)} sites` } }
    });
  }

  function renderMovement(d) {
    const c = d.categories;
    const aligned = d.summary.aligned_sites;
    const rest = d.summary.analysed_sites - aligned;
    const rows = [
      { label: "Both traffic ↓ & revenue ↓", value: c.both_down.sites, share: c.both_down.share_pct, color: colors.red },
      { label: "Both traffic ↑ & revenue ↑", value: c.both_up.sites, share: c.both_up.share_pct, color: colors.green },
      { label: "Both within bands", value: c.both_flat.sites, share: c.both_flat.share_pct, color: colors.amber },
      { label: "Divergent movements", value: rest, share: rest / d.summary.analysed_sites * 100, color: colors.muted }
    ];
    const opt = {
      ...baseChart("bar", 260),
      series: [{ name: "Sites", data: rows.map(x => x.value) }],
      colors: rows.map(x => x.color),
      plotOptions: { bar: { horizontal: true, distributed: true, borderRadius: 4, barHeight: "52%", dataLabels: { position: "right" } } },
      xaxis: { categories: rows.map(x => x.label), labels: { formatter: v => fmt(v), style: { fontSize: "10px" } } },
      yaxis: { labels: { maxWidth: 180, style: { fontSize: "10px" } } },
      dataLabels: { enabled: true, formatter: v => fmt(v), style: { fontSize: "10px", colors: ["#657184"] }, offsetX: 5 },
      tooltip: { y: { formatter: (v, ctx) => `${fmt(v)} sites · ${pct(rows[ctx.dataPointIndex].share)}` } }
    };
    renderChart("tr-movement-chart", opt);
  }

  function renderOutcome(d) {
    const s = d.summary;
    const values = [s.traffic_down_revenue_up_sites, s.traffic_down_revenue_flat_sites, s.traffic_down_revenue_down_sites];
    const labels = ["Revenue ↑", "Revenue flat", "Revenue ↓"];
    const palette = [colors.green, colors.amber, colors.red];
    renderChart("tr-outcome-chart", {
      ...baseChart("donut", 225),
      series: values, labels, colors: palette,
      stroke: { width: 2, colors: [getComputedStyle(document.body).getPropertyValue("--card").trim() || "#fff"] },
      dataLabels: { enabled: true, formatter: (v, opts) => fmt(opts.w.config.series[opts.seriesIndex]), style: { fontSize: "11px", fontWeight: 700 } },
      plotOptions: { pie: { donut: { size: "62%", labels: { show: true, name: { show: true, fontSize: "11px" }, value: { show: true, fontSize: "20px", fontWeight: 800, formatter: v => fmt(v) }, total: { show: true, label: "Traffic ↓", formatter: () => fmt(s.traffic_down_sites) } } } } },
      tooltip: { y: { formatter: (v, ctx) => `${fmt(v)} sites · ${pct(v / s.traffic_down_sites * 100)}` } }
    });
    $("tr-outcome-legend").innerHTML = labels.map((label, i) =>
      `<span><i style="background:${palette[i]}"></i>${label}: <b>${fmt(values[i])}</b></span>`
    ).join("");
  }

  function renderRegionImpact(d) {
    const r = d.regions;
    renderChart("tr-region-impact-chart", {
      ...baseChart("bar", 260),
      series: [
        { name: "Both ↓ revenue impact", data: r.map(x => x.both_down_delta_revenue_rs_month / 1e6) },
        { name: "Both ↑ revenue impact", data: r.map(x => x.both_up_delta_revenue_rs_month / 1e6) }
      ],
      colors: [colors.red, colors.green],
      plotOptions: { bar: { horizontal: false, columnWidth: "48%", borderRadius: 3 } },
      xaxis: { categories: r.map(x => x.sub_region.replace("Central-", "C-")), labels: { style: { fontSize: "10px" } } },
      yaxis: { title: { text: "Rs million / month", style: { fontSize: "10px" } }, labels: { formatter: v => fmt(v, 0), style: { fontSize: "10px" } } },
      legend: { show: true, position: "bottom", fontSize: "10px", markers: { width: 8, height: 8 } },
      tooltip: { y: { formatter: v => `${signed(v, 1)}M Rs/month` } }
    });
  }

  function renderHeld(d) {
    const r = d.regions;
    renderChart("tr-held-chart", {
      ...baseChart("bar", 260),
      series: [{ name: "Revenue held / up", data: r.map(x => x.traffic_down_revenue_held_up_pct) }],
      colors: [colors.teal],
      plotOptions: { bar: { horizontal: true, borderRadius: 4, barHeight: "52%", dataLabels: { position: "right" } } },
      xaxis: { categories: r.map(x => x.sub_region.replace("Central-", "C-")), min: 0, max: 100, tickAmount: 4, labels: { formatter: v => `${fmt(v, 0)}%`, style: { fontSize: "10px" } } },
      yaxis: { labels: { style: { fontSize: "10px" } } },
      dataLabels: { enabled: true, formatter: v => `${fmt(v, 0)}%`, style: { fontSize: "10px", colors: ["#657184"] }, offsetX: 4 },
      tooltip: { y: { formatter: (v, ctx) => `${pct(v)} · ${fmt(r[ctx.dataPointIndex].traffic_down_revenue_up_sites + r[ctx.dataPointIndex].traffic_down_revenue_flat_sites)} of ${fmt(r[ctx.dataPointIndex].traffic_down_sites)} sites` } }
    });
  }

  function renderTrend(d, metric) {
    activeTrend = metric;
    document.querySelectorAll(".tr-toggle").forEach(btn => btn.classList.toggle("active", btn.dataset.trend === metric));
    const names = metric === "traffic" ? ["Both ↓", "Both ↑", "Both flat"] : ["Both ↓", "Both ↑", "Both flat"];
    const series = [
      { name: names[0], data: d.trends.both_down[metric] },
      { name: names[1], data: d.trends.both_up[metric] },
      { name: names[2], data: d.trends.both_flat[metric] }
    ];
    renderChart("tr-trend-chart", {
      ...baseChart("line", 290),
      series,
      colors: [colors.red, colors.green, colors.amber],
      stroke: { curve: "smooth", width: 3 },
      markers: { size: 3, hover: { size: 5 } },
      xaxis: { categories: d.months, labels: { style: { fontSize: "10px" } } },
      yaxis: { title: { text: "Index (Q1-26 average = 100)", style: { fontSize: "10px" } }, labels: { formatter: v => fmt(v, 0), style: { fontSize: "10px" } } },
      legend: { show: true, position: "bottom", fontSize: "10px", markers: { width: 8, height: 8 } },
      tooltip: { y: { formatter: v => `${fmt(v, 1)} index` } }
    });
  }

  function impactClass(v) {
    if (v > 0) return "tr-pos";
    if (v < 0) return "tr-neg";
    return "tr-neutral";
  }

  function renderMatrix(d) {
    const tbody = $("tr-matrix").querySelector("tbody");
    const max = Math.max(1, ...d.matrix.flatMap(row => row.cells.map(c => c.sites)));
    const tone = ["18,168,117", "214,163,60", "225,91,100"];
    tbody.innerHTML = d.matrix.map(row =>
      `<tr><td class="traffic-label">${esc(row.traffic.replace("Traffic ", ""))}</td>${row.cells.map((cell, i) =>
        `<td style="background:rgba(${tone[i]},${(0.08 + 0.3 * Math.sqrt(cell.sites / max)).toFixed(2)})"><strong>${fmt(cell.sites)}</strong><small class="${impactClass(cell.delta_revenue_rs_month)}">${rsM(cell.delta_revenue_rs_month)}</small></td>`
      ).join("")}</tr>`
    ).join("");
  }

  function renderRegionTable(d) {
    const tbody = $("tr-region-table").querySelector("tbody");
    tbody.innerHTML = d.regions.map(r => `<tr>
      <td>${esc(r.sub_region)}</td>
      <td>${fmt(r.both_down_sites)}</td>
      <td class="${impactClass(r.both_down_delta_revenue_rs_month)}">${rsM(r.both_down_delta_revenue_rs_month)}</td>
      <td>${fmt(r.both_up_sites)}</td>
      <td class="${impactClass(r.both_up_delta_revenue_rs_month)}">${rsM(r.both_up_delta_revenue_rs_month)}</td>
      <td>${fmt(r.both_flat_sites)}</td>
      <td class="${impactClass(r.aligned_delta_revenue_rs_month)}">${rsM(r.aligned_delta_revenue_rs_month)}</td>
      <td class="${impactClass(r.aligned_delta_traffic_gb_day)}">${signed(r.aligned_delta_traffic_gb_day, 1)}</td>
      <td>${fmt(r.traffic_down_sites)}</td>
      <td>${fmt(r.traffic_down_revenue_up_sites)}</td>
      <td>${fmt(r.traffic_down_revenue_flat_sites)}</td>
      <td>${fmt(r.traffic_down_revenue_down_sites)}</td>
      <td class="${r.traffic_down_revenue_held_up_pct >= 60 ? "tr-pos" : "tr-neutral"}">${pct(r.traffic_down_revenue_held_up_pct)}</td>
    </tr>`).join("");
  }

  function renderInsights(d) {
    const s = d.summary, c = d.categories;
    const worst = [...d.regions].sort((a,b) => a.both_down_delta_revenue_rs_month - b.both_down_delta_revenue_rs_month)[0];
    const best = [...d.regions].sort((a,b) => b.traffic_down_revenue_held_up_pct - a.traffic_down_revenue_held_up_pct)[0];
    const items = [
      ["Both down", `${fmt(c.both_down.sites)} sites`, rsM(c.both_down.delta_revenue_rs_month)],
      ["Both up", `${fmt(c.both_up.sites)} sites`, rsM(c.both_up.delta_revenue_rs_month)],
      ["Largest loss", worst.sub_region, rsM(worst.both_down_delta_revenue_rs_month)],
      ["Best revenue hold", best.sub_region, pct(best.traffic_down_revenue_held_up_pct)]
    ];
    $("tr-insight-list").innerHTML = items.map(([a, b, v]) => `<li><span>${esc(a)}</span><b>${esc(b)}</b><em>${v}</em></li>`).join("");
  }

  function render(d) {
    data = d;
    renderKpis(d);
    renderMovement(d);
    renderOutcome(d);
    renderRegionImpact(d);
    renderSplit(d);
    renderHeld(d);
    renderTrend(d, activeTrend);
    renderMatrix(d);
    renderRegionTable(d);
    renderInsights(d);
    const meta = d.meta;
    $("tr-foot").textContent =
      `Source: 360 tracker (Site_360). Bands: ±${fmt(meta.traffic_threshold_gb_day, 0)} GB/day, ±Rs ${fmt(meta.revenue_threshold_rs_month, 0)} per month. Jan–Aug trend from tracker.json.`;
  }

  function showError(message) {
    const main = $("tr-kpis");
    if (main) main.innerHTML = `<div class="tr-error" style="grid-column:1/-1">${esc(message)}</div>`;
    ["tr-movement-chart","tr-outcome-chart","tr-split-chart","tr-region-impact-chart","tr-held-chart","tr-trend-chart"].forEach(id => {
      if ($(id)) $(id).innerHTML = '<div class="tr-empty">Chart unavailable until source data loads.</div>';
    });
  }

  document.addEventListener("click", event => {
    const button = event.target.closest(".tr-toggle");
    if (button && data) renderTrend(data, button.dataset.trend);
  });

  async function init() {
    destroyCharts();
    data = null; activeTrend = "traffic";
    try {
      const response = await fetch(window.TRAFFIC_REVENUE_DATA_URL, { headers: { "Accept": "application/json" } });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.detail || body.error || `Data API returned HTTP ${response.status}`);
      }
      const payload = await response.json();
      if (!payload.summary || !payload.categories || !payload.regions) throw new Error("The source data response is incomplete.");
      render(payload);
    } catch (error) {
      showError(`Traffic & Revenue data could not be loaded: ${error.message}`);
    }
  }

  function destroy() {
    destroyCharts();
    data = null;
  }

  /* Cross Analysis "Traffic & Revenue" tab calls TrafficRevenue.init() each time it draws its markup. */
  window.TrafficRevenue = { init, destroy };

  /* Stand-alone page: start straight away. In the tab the markup does not exist yet, so nothing runs until init() is called. */
  if (document.getElementById("tr-kpis")) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else init();
  }
})();