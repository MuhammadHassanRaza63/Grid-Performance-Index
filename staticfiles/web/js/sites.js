import { $, $$, GROUP_CLASS, api, kpiIcon, belowBase, debounce, empty, esc, fillSelect, fmtKpi, monthLabel, num, params, qs, setParams, toast, wireGeo, BASE } from "./core.js";

const LABELS = {
  revenue_group: "All revenue groups", classification: "All classifications", dg_status: "DG status", bb_type: "BB type",
  bb_aging: "BB aging", hub_type: "HUB / single", terrain: "Terrain", tower_type: "Tower type", site_type: "Site type",
  sharing_status: "Sharing status", sharing_model: "Sharing model", operator: "Operator", solar_status: "Solar status",
  coa_info: "Rollout / COA", technology: "Technology", txn_method: "Transmission", li_bb_category: "Li-ion capacity",
  bb_milestone_y26: "Y26 BB milestone",
};
const COLS = [
  ["site_id", "Site", "site_id"], ["revenue_group", "Group", "revenue_group"], ["classification", "Class", "classification"],
  ["sub_region", "Sub-region", "grid__sub_region__name"], ["grid", "Grid", "grid__code"], ["district", "District", "district__name"],
  ["city", "City", "city"], ["hub_type", "HUB / single", "hub_type"], ["dg_status", "DG", "dg_status"], ["bb_type", "BB type", "bb_type"],
  ["terrain", "Terrain", "terrain"],
];
const DIM_KEYS = Object.keys(LABELS);
let state = params();
state.page = Number(state.page || 1);
state.page_size = Number(state.page_size || 50);
state.sort = state.sort || "site_id";
let last;

function query(extra = {}) {
  const o = { q: state.q, sub_region: state.sub_region, grid: state.grid, chronic: state.chronic, inactive: state.inactive, has_issue: state.has_issue, city: state.city };
  DIM_KEYS.forEach((k) => (o[k] = state[k]));
  return { ...o, ...extra };
}

async function init() {
  let filters;
  try { filters = await api("/api/filters/"); } catch (e) { toast(e.message, true); return; }
  wireGeo(filters, $("#fSub"), $("#fGrid"), state, () => change({ sub_region: $("#fSub").value, grid: $("#fGrid").value }));
  $$("[data-dim]").forEach((sel) => {
    const k = sel.dataset.dim;
    const vals = (filters.dims[k] || []).map((v) => ({ value: v, label: v }));
    vals.push({ value: "__blank__", label: "(blank)" });
    fillSelect(sel, vals, { all: LABELS[k], selected: state[k] || "" });
    sel.addEventListener("change", () => change({ [k]: sel.value }));
  });
  const advanced = DIM_KEYS.filter((k) => !["revenue_group", "classification"].includes(k)).some((k) => state[k]) || state.chronic || state.inactive;
  if (advanced) toggleMore(true);
  $("#btnMore").addEventListener("click", () => toggleMore($("#more").hidden));
  $("#q").value = state.q || "";
  $("#q").addEventListener("input", debounce(() => change({ q: $("#q").value.trim() }), 350));
  $("#fChronic").checked = state.chronic === "1";
  $("#fChronic").addEventListener("change", () => change({ chronic: $("#fChronic").checked ? "1" : "" }));
  $("#fInactive").checked = state.inactive === "1";
  $("#fInactive").addEventListener("change", () => change({ inactive: $("#fInactive").checked ? "1" : "" }));
  $("#pageSize").value = String(state.page_size);
  $("#pageSize").addEventListener("change", () => change({ page_size: Number($("#pageSize").value) }));
  $("#prev").addEventListener("click", () => change({ page: state.page - 1 }, false));
  $("#next").addEventListener("click", () => change({ page: state.page + 1 }, false));
  load();
}

function toggleMore(open) {
  $("#more").hidden = !open;
  $("#btnMore").setAttribute("aria-expanded", String(open));
}

function change(patch, resetPage = true) {
  state = { ...state, ...patch };
  if (resetPage && !("page" in patch)) state.page = 1;
  setParams({ ...query(), sort: state.sort === "site_id" ? "" : state.sort, page: state.page > 1 ? state.page : "", page_size: state.page_size !== 50 ? state.page_size : "" });
  load();
}

