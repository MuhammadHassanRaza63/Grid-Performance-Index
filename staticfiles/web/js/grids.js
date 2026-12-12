import { $, $$, GROUPS, api, kpiIcon, empty, esc, fillSelect, fmtKpi, groupColor, monthLabel, num, params, qs, setParams, toast, BASE } from "./core.js";

const LEAD_ICONS = {
  up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17l6-6 4 4 8-8"/><path d="M14 7h7v7"/></svg>',
  down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7l6 6 4-4 8 8"/><path d="M14 17h7v-7"/></svg>',
  alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 2 20h20L12 3Z"/><path d="M12 10v4M12 17.5v.01"/></svg>',
};

const state = params();
let data, sort = state.sort || "rank";

async function init() {
  let filters;
  try { filters = await api("/api/filters/"); } catch (e) { toast(e.message, true); return; }
  fillSelect($("#fSub"), filters.sub_regions.map((s) => s.name), { all: "All sub-regions", selected: state.sub_region || "" });
  fillSelect($("#fGroup"), filters.dims.revenue_group || GROUPS, { all: "All revenue groups", selected: state.revenue_group || "" });
  $("#fSub").addEventListener("change", () => { state.sub_region = $("#fSub").value; reload(); });
  $("#fGroup").addEventListener("change", () => { state.revenue_group = $("#fGroup").value; reload(); });
  $("#q").addEventListener("input", render);
  reload();
}

async function reload() {
  setParams({ sub_region: state.sub_region, revenue_group: state.revenue_group });
  try {
    data = await api("/api/grids/?" + qs({ sub_region: state.sub_region, revenue_group: state.revenue_group }));
    render();
  } catch (e) { toast(e.message, true); }
}

function heat(v, values, higherBetter) {
  const nums = values.filter((x) => x !== null && x !== undefined);
  if (v === null || v === undefined || nums.length < 2) return "";
  const min = Math.min(...nums), max = Math.max(...nums);
  if (max === min) return "";
  let t = (v - min) / (max - min);
  if (!higherBetter) t = 1 - t;
  const hue = Math.round(t * 130); // 0 red -> 130 green
  return `background:hsl(${hue} 70% 50% / .16);color:hsl(${hue} 65% ${document.documentElement.dataset.theme === "dark" ? 65 : 32}%)`;
}

