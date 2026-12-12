import { $, $$, api, dateTime, debounce, empty, esc, num, params, qs, setParams, toast, wireGeo, BASE } from "./core.js";

let state = { state: "open", page: 1, ...params() };
state.page = Number(state.page || 1);
let last, current, canEdit = false;

async function init() {
  let filters;
  try { filters = await api("/api/filters/"); } catch (e) { toast(e.message, true); return; }
  wireGeo(filters, $("#fSub"), $("#fGrid"), state, () => change({ sub_region: $("#fSub").value, grid: $("#fGrid").value }));
  $("#q").value = state.q || "";
  $("#q").addEventListener("input", debounce(() => change({ q: $("#q").value.trim() }), 350));
  $$("#fState button").forEach((b) => b.addEventListener("click", () => change({ state: b.dataset.v })));
  $("#prev").addEventListener("click", () => change({ page: state.page - 1 }, false));
  $("#next").addEventListener("click", () => change({ page: state.page + 1 }, false));
  $("#dSave").addEventListener("click", save);
  load();
}

function change(patch, reset = true) {
  state = { ...state, ...patch };
  if (reset && !("page" in patch)) state.page = 1;
  setParams({ type: state.type, q: state.q, sub_region: state.sub_region, grid: state.grid, state: state.state === "open" ? "" : state.state, page: state.page > 1 ? state.page : "" });
  load();
}

async function load() {
  $$("#fState button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === state.state)));
  try {
    last = await api("/api/issues/?" + qs({ type: state.type, q: state.q, sub_region: state.sub_region, grid: state.grid, state: state.state, page: state.page }));
  } catch (e) { toast(e.message, true); return; }
  canEdit = last.can_edit;
  const total = last.types.reduce((a, t) => a + t.count, 0);
  $("#tabs").innerHTML = `<button role="tab" type="button" data-t="" aria-selected="${!state.type}">All <span class="n">${num(total)}</span></button>` +
    last.types.map((t) => `<button role="tab" type="button" data-t="${esc(t.value)}" aria-selected="${state.type === t.value}">${esc(t.label)} <span class="n">${num(t.count)}</span></button>`).join("");
  $$("#tabs button").forEach((b) => b.addEventListener("click", () => change({ type: b.dataset.t })));

  $("#tbl tbody").innerHTML = last.results.map((i) => `
    <tr class="link" data-id="${i.id}">
      <td><b>${esc(i.type_label)}</b></td>
      <td>${i.site_code ? `<a href="${BASE}/sites/${i.site_code}/">${i.site_code}</a>` : "–"}</td>
      <td>${esc(i.grid || "–")}</td>
      <td>${esc(i.reference || "–")}</td>
      <td class="wrap">${esc(i.title || "")}${i.category ? `<br><small class="muted">${esc(i.category)}</small>` : ""}</td>
      <td>${dateTime(i.occurred_at)}</td>
      <td class="r">${i.aging_days != null ? num(i.aging_days, 1) : "–"}</td>
      <td><span class="badge ${i.is_open ? "open" : "closed"}">${esc(i.status || (i.is_open ? "Open" : "Closed"))}</span>${i.edited_in_app ? ' <small class="muted" title="Updated in this app">✎</small>' : ""}</td>
      <td class="wrap">${esc(i.rca || "")}${i.action_plan ? `<br><small class="muted">${esc(i.action_plan)}</small>` : ""}</td>
      <td>${esc(i.timeline || "–")}</td>
    </tr>`).join("") || `<tr><td colspan="10">${empty("No issues for this selection")}</td></tr>`;
  $$("#tbl tbody tr.link").forEach((tr) => tr.addEventListener("click", (e) => { if (!e.target.closest("a")) open(tr.dataset.id); }));
  $("#info").textContent = `${num(last.count)} issue${last.count === 1 ? "" : "s"}`;
  $("#pageNo").textContent = `Page ${last.page} / ${last.pages}`;
  $("#prev").disabled = last.page <= 1;
  $("#next").disabled = last.page >= last.pages;
  state.page = last.page;
}

async function open(id) {
  try { current = await api(`/api/issues/${id}/`); } catch (e) { toast(e.message, true); return; }
  const i = current;
  $("#dType").textContent = i.type_label;
  $("#dTitle").textContent = i.site_code ? `Site ${i.site_code}` : i.reference || "Issue";
  $("#dFacts").innerHTML = [
    ["Reference", i.reference], ["Title", i.title], ["Category", i.category], ["Sub-region", i.sub_region], ["Grid", i.grid],
    ["Occurred", dateTime(i.occurred_at)], ["Aging (days)", i.aging_days != null ? num(i.aging_days, 1) : ""], ["Last update", dateTime(i.updated_at)],
  ].filter(([, v]) => v).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("");
  $("#eStatus").value = i.status || "";
  $("#eOpen").checked = i.is_open;
  $("#eRca").value = i.rca || "";
  $("#ePlan").value = i.action_plan || "";
  $("#eTimeline").value = i.timeline || "";
  $("#dEdit").disabled = !canEdit;
  $("#dSave").hidden = !canEdit;
  $("#dAttrs").innerHTML = Object.entries(i.attributes || {}).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("") || "<dd class='muted'>–</dd>";
  $("#dEvents").innerHTML = i.events.length ? i.events.map((e) => `<div><b>${esc(e.user)}</b> <small class="muted">${dateTime(e.at)}</small><br>${
    Object.entries(e.changes).map(([f, [a, b]]) => `${esc(f)}: <s class="muted">${esc(String(a) || "–")}</s> → ${esc(String(b) || "–")}`).join("<br>")}</div>`).join("")
    : '<p class="muted">No changes made in the app yet.</p>';
  $("#drawer").showModal();
}

async function save() {
  if (!current) return;
  const body = { status: $("#eStatus").value.trim(), is_open: $("#eOpen").checked, rca: $("#eRca").value, action_plan: $("#ePlan").value, timeline: $("#eTimeline").value.trim() };
  $("#dSave").disabled = true;
  try {
    await api(`/api/issues/${current.id}/`, { method: "POST", body });
    toast("Issue updated");
    $("#drawer").close();
    load();
  } catch (e) { toast(e.message, true); } finally { $("#dSave").disabled = false; }
}

init();
