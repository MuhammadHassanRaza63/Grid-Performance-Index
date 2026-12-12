// Shared helpers: API calls, formatting, URL state, small UI utilities.

export const GROUPS = ["Platinum+", "PGS", "SB"];
export const GROUP_VAR = { "Platinum+": "--g-pplus", PGS: "--g-pgs", SB: "--g-sb", All: "--g-all" };
export const GROUP_CLASS = { "Platinum+": "g-pplus", PGS: "g-pgs", SB: "g-sb" };

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function esc(v) {
  return String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

export function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}
export const groupColor = (g) => cssVar(GROUP_VAR[g] || "--primary");

function csrf() {
  const m = document.cookie.match(/(?:^|; )csrftoken=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : "";
}

// The app is mounted under a prefix (/standing) inside the RCTO Central site: base.html sets it.
export const BASE = window.SDB_BASE || "";

export async function api(url, { method = "GET", body, form } = {}) {
  if (url.startsWith("/") && !url.startsWith(BASE + "/")) url = BASE + url;
  const opts = { method, headers: { Accept: "application/json" }, credentials: "same-origin" };
  if (method !== "GET") opts.headers["X-CSRFToken"] = csrf();
  if (form) opts.body = form;
  else if (body !== undefined) {
    opts.headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(url, opts);
  if (res.status === 401 || res.redirected && res.url.includes("/login")) {
    location.href = BASE + "/login/?next=" + encodeURIComponent(location.pathname + location.search);
    throw new Error("Session expired");
  }
  let data = null;
  try { data = await res.json(); } catch { /* non-JSON */ }
  if (!res.ok) throw new Error((data && data.error) || `Request failed (${res.status})`);
  return data;
}

// ------------------------------------------------------------- URL state
export function params() {
  return Object.fromEntries(new URLSearchParams(location.search));
}
export function setParams(obj, { replace = true } = {}) {
  const p = new URLSearchParams(location.search);
  for (const [k, v] of Object.entries(obj)) {
    if (v === "" || v === null || v === undefined || v === false) p.delete(k);
    else p.set(k, v);
  }
  const url = location.pathname + (p.toString() ? "?" + p : "");
  history[replace ? "replaceState" : "pushState"](null, "", url);
  return p;
}
export function qs(obj) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(obj)) if (v !== "" && v !== null && v !== undefined) p.set(k, v);
  return p.toString();
}

// ------------------------------------------------------------- formatting
const nf = (d) => new Intl.NumberFormat("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
export function num(v, d = 0) {
  if (v === null || v === undefined || Number.isNaN(v)) return "–";
  return nf(d).format(v);
}
export function compact(v) {
  if (v === null || v === undefined) return "–";
  const a = Math.abs(v);
  if (a >= 1e9) return num(v / 1e9, 2) + "B";
  if (a >= 1e6) return num(v / 1e6, 2) + "M";
  if (a >= 1e4) return num(v / 1e3, 1) + "K";
  return num(v, a < 10 ? 2 : 0);
}
export function fmtKpi(v, k, { short = false } = {}) {
  if (v === null || v === undefined) return "–";
  if (k.unit === "%") return num(v, k.decimals ?? 2) + "%";
  if (k.code === "revenue" || (short && Math.abs(v) >= 10000)) return compact(v);
  return num(v, k.decimals ?? 1);
}
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function monthLabel(iso) {
  if (!iso) return "";
  const [y, m] = String(iso).split("-").map(Number);
  return `${MON[m - 1]}-${String(y).slice(2)}`;
}
export function dateTime(iso) {
  if (!iso) return "–";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return esc(iso);
  return d.toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}
export function dateOnly(iso) {
  if (!iso) return "–";
  const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number);
  if (!y) return esc(iso);
  return `${String(d).padStart(2, "0")} ${MON[m - 1]} ${y}`;
}

/** Is a KPI value below the base threshold for this revenue group? */
export function belowBase(v, k, group) {
  const t = k.thresholds && k.thresholds[group];
  if (!t || t.base === null || t.base === undefined || v === null || v === undefined) return false;
  return k.higher_is_better ? v < t.base : v > t.base;
}

export function deltaBadge(cur, prev, k) {
  if (cur === null || prev === null || cur === undefined || prev === undefined || prev === 0) return "";
  const diff = cur - prev;
  const pct = k.unit === "%" ? diff : (diff / Math.abs(prev)) * 100;
  const label = k.unit === "%" ? `${diff >= 0 ? "+" : ""}${num(diff, 2)} pts` : `${pct >= 0 ? "+" : ""}${num(pct, 1)}%`;
  const flat = Math.abs(pct) < 0.05;
  const good = k.higher_is_better ? diff > 0 : diff < 0;
  const cls = flat ? "flat" : good ? "good" : "bad";
  const arrow = flat ? "→" : diff > 0 ? "▲" : "▼";
  return `<span class="delta ${cls}" title="vs previous month">${arrow} ${label}</span>`;
}

