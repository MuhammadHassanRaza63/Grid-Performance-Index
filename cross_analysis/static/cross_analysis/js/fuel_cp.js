import { api, empty, esc, kpiIcon, monthLabel, num, params, qs, setParams, toast } from "../../web/js/core.js";

const METRICS = [
  { field: "fuel_ltrs_site", label: "Fuel consumption", unit: "liter/site", icon: "fuel", decimals: 1, tone: "t-teal", color: "#0d9488" },
  { field: "cp_units_kwh_site", label: "CP consumption", unit: "KWh/site", icon: "bolt", decimals: 1, tone: "t-green", color: "#16a34a" },
  { field: "fuel_pkr_site", label: "Fuel cost", unit: "PKR/site", icon: "money", decimals: 0, tone: "t-orange", color: "#ea580c" },
  { field: "cp_units_pkr_site", label: "CP energy cost", unit: "PKR/site", icon: "money", decimals: 0, tone: "t-violet", color: "#7c3aed" },
];

const state = params();
state.segment = state.segment || "combined";
let data;
const trendCharts = {};
const areaCharts = {};
let root;
const $ = (selector) => root?.querySelector(selector);

async function reload() {
  if (!root) return;
  const metric = state.metric === "all" ? "" : state.metric;
  setParams({ segment: state.segment, area: state.area, metric });
  try {
    const url = new URL(window.FUEL_CP_API_URL, location.origin);
    url.search = qs({ segment: state.segment, area: state.area, metric });
    data = await api(url.href);
    state.area = data.selected_area || "";
    $("#segmentSelect").value = data.segment || state.segment;
    $("#metricSelect").value = state.metric;
    $("#areaSelect").innerHTML = data.areas.length
      ? data.areas.map((area) => `<option value="${esc(area)}">${esc(area)}</option>`).join("")
      : `<option value="">No areas available</option>`;
    $("#areaSelect").value = state.area;
    render();
  } catch (error) {
    toast(error.message, true);
  }
}

function currentValue(metric) {
  return metric ? metric.value ?? metric.post : null;
}

function deltaLabel(value) {
  if (value === null || value === undefined) return "–";
  return `${value > 0 ? "+" : ""}${num(value, 1)}%`;
}

function deltaClass(value) {
  return value === null || value === undefined ? "" : value > 0 ? "fc-delta-up" : value < 0 ? "fc-delta-down" : "";
}

function renderCards() {
  const row = data.summary.find((item) => item.area === data.selected_area);
  $("#fuelCpCards").innerHTML = METRICS.map((metric) => {
    const values = row?.metrics[metric.field];
    const value = values ? currentValue(values) : null;
    const source = values?.value !== null && values?.value !== undefined
      ? monthLabel(data.period).toUpperCase()
      : "POST JAN–NOV";
    return `<article class="fc-kpi ${metric.tone}">
      <div class="fc-kpi-head">
        <div class="fc-kpi-icon">${kpiIcon({ icon: metric.icon })}</div>
        <p class="fc-kpi-label">${esc(metric.label)}</p>
        <span class="fc-kpi-asof">${esc(source)}</span>
      </div>
      <div class="fc-kpi-value">${value === null || value === undefined ? "–" : num(value, metric.decimals)}<small>${esc(metric.unit)}</small></div>
      <div class="fc-kpi-change">
        <span class="fc-kpi-change-label">Pre → Post Jan–Nov</span>
        <span class="fc-delta ${deltaClass(values?.delta_pct)}">Δ ${deltaLabel(values?.delta_pct)}</span>
      </div>
      <div class="fc-kpi-baseline">
        <span>Pre Jan–Nov<b>${values?.pre == null ? "–" : num(values.pre, metric.decimals)}</b></span>
        <span>Post Jan–Nov<b>${values?.post == null ? "–" : num(values.post, metric.decimals)}</b></span>
      </div>
    </article>`;
  }).join("");
}