async function load() {
  $("#btnCsv").href = BASE + "/api/sites/?" + qs({ ...query(), sort: state.sort, format: "csv" });
  renderChips();
  try {
    last = await api("/api/sites/?" + qs({ ...query(), sort: state.sort, page: state.page, page_size: state.page_size }));
    render();
  } catch (e) { toast(e.message, true); }
}

function renderChips() {
  const chips = [];
  const add = (label, key) => chips.push(`<button class="badge" type="button" data-clear="${esc(key)}" title="Remove filter">${esc(label)} ✕</button>`);
  if (state.q) add(`Search: ${state.q}`, "q");
  if (state.city) add(`City: ${state.city}`, "city");
  if (state.chronic === "1") add("Chronic below base", "chronic");
  if (state.has_issue) add(`Open issues: ${state.has_issue}`, "has_issue");
  DIM_KEYS.forEach((k) => state[k] && add(`${LABELS[k].replace(/^All /, "")}: ${state[k] === "__blank__" ? "(blank)" : state[k]}`, k));
  $("#chips").innerHTML = chips.join("");
  $("#chips").hidden = !chips.length;
  $$("#chips [data-clear]").forEach((b) => b.addEventListener("click", () => {
    const k = b.dataset.clear;
    const sel = document.querySelector(`[data-dim="${k}"]`);
    if (sel) sel.value = "";
    if (k === "q") $("#q").value = "";
    if (k === "chronic") $("#fChronic").checked = false;
    change({ [k]: "" });
  }));
}

function sortHead(key, label, cls = "", icon = "") {
  const on = state.sort.replace("-", "") === key;
  const arrow = on ? (state.sort.startsWith("-") ? "▼" : "▲") : "↕";
  return `<th class="sort ${cls}${on ? " on" : ""}" data-sort="${key}" scope="col">${icon}${esc(label)}<span class="arr">${arrow}</span></th>`;
}

function render() {
  const kpis = last.kpis;
  $("#tbl thead").innerHTML = "<tr>" + COLS.map(([, l, s]) => sortHead(s, l)).join("") +
    kpis.map((k) => sortHead("k_" + k.code, `${k.short} ${monthLabel(k.latest)}`, "r", kpiIcon(k, "sm"))).join("") + "</tr>";
  $$("#tbl th[data-sort]").forEach((th) => th.addEventListener("click", () => {
    const k = th.dataset.sort;
    const cur = state.sort;
    const desc = k.startsWith("k_") ? !(cur === "-" + k) : cur === k;
    change({ sort: (desc ? "-" : "") + k });
  }));
  const body = last.results.map((r) => {
    const cells = COLS.map(([f]) => {
      if (f === "site_id") return `<td><a href="${BASE}/sites/${r.site_id}/"><b>${r.site_id}</b></a>${r.is_active ? "" : ' <span class="badge danger">inactive</span>'}</td>`;
      if (f === "revenue_group") return `<td>${r.revenue_group ? `<span class="badge ${GROUP_CLASS[r.revenue_group] || ""}">${esc(r.revenue_group)}</span>` : "–"}</td>`;
      return `<td>${esc(r[f] || "–")}</td>`;
    }).join("");
    const kc = kpis.map((k) => {
      const v = r.kpis[k.code];
      return `<td class="r${belowBase(v, k, r.revenue_group) ? " cell-bad" : ""}">${fmtKpi(v, k, { short: true })}</td>`;
    }).join("");
    return `<tr class="link" data-id="${r.site_id}">${cells}${kc}</tr>`;
  }).join("");
  $("#tbl tbody").innerHTML = body || `<tr><td colspan="${COLS.length + kpis.length}">${empty("No sites match these filters")}</td></tr>`;
  $$("#tbl tbody tr.link").forEach((tr) => tr.addEventListener("click", (e) => {
    if (!e.target.closest("a")) location.href = `${BASE}/sites/${tr.dataset.id}/`;
  }));
  const from = last.count ? (last.page - 1) * last.page_size + 1 : 0;
  $("#info").textContent = `${num(from)}–${num(Math.min(last.page * last.page_size, last.count))} of ${num(last.count)} sites`;
  $("#pageNo").textContent = `Page ${last.page} / ${last.pages}`;
  $("#prev").disabled = last.page <= 1;
  $("#next").disabled = last.page >= last.pages;
  state.page = last.page;
}

init();
