import { lineChart, sparkline } from "./charts.js";
import {
  $, GROUPS, api, belowBase, kpiIcon, kpiColor, deltaBadge, empty, esc, fillSelect, fmtKpi, groupColor, monthLabel, num, params, qs, setParams, toast, wireGeo, BASE } from "./core.js";

const state = params();
let filters, data, trend, trendCode = state.kpi || "cell_avail";
const hiddenSeries = new Set();

function scopeQS(extra = {}) {
  return qs({ sub_region: state.sub_region, grid: state.grid, revenue_group: state.revenue_group, ...extra });
}

async function init() {
  try {
    filters = await api("/api/filters/");
  } catch (e) { toast(e.message, true); return; }
  wireGeo(filters, $("#fSub"), $("#fGrid"), state, onFilter);
  fillSelect($("#fGroup"), filters.dims.revenue_group || GROUPS, { all: "All revenue groups", selected: state.revenue_group || "" });
  $("#fGroup").addEventListener("change", onFilter);
  $("#btnReset").addEventListener("click", () => {
    $("#fSub").value = ""; $("#fSub").dispatchEvent(new Event("change"));
    $("#fGroup").value = ""; onFilter();
  });
  load();
}

function onFilter() {
  state.sub_region = $("#fSub").value;
  state.grid = $("#fGrid").value;
  state.revenue_group = $("#fGroup").value;
  setParams({ sub_region: state.sub_region, grid: state.grid, revenue_group: state.revenue_group });
  load();
}

async function load() {
  document.body.style.cursor = "progress";
  try {
    data = await api("/api/dashboard/?" + scopeQS());
    render();
  } catch (e) {
    toast(e.message, true);
  } finally {
    document.body.style.cursor = "";
  }
}

function scopeLabel() {
  return [state.grid || state.sub_region || "Central region", state.revenue_group].filter(Boolean).join(" · ");
}

function render() {
  const s = data.summary;
  const cell = data.kpis.find((k) => k.code === "cell_avail");
  $("#subtitle").textContent = `${scopeLabel()} · data till ${cell ? monthLabel(cell.latest) : "–"}`;
  $("#heroTitle").textContent = scopeLabel();

  const link = (extra) => BASE + "/sites/?" + scopeQS(extra);
  const stats = [
    ["Network sites", num(s.sites), link({})],
    ["Core locations", num(s.core_locations), link({ hub_type: "Core Location" })],
    ["Grids", num(s.grids), BASE + "/grids/?" + scopeQS()],
    ["Districts", num(s.districts), null],
    ["Chronic below base", num(s.chronic), link({ chronic: 1 }), true],
    ["Open issues", num(s.open_issues), BASE + "/issues/?" + qs({ sub_region: state.sub_region, grid: state.grid }), true],
  ];
  $("#heroStats").innerHTML = stats.map(([l, v, href, alert]) => {
    const inner = `<b>${v}</b><span>${esc(l)}</span>`;
    return href ? `<a class="hero-stat${alert ? " alert" : ""}" href="${href}" style="color:inherit;text-decoration:none">${inner}</a>` : `<div class="hero-stat">${inner}</div>`;
  }).join("");

  const total = s.groups.reduce((a, g) => a + g.count, 0) || 1;
  $("#groupBar").innerHTML = s.groups.map((g) => `<i style="width:${(g.count / total) * 100}%;background:${groupColor(g.name)}" title="${esc(g.name)}: ${num(g.count)}"></i>`).join("");
  $("#groupLegend").innerHTML = s.groups.map((g) => `<span><i class="dot" style="background:${groupColor(g.name)}"></i>${esc(g.name)} <b>${num(g.count)}</b> <span style="opacity:.7">${num((g.count / total) * 100, 1)}%</span></span>`).join("");

  const maxSub = Math.max(1, ...s.sub_regions.map((x) => x.count));
  $("#subs").innerHTML = s.sub_regions.length ? s.sub_regions.map((x, idx) => `
    <a class="sub-card${state.sub_region === x.name ? " active" : ""}" href="#" data-sub="${esc(x.name)}" style="--i:${idx}">
      <small class="muted">${esc(x.region || "")}</small>
      <div style="font-weight:700">${esc(x.name)}</div>
      <b>${num(x.count)}</b><span class="sub-pct">${num((x.count / total) * 100, 1)}% of sites</span>
      <div class="meter"><i style="width:${(x.count / maxSub) * 100}%"></i></div>
    </a>`).join("") : empty();
  $("#subs").querySelectorAll("[data-sub]").forEach((a) => a.addEventListener("click", (e) => {
    e.preventDefault();
    const v = a.dataset.sub;
    $("#fSub").value = state.sub_region === v ? "" : v;
    $("#fSub").dispatchEvent(new Event("change"));
  }));

  renderKpis();
  renderTrend();
  renderBreakdowns();
}