function renderAreaChart(containerId, metric, color) {
  const host = $(`#${containerId}`);
  const summaries = new Map(data.summary.map((row) => [row.area, row]));
  const rows = data.areas.map((area) => summaries.get(area)).filter(Boolean).map((row) => ({
    area: row.area,
    value: currentValue(row.metrics[metric.field]),
  })).filter((row) => row.value !== null && row.value !== undefined);
  if (areaCharts[containerId]) {
    areaCharts[containerId].destroy();
    delete areaCharts[containerId];
  }
  if (!rows.length) {
    host.innerHTML = empty("No area comparison values are available");
    return;
  }
  if (!window.ApexCharts) {
    host.innerHTML = empty("Chart library could not be loaded. Reload the page to try again.");
    return;
  }

  const styles = getComputedStyle(document.documentElement);
  const muted = styles.getPropertyValue("--muted").trim() || "#64748b";
  const grid = styles.getPropertyValue("--line").trim() || "#e2e8f0";
  const dark = document.documentElement.dataset.theme === "dark";
  const height = Math.max(245, rows.length * 25 + 40);
  host.style.height = `${height}px`;
  areaCharts[containerId] = new ApexCharts(host, {
    chart: {
      type: "bar",
      height,
      toolbar: { show: false },
      animations: { enabled: true, speed: 450 },
      fontFamily: "inherit",
      background: "transparent",
      foreColor: muted,
    },
    series: [{ name: metric.label, data: rows.map((row) => ({ x: row.area, y: row.value })) }],
    colors: [color],
    plotOptions: { bar: { horizontal: true, distributed: true, borderRadius: 4, barHeight: "52%", dataLabels: { position: "center" } } },
    dataLabels: {
      enabled: true,
      formatter: (value) => num(value, metric.decimals),
      offsetX: 0,
      style: { fontSize: "10px", fontWeight: 750, colors: ["#000"] },
      background: { enabled: false },
    },
    grid: { borderColor: grid, strokeDashArray: 4, padding: { left: 8, right: 8 } },
    xaxis: {
      labels: { formatter: (value) => num(value, metric.decimals), style: { colors: muted, fontSize: "9px" } },
      axisBorder: { color: grid },
      axisTicks: { color: grid },
    },
    yaxis: {
      labels: { maxWidth: 120, style: { colors: muted, fontSize: "10px" } },
    },
    legend: { show: false },
    tooltip: {
      theme: dark ? "dark" : "light",
      y: { formatter: (value) => `${num(value, metric.decimals)} ${metric.unit}` },
    },
    noData: { text: "No area values available" },
  });
  areaCharts[containerId].render();
}

function renderAreaCharts() {
  renderAreaChart("fuelAreaChart", METRICS[0], "#16a875");
  renderAreaChart("cpAreaChart", METRICS[1], "#3d7fea");
}

function destroyTrendCharts() {
  Object.values(trendCharts).forEach((chart) => chart.destroy());
  Object.keys(trendCharts).forEach((key) => delete trendCharts[key]);
}

function renderTrendMetric(metric) {
  const host = $(`#trend-${metric.field}`);
  const points = data.trends?.[metric.field] || [];
  const validPoints = points.filter((point) => point.value !== null && point.value !== undefined);
  if (!validPoints.length) {
    host.innerHTML = empty("No monthly values available");
    return;
  }
  if (!window.ApexCharts) {
    host.innerHTML = empty("Chart library could not be loaded. Reload the page to try again.");
    return;
  }
  const styles = getComputedStyle(document.documentElement);
  const muted = styles.getPropertyValue("--muted").trim() || "#64748b";
  const grid = styles.getPropertyValue("--line").trim() || "#e2e8f0";
  const surface = styles.getPropertyValue("--card").trim() || "#fff";
  const dark = document.documentElement.dataset.theme === "dark";
  const months = points.map((point) => monthLabel(point.month).split("-")[0]);
  const monthNumbers = points.map((point) => Number(point.month.slice(5, 7)));
  const valueLabels = points.flatMap((point, index) => {
    if (point.value === null || point.value === undefined) return [];
    const previous = points[index - 1]?.value;
    const next = points[index + 1]?.value;
    const peak = previous !== null && previous !== undefined && next !== null && next !== undefined
      && point.value >= previous && point.value >= next;
    const trough = previous !== null && previous !== undefined && next !== null && next !== undefined
      && point.value <= previous && point.value <= next;
    const labelColor = monthNumbers[index] === 10 ? "#f59e0b" : monthNumbers[index] === 11 ? "#10b981" : surface;
    return [{
      x: months[index],
      y: point.value,
      marker: { size: 0 },
      label: {
        text: num(point.value, metric.decimals),
        borderColor: labelColor,
        offsetX: index === 0 ? 15 : index === points.length - 1 ? -20 : 0,
        offsetY: peak ? 17 : trough ? -13 : index % 2 ? 17 : -13,
        style: {
          background: labelColor,
          color: monthNumbers[index] >= 10 ? "#fff" : metric.color,
          fontSize: "8px",
          fontWeight: 750,
        },
      },
    }];
  });
  const highlights = monthNumbers.flatMap((month, dataPointIndex) => {
    if (month !== 10 && month !== 11) return [];
    return [{
      seriesIndex: 0,
      dataPointIndex,
      fillColor: month === 10 ? "#f59e0b" : "#10b981",
      strokeColor: surface,
      size: month === 10 ? 6 : 7,
    }];
  });
  const labelColors = monthNumbers.map((month) => month === 10 ? "#f59e0b" : month === 11 ? "#10b981" : muted);
  trendCharts[metric.field] = new ApexCharts(host, {
    chart: {
      type: "area",
      height: 245,
      toolbar: { show: false },
      animations: { enabled: true, speed: 450 },
      fontFamily: "inherit",
      background: "transparent",
      foreColor: muted,
      zoom: { enabled: false },
    },
    series: [{ name: metric.label, data: points.map((point) => point.value) }],
    colors: [metric.color],
    dataLabels: { enabled: false },
    stroke: { curve: "smooth", width: 2.5 },
    fill: {
      type: "gradient",
      gradient: { shade: dark ? "dark" : "light", opacityFrom: 0.16, opacityTo: 0.015, stops: [0, 100] },
    },
    markers: { size: 3, discrete: highlights, strokeWidth: 2, strokeColors: surface, hover: { size: 6 } },
    grid: { borderColor: grid, strokeDashArray: 4, padding: { left: 8, right: 56, top: 32, bottom: 8 } },
    annotations: { points: valueLabels },
    xaxis: {
      categories: months,
      tickAmount: points.length,
      labels: { rotate: 0, hideOverlappingLabels: false, style: { colors: labelColors, fontSize: "10px", fontWeight: 650 } },
      axisBorder: { color: grid },
      axisTicks: { color: grid },
      tooltip: { enabled: false },
    },
    yaxis: {
      labels: { formatter: (value) => num(value, metric.decimals), style: { colors: muted, fontSize: "10px" } },
    },
    tooltip: {
      theme: dark ? "dark" : "light",
      x: { formatter: (value, { dataPointIndex }) => monthLabel(points[dataPointIndex]?.month) || value },
      y: { formatter: (value) => `${num(value, metric.decimals)} ${metric.unit}` },
    },
    noData: { text: "No monthly values available" },
    responsive: [{ breakpoint: 620, options: { chart: { height: 225 } } }],
  });
  trendCharts[metric.field].render();
}