// ------------------------------------------------------------- KPI icons
// name -> [accent CSS var, SVG inner markup on a 24x24 stroke grid]
const ICONS = {
  tower: ["--ic-blue", '<path d="M12 9v12M8.5 21 12 9l3.5 12M9.6 16h4.8"/><circle cx="12" cy="7" r="1.6"/><path d="M8.2 3.8a5.4 5.4 0 0 0 0 6.4M15.8 3.8a5.4 5.4 0 0 1 0 6.4M5.6 1.8a9 9 0 0 0 0 10.4M18.4 1.8a9 9 0 0 1 0 10.4"/>'],
  "power-off": ["--ic-red", '<path d="M13 2 5 13h6l-1 9 4-5.5"/><path d="M15.5 12.5 19 8h-5"/><path d="m3 3 18 18"/>'],
  phone: ["--ic-green", '<path d="M5 3h3.5l1.8 4.5-2.3 1.4a11 11 0 0 0 7.1 7.1l1.4-2.3L21 15.5V19a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2Z"/>'],
  data: ["--ic-violet", '<path d="M7 20V5M3.5 8.5 7 5l3.5 3.5"/><path d="M17 4v15M13.5 15.5 17 19l3.5-3.5"/>'],
  money: ["--ic-amber", '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.8"/><path d="M6 9.5v5M18 9.5v5"/>'],
  fuel: ["--ic-orange", '<path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M4 10h10"/><path d="M14 8h2a2 2 0 0 1 2 2v6a1.5 1.5 0 0 0 3 0V8.5L18 5.5"/>'],
  bolt: ["--ic-yellow", '<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z"/>'],
  battery: ["--ic-teal", '<rect x="2.5" y="7" width="17" height="10" rx="2"/><path d="M22 11v2"/><path d="M6 10v4M9.5 10v4M13 10v4"/>'],
  "signal-5g": ["--ic-indigo", '<path d="M2.5 9h5.5M2.5 9v3h3.5a2 2 0 0 1 0 4H2.5"/><path d="M15.5 9.5a3 3 0 0 0-2.5-1.5h-.5a3 3 0 0 0-3 3v2a3 3 0 0 0 3 3h.5a3 3 0 0 0 3-3V12h-3"/><path d="M19 6.5a6 6 0 0 1 0 7M21.5 4a9.5 9.5 0 0 1 0 12"/>'],
  complaint: ["--ic-pink", '<path d="M21 12a8 8 0 0 1-11.6 7.1L3 21l1.9-5.9A8 8 0 1 1 21 12Z"/><path d="M12 8v4.5M12 15.5h.01"/>'],
  chart: ["--ic-blue", '<path d="M3 3v18h18"/><path d="m7 15 4-5 3 3 5-6"/>'],
};

/** <span> icon badge for a KPI ({icon} from the API). size: "md" | "sm" */
export const kpiColor = (k) => (ICONS[(k && k.icon) || "chart"] || ICONS.chart)[0];
export function kpiIcon(k, size = "md") {
  const [color, svg] = ICONS[(k && k.icon) || "chart"] || ICONS.chart;
  return `<span class="kpi-ico ${size}" style="--ic:var(${color})" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${svg}</svg></span>`;
}

// ------------------------------------------------------------- UI bits
export function debounce(fn, ms = 300) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

let toastTimer;
export function toast(msg, err = false) {
  let el = $("#toast");
  if (!el) {
    el = document.createElement("div");
    el.id = "toast";
    el.className = "toast";
    el.setAttribute("role", "status");
    document.body.append(el);
  }
  el.textContent = msg;
  el.classList.toggle("err", err);
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 3200);
}

export function empty(msg = "No data for this selection") {
  return `<div class="empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><span>${esc(msg)}</span></div>`;
}

export function fillSelect(sel, values, { all = "All", selected = "" } = {}) {
  sel.innerHTML = `<option value="">${esc(all)}</option>` +
    values.map((v) => {
      const val = typeof v === "object" ? v.value : v;
      const lbl = typeof v === "object" ? v.label : v;
      return `<option value="${esc(val)}"${String(val) === String(selected) ? " selected" : ""}>${esc(lbl)}</option>`;
    }).join("");
}

/** Wire sub-region + grid selects (grid list follows the chosen sub-region). */
export function wireGeo(filters, subSel, gridSel, state, onChange) {
  const subs = filters.sub_regions;
  fillSelect(subSel, subs.map((s) => s.name), { all: "All sub-regions", selected: state.sub_region || "" });
  const refreshGrids = () => {
    const s = subs.find((x) => x.name === subSel.value);
    const grids = s ? s.grids : subs.flatMap((x) => x.grids).sort();
    fillSelect(gridSel, grids, { all: "All grids", selected: state.grid || "" });
    if (state.grid && !grids.includes(state.grid)) gridSel.value = "";
  };
  refreshGrids();
  subSel.addEventListener("change", () => { refreshGrids(); gridSel.value = ""; onChange(); });
  gridSel.addEventListener("change", onChange);
}

// theme + mobile nav (runs on every page)
(function shell() {
  const btn = $("#themeBtn");
  if (btn) {
    btn.addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem("theme", next); } catch { /* ignore */ }
      window.dispatchEvent(new Event("themechange"));
    });
  }
  const menu = $("#menuBtn");
  if (menu) menu.addEventListener("click", () => document.body.classList.toggle("nav-open"));
  document.addEventListener("click", (e) => {
    if (document.body.classList.contains("nav-open") && !e.target.closest(".side") && !e.target.closest("#menuBtn")) {
      document.body.classList.remove("nav-open");
    }
  });
})();