function renderKpis() {
  const kpis = data.kpis.filter((k) => k.on_dashboard);
  if (!kpis.length) { $("#kpis").innerHTML = `<div class="card">${empty("No KPI data yet. Import the Tracker workbook first.")}</div>`; return; }
  const groups = state.revenue_group ? [state.revenue_group] : GROUPS;
  $("#kpis").innerHTML = kpis.map((k, idx) => {
    const all = k.groups.All;
    const cell = (g, p) => {
      const v = k.groups[g] ? k.groups[g][p] : null;
      return `<td class="${belowBase(v, k, g) ? "below" : ""}">${fmtKpi(v, k, { short: true })}</td>`;
    };
    return `<article class="card kpi" style="--ic:var(${kpiColor(k)});--i:${idx}">
      <div class="kpi-top">${kpiIcon(k)}<div><h3>${esc(k.name)}</h3><span class="unit">${esc(k.unit)}${k.agg === "sum" ? " · total" : " · per site"}</span></div>
        <span class="as-of">${monthLabel(k.latest)}</span></div>
      <div class="kpi-main"><b>${fmtKpi(all.last_month, k, { short: true })}</b>${deltaBadge(all.last_month, all.prev_month, k)}
        <div class="spark" data-spark="${esc(k.code)}"></div></div>
      <table><thead><tr><th></th>${groups.map((g) => `<th><span class="dot" style="background:${groupColor(g)}"></span> ${esc(g)}</th>`).join("")}${groups.length > 1 ? "<th>All</th>" : ""}</tr></thead>
      <tbody>${[["ytd", "YTD"], ["last_q", "Last Q"], ["last_month", "Last month"]].map(([p, l]) =>
        `<tr><td>${l}</td>${groups.map((g) => cell(g, p)).join("")}${groups.length > 1 ? cell("All", p) : ""}</tr>`).join("")}</tbody></table>
    </article>`;
  }).join("");
  kpis.forEach((k) => sparkline($(`[data-spark="${k.code}"]`), k.groups.All.trend, `var(${kpiColor(k)})`));
}