function renderTrends() {
  destroyTrendCharts();
  const periodYear = data.period ? data.period.slice(0, 4) : "";
  const segment = $("#segmentSelect").selectedOptions[0]?.textContent || "";
  $("#trendSub").textContent = `${data.selected_area} · ${segment} · Jan–Nov ${periodYear}`;
  METRICS.forEach((metric) => {
    const card = $(`#trend-${metric.field}`).closest(".fc-trend-card");
    card.hidden = state.metric !== "all" && state.metric !== metric.field;
    if (!card.hidden) renderTrendMetric(metric);
  });
}

function renderSummary() {
  const metricCells = (row, metric) => {
    const values = row.metrics[metric.field];
    const value = currentValue(values);
    return `<td class="r">${value === null ? "–" : num(value, metric.decimals)}</td>
      <td class="r"><span class="fc-delta ${deltaClass(values.delta_pct)}">${deltaLabel(values.delta_pct)}</span></td>`;
  };
  $("#summaryTable tbody").innerHTML = data.summary.map((row) => `<tr class="${row.area === data.selected_area ? "is-selected" : ""}">
    <td><b>${esc(row.area)}</b></td>${METRICS.map((metric) => metricCells(row, metric)).join("")}
  </tr>`).join("") || `<tr><td class="fc-empty-cell" colspan="9">No area comparison data is available.</td></tr>`;
}

function render() {
  if (!data.period) {
    $("#kpiSub").textContent = "No data";
    $("#fuelCpCards").innerHTML = `<div class="fc-no-data">${empty("Fuel & CP workbook data has not been imported")}</div>`;
    destroyTrendCharts();
    Object.values(areaCharts).forEach((chart) => chart.destroy());
    Object.keys(areaCharts).forEach((key) => delete areaCharts[key]);
    $("#fuelAreaChart").innerHTML = empty("No area comparison values are available");
    $("#cpAreaChart").innerHTML = empty("No area comparison values are available");
    Object.keys(data.trends || {}).forEach((field) => {
      const host = $(`#trend-${field}`);
      if (host) host.innerHTML = empty("No monthly trend data is available");
    });
    $("#summaryTable tbody").innerHTML = `<tr><td class="fc-empty-cell" colspan="9">No area comparison data is available.</td></tr>`;
    $("#trendSub").textContent = "";
    return;
  }
  $("#kpiSub").textContent = `${data.selected_area} · ${$("#segmentSelect").selectedOptions[0].textContent} · ${monthLabel(data.period)}`;
  renderCards();
  renderAreaCharts();
  renderTrends();
  renderSummary();
}

new MutationObserver(() => {
  if (root && data?.period) {
    renderAreaCharts();
    renderTrends();
  }
}).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

function init(target) {
  if (!target) return;
  root = target;
  Object.assign(state, params());
  if (!["combined", "access", "core"].includes(state.segment)) state.segment = "combined";
  if (state.metric !== "all" && !METRICS.some((metric) => metric.field === state.metric)) state.metric = "all";
  $("#segmentSelect").value = state.segment;
  $("#metricSelect").value = state.metric;
  reload();
}

function destroy() {
  destroyTrendCharts();
  Object.values(areaCharts).forEach((chart) => chart.destroy());
  Object.keys(areaCharts).forEach((key) => delete areaCharts[key]);
  data = null;
  root = null;
}

document.addEventListener("change", (event) => {
  if (!root || !root.contains(event.target)) return;
  if (event.target.id === "segmentSelect") state.segment = event.target.value;
  else if (event.target.id === "areaSelect") state.area = event.target.value;
  else if (event.target.id === "metricSelect") state.metric = event.target.value;
  else return;
  reload();
});

window.FuelCp = { init, destroy };
window.addEventListener("cross:page", (event) => {
  if (event.detail?.page === "fuel-cp") init(document.getElementById("view"));
});
if (location.hash === "#fuel-cp") init(document.getElementById("view"));
