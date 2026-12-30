import { $, api, empty, esc, fillSelect, kpiIcon, monthLabel, num, params, qs, setParams, toast } from "../../web/js/core.js";

const METRICS = [
  { field: "fuel_ltrs_site", label: "Fuel Ltrs/site", unit: "L/site", icon: "fuel", decimals: 1 },
  { field: "cp_units_kwh_site", label: "CP Units KWh/site", unit: "KWh/site", icon: "bolt", decimals: 1 },
  { field: "fuel_pkr_site", label: "Fuel PKR/site", unit: "PKR/site", icon: "money", decimals: 0 },
  { field: "cp_units_pkr_site", label: "CP Units PKR/site", unit: "PKR/site", icon: "money", decimals: 0 },
];

const state = params();
state.segment = state.segment || "combined";
state.metric = state.metric || "fuel_ltrs_site";
let data;

$("#segmentSelect").value = state.segment;
$("#metricSelect").value = state.metric;
$("#segmentSelect").addEventListener("change", () => { state.segment = $("#segmentSelect").value; reload(); });
$("#areaSelect").addEventListener("change", () => { state.area = $("#areaSelect").value; reload(); });
$("#metricSelect").addEventListener("change", () => { state.metric = $("#metricSelect").value; reload(); });

async function reload() {
  setParams({ segment: state.segment, area: state.area, metric: state.metric });
  try {
    const url = new URL(window.FUEL_CP_API_URL, location.origin);
    url.search = qs({ segment: state.segment, area: state.area, metric: state.metric });
    data = await api(url.href);
    state.area = data.selected_area || "";
    fillSelect($("#areaSelect"), data.areas, { all: "Select an area", selected: state.area });
    render();
  } catch (error) {
    toast(error.message, true);
  }
}

function currentValue(metric) {
  return metric.value ?? metric.post;
}

function renderCards() {
  const row = data.summary.find((item) => item.area === data.selected_area);
  $("#fuelCpCards").innerHTML = METRICS.map((metric) => {
    const values = row && row.metrics[metric.field];
    const value = values ? currentValue(values) : null;
    const source = values && values.value !== null ? monthLabel(data.period).toUpperCase() : "Post Jan-Nov comparator";
    return `<article class="card kpi">
      <div class="kpi-top">${kpiIcon({ icon: metric.icon })}<div><h3>${esc(metric.label)}</h3><span class="unit">${esc(metric.unit)}</span></div>
        <span class="as-of">${esc(monthLabel(data.period) || "No data")}</span></div>
      <div class="kpi-main"><b>${value === null || value === undefined ? "–" : num(value, metric.decimals)}</b></div>
      <small class="muted">${value === null || value === undefined ? "No value for this area" : source}</small>
    </article>`;
  }).join("");
}

function renderTrend() {
  const metric = METRICS.find((item) => item.field === data.metric) || METRICS[0];
  const points = data.trend.filter((point) => point.value !== null);
  $("#trendSub").textContent = `${data.selected_area} · ${metric.label} · ${$("#segmentSelect").selectedOptions[0].textContent}`;
  if (!points.length) {
    $("#trendChart").innerHTML = empty("No monthly trend is available for this area");
    return;
  }

  const width = 1000, height = 280, left = 62, right = 18, top = 14, bottom = 40;
  const values = points.map((point) => point.value);
  let low = Math.min(...values), high = Math.max(...values);
  if (low === high) { low -= Math.abs(low) * 0.05 || 1; high += Math.abs(high) * 0.05 || 1; }
  const x = (index) => left + index * (width - left - right) / Math.max(data.trend.length - 1, 1);
  const y = (value) => top + (high - value) * (height - top - bottom) / (high - low);
  let path = "", connected = false;
  const coords = data.trend.map((point, index) => {
    if (point.value === null) { connected = false; return ""; }
    const part = `${connected ? "L" : "M"}${x(index).toFixed(1)},${y(point.value).toFixed(1)}`;
    connected = true;
    return part;
  }).join(" ");
  path = coords;
  const grid = [0, 0.5, 1].map((fraction) => {
    const yy = top + fraction * (height - top - bottom);
    const value = high - fraction * (high - low);
    return `<line class="grid-line" x1="${left}" x2="${width - right}" y1="${yy}" y2="${yy}"/>
      <text class="axis-text" x="${left - 8}" y="${yy + 4}" text-anchor="end">${num(value, metric.decimals)}</text>`;
  }).join("");
  const step = Math.max(1, Math.ceil(data.trend.length / 7));
  const labels = data.trend.map((point, index) => {
    if (index % step && index !== data.trend.length - 1) return "";
    return `<text class="axis-text" x="${x(index)}" y="${height - 10}" text-anchor="middle">${esc(monthLabel(point.month))}</text>`;
  }).join("");
  const markers = data.trend.map((point, index) => point.value === null ? "" :
    `<circle cx="${x(index)}" cy="${y(point.value)}" r="3" fill="var(--primary)"><title>${esc(monthLabel(point.month))}: ${num(point.value, metric.decimals)}</title></circle>`
  ).join("");
  $("#trendChart").innerHTML = `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(metric.label)} monthly trend for ${esc(data.selected_area)}">
    ${grid}<path class="line" d="${path}" stroke="var(--primary)" stroke-width="2.5"/>${markers}${labels}
  </svg>`;
}

function renderSummary() {
  const metricCells = (row, metric) => {
    const values = row.metrics[metric.field];
    const value = currentValue(values);
    return `<td class="r">${value === null ? "–" : num(value, metric.decimals)}</td>
      <td class="r">${values.delta_pct === null ? "–" : `${num(values.delta_pct, 1)}%`}</td>`;
  };
  $("#summarySub").textContent = `Current workbook value where available; otherwise Post Jan-Nov comparator · ${monthLabel(data.period)}`;
  $("#summaryTable tbody").innerHTML = data.summary.map((row) => `<tr>
    <td><b>${esc(row.area)}</b></td>${METRICS.map((metric) => metricCells(row, metric)).join("")}
  </tr>`).join("") || `<tr><td colspan="9">${empty()}</td></tr>`;
}

function render() {
  if (!data.period) {
    $("#fuelCpCards").innerHTML = empty("Fuel & CP workbook data has not been imported");
    $("#trendChart").innerHTML = "";
    $("#summaryTable tbody").innerHTML = `<tr><td colspan="9">${empty("No summary data")}</td></tr>`;
    $("#trendSub").textContent = "";
    $("#summarySub").textContent = "";
    return;
  }
  renderCards();
  renderTrend();
  renderSummary();
}

reload();