function render() {
  const kpis = data.kpis;
  const term = $("#q").value.trim().toLowerCase();
  let rows = data.results.filter((g) => !term || (g.grid || "").toLowerCase().includes(term) || (g.sub_region || "").toLowerCase().includes(term));
  const key = sort.replace("-", "");
  const dir = sort.startsWith("-") ? -1 : 1;
  const val = (g) => key === "rank" ? g.rank : key === "sites" ? g.sites : key === "chronic" ? g.chronic : key === "open_issues" ? g.open_issues
    : key === "ytd" ? g.ytd.cell_avail : key.startsWith("k_") ? g.kpis[key.slice(2)] : g[key];
  rows = [...rows].sort((a, b) => {
    const x = val(a), y = val(b);
    if (x === y) return a.rank - b.rank;
    if (x === undefined || x === null) return 1;
    if (y === undefined || y === null) return -1;
    return (x > y ? 1 : -1) * dir;
  });

  $("#gridSub").textContent = `${data.results.length} grids · latest month ${kpis[0] ? monthLabel(kpis[0].latest) : "–"}`;
  const ca = kpis.find((k) => k.code === "cell_avail");
  if (ca && data.results.length) {
    const ranked = data.results.filter((g) => g.kpis.cell_avail != null);
    const best = ranked.slice(0, 3), worst = ranked.slice(-3).reverse();
    const mostChronic = [...data.results].sort((a, b) => b.chronic - a.chronic).slice(0, 3);
    const block = (title, list, fn, tone, ico) => `<article class="card card-b leader ${tone}"><h3><span class="leader-ico">${ico}</span>${title}</h3>${list.map((g) => `
      <a class="bar-row" href="${BASE}/sites/?grid=${encodeURIComponent(g.grid)}"><span class="lbl"><b>${esc(g.grid)}</b> <small class="muted">${esc(g.sub_region || "")}</small></span><span class="val">${fn(g)}</span></a>`).join("")}</article>`;
    $("#leaders").innerHTML =
      block("Top availability", best, (g) => fmtKpi(g.kpis.cell_avail, ca), "tone-ok", LEAD_ICONS.up) +
      block("Lowest availability", worst, (g) => `<span class="cell-bad">${fmtKpi(g.kpis.cell_avail, ca)}</span>`, "tone-bad", LEAD_ICONS.down) +
      block("Most chronic sites", mostChronic, (g) => `${num(g.chronic)} sites`, "tone-warn", LEAD_ICONS.alert);
  } else $("#leaders").innerHTML = "";

  const th = (k, l, cls = "r", icon = "") => {
    const on = key === k;
    return `<th class="sort ${cls}${on ? " on" : ""}" data-sort="${k}">${icon}${esc(l)}<span class="arr">${on ? (dir < 0 ? "▼" : "▲") : "↕"}</span></th>`;
  };
  $("#tbl thead").innerHTML = `<tr>${th("rank", "#")}${th("grid", "Grid", "")}${th("sub_region", "Sub-region", "")}${th("sites", "Sites")}
    <th>Mix</th>${kpis.map((k) => th("k_" + k.code, `${k.short} ${monthLabel(k.latest)}`, "r", kpiIcon(k, "sm"))).join("")}${ca ? th("ytd", "Avail YTD") : ""}${th("chronic", "Chronic")}${th("open_issues", "Open issues")}</tr>`;
  $$("#tbl th[data-sort]").forEach((h) => h.addEventListener("click", () => {
    const k = h.dataset.sort;
    sort = key === k ? (dir > 0 ? "-" + k : k) : (["rank", "grid", "sub_region"].includes(k) ? k : "-" + k);
    setParams({ sort });
    render();
  }));
  const colVals = Object.fromEntries(kpis.map((k) => [k.code, data.results.map((g) => g.kpis[k.code])]));
  $("#tbl tbody").innerHTML = rows.map((g) => {
    const mix = GROUPS.map((x) => `<i style="width:${g.sites ? (g.groups[x] / g.sites) * 100 : 0}%;background:${groupColor(x)}" title="${esc(x)}: ${g.groups[x]}"></i>`).join("");
    return `<tr class="link" data-grid="${esc(g.grid)}">
      <td class="r"><b>${g.rank}</b></td><td><b>${esc(g.grid)}</b></td><td>${esc(g.sub_region || "–")}</td><td class="r">${num(g.sites)}</td>
      <td style="min-width:110px"><div class="stackbar" style="height:8px;background:var(--surface-2)">${mix}</div></td>
      ${kpis.map((k) => {
        const v = g.kpis[k.code];
        const prev = g.prev[k.code];
        const arrow = v != null && prev != null && Math.abs(v - prev) > 1e-9 ? ((v > prev) === k.higher_is_better ? '<small class="cell-good"> ▲</small>' : '<small class="cell-bad"> ▼</small>') : "";
        return `<td class="r"><span class="heat" style="${heat(v, colVals[k.code], k.higher_is_better)}">${fmtKpi(v, k, { short: true })}</span>${arrow}</td>`;
      }).join("")}
      ${ca ? `<td class="r">${fmtKpi(g.ytd.cell_avail, ca)}</td>` : ""}
      <td class="r">${g.chronic ? `<a class="cell-bad" href="${BASE}/sites/?${qs({ grid: g.grid, chronic: 1 })}">${num(g.chronic)}</a>` : "0"}</td>
      <td class="r">${g.open_issues ? `<a href="${BASE}/issues/?${qs({ grid: g.grid })}">${num(g.open_issues)}</a>` : "0"}</td></tr>`;
  }).join("") || `<tr><td colspan="20">${empty()}</td></tr>`;
  $$("#tbl tbody tr.link").forEach((tr) => tr.addEventListener("click", (e) => {
    if (!e.target.closest("a")) location.href = BASE + "/sites/?" + qs({ grid: tr.dataset.grid, revenue_group: state.revenue_group });
  }));
}

window.addEventListener("themechange", () => data && render());
init();