function renderTrend() {
  const kpis = data.kpis.filter((k) => k.on_dashboard);
  if (!kpis.length) { $("#trendChart").innerHTML = empty(); return; }
  if (!kpis.find((k) => k.code === trendCode)) trendCode = kpis[0].code;
  $("#trendTabs").innerHTML = kpis.map((k) => `<button type="button" data-k="${esc(k.code)}" style="--ic:var(${kpiColor(k)})" aria-pressed="${k.code === trendCode}">${kpiIcon(k, "sm")}${esc(k.short)}</button>`).join("");
  $("#trendTabs").querySelectorAll("button").forEach((b) => b.addEventListener("click", () => {
    trendCode = b.dataset.k;
    setParams({ kpi: trendCode });
    renderTrend();
  }));
  const k = kpis.find((x) => x.code === trendCode);
  const groups = state.revenue_group ? [state.revenue_group] : [...GROUPS, "All"];
  const series = groups.filter((g) => !hiddenSeries.has(g)).map((g) => ({
    name: g, color: groupColor(g), values: k.groups[g].trend, width: g === "All" ? 2.6 : 2, dash: g === "All" ? "6 4" : "",
  }));
  $("#trendSub").textContent = `${k.name} (${k.unit}) · ${monthLabel(k.trend_months[0])} – ${monthLabel(k.latest)}`;
  $("#trendLegend").innerHTML = groups.map((g) => `<button type="button" data-g="${esc(g)}" aria-pressed="${!hiddenSeries.has(g)}"><span class="dot" style="background:${groupColor(g)}"></span>${esc(g)}</button>`).join("");
  $("#trendLegend").querySelectorAll("button").forEach((b) => b.addEventListener("click", () => {
    const g = b.dataset.g;
    hiddenSeries.has(g) ? hiddenSeries.delete(g) : hiddenSeries.add(g);
    renderTrend();
  }));
  const base = k.thresholds && (k.thresholds.SB || k.thresholds.PGS);
  const opts = {
    labels: k.trend_months.map(monthLabel), series, height: 320,
    format: (v) => fmtKpi(v, k), yFormat: (v) => fmtKpi(v, k, { short: true }),
    deltaFormat: (d) => (k.unit === "%" ? fmtKpi(Math.abs(d), k).replace("%", " pp") : fmtKpi(Math.abs(d), k, { short: true })),
    higherIsBetter: k.higher_is_better,
    bands: k.bands || [],
    threshold: k.code === "cell_avail" && base && base.base != null && series.length ? { value: (k.thresholds[state.revenue_group] || k.thresholds.PGS || base).base, label: "Base target" } : null,
    ariaLabel: `${k.name} trend by revenue group`,
  };
  const bandNum = (v) => (v >= 1e6 ? `${+(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `${+(v / 1e3).toFixed(1)}K` : `${v}`);
  const bandRange = (b) => (b.min == null ? `< ${bandNum(b.max)}` : b.max == null ? `≥ ${bandNum(b.min)}` : `${bandNum(b.min)} – ${bandNum(b.max)}`);
  $("#trendBands").hidden = !(k.bands && k.bands.length);
  $("#trendBands").innerHTML = (k.bands || []).map((b) =>
    `<span class="band-pill" style="--bc:${esc(b.color)}"><i></i><b>${esc(b.label)}</b><small>${esc(bandRange(b))}</small></span>`).join("");
  if (!trend) trend = lineChart($("#trendChart"), opts);
  else trend.update(opts);
}

const CLASS_GROUP_COLOR = { PGS: "--cls-pgs", SB: "--cls-sb", Other: "--muted" };

function groupedBreakdown(b) {
  const total = b.items.reduce((a, i) => a + i.count, 0) || 1;
  const max = Math.max(1, ...b.items.map((i) => i.count));
  const blocks = b.groups.map((g) => {
    const color = `var(${CLASS_GROUP_COLOR[g.name] || "--primary"})`;
    const all = g.items.map((i) => i.value).join(",");
    const rows = g.items.map((i) => `
      <a class="bar-row" href="${BASE}/sites/?${scopeQS({ [b.field]: i.value })}">
        <span class="lbl" title="${esc(i.label)}">${esc(i.label)}</span>
        <span class="val">${num(i.count)}<small class="muted">${num((i.count / total) * 100, 1)}%</small></span>
        <span class="trk"><i style="width:${(i.count / max) * 100}%;background:${color}"></i></span></a>`).join("");
    return `<div class="cls-block" style="--c:${color}">
      <a class="cls-head" href="${BASE}/sites/?${scopeQS({ [b.field]: all })}" title="Open all ${esc(g.name)} sites">
        <span>${esc(g.name)}</span><span class="num">${num(g.total)} <small>${num((g.total / total) * 100, 1)}%</small></span></a>
      ${rows}</div>`;
  }).join("");
  return `<article class="card bd"><h3>${esc(b.label)}<small class="muted">${num(total)} sites</small></h3>${blocks}</article>`;
}

function renderBreakdowns() {
  $("#breakdowns").innerHTML = data.breakdowns.map((b) => {
    if (b.groups) return groupedBreakdown(b);
    const total = b.items.reduce((a, i) => a + i.count, 0) || 1;
    const max = Math.max(1, ...b.items.map((i) => i.count));
    const rows = b.items.slice(0, 9).map((i) => {
      const href = BASE + "/sites/?" + scopeQS({ [b.field]: i.value });
      return `<a class="bar-row${i.value === "__blank__" ? " blank" : ""}" href="${href}">
        <span class="lbl" title="${esc(i.label)}">${esc(i.label)}</span>
        <span class="val">${num(i.count)}<small class="muted">${num((i.count / total) * 100, 1)}%</small></span>
        <span class="trk"><i style="width:${(i.count / max) * 100}%"></i></span></a>`;
    }).join("");
    const more = b.items.length > 9 ? `<p class="note" style="margin-top:6px">+ ${b.items.length - 9} more values</p>` : "";
    return `<article class="card bd"><h3>${esc(b.label)}<small class="muted">${b.items.length} values</small></h3>${rows}${more}</article>`;
  }).join("");
}

window.addEventListener("themechange", () => data && render());
init();
