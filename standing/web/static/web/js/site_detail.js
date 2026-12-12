import { lineChart, sparkline } from "./charts.js";
import { $, $$, GROUP_CLASS, api, kpiIcon, kpiColor, belowBase, cssVar, dateOnly, dateTime, deltaBadge, empty, esc, fmtKpi, groupColor, monthLabel, num, BASE } from "./core.js";

const root = $("#root");
const siteId = root.dataset.site;

function fmtVal(item) {
  const v = item.value;
  if (v === null || v === undefined || v === "") return '<span class="muted">–</span>';
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (/_date$/.test(item.field) || item.field === "onair_date") return dateOnly(v);
  if (typeof v === "number") return num(v, Number.isInteger(v) ? 0 : 2);
  return esc(v);
}

async function init() {
  let s;
  try {
    s = await api(`/api/sites/${siteId}/`);
  } catch (e) {
    root.innerHTML = `<div class="card">${empty(e.message.includes("404") ? "Site not found or outside your access scope." : e.message)}</div>`;
    return;
  }
  document.title = `Site ${s.site_id} · Standing Database`;
  const map = s.latitude && s.longitude ? `https://www.google.com/maps?q=${s.latitude},${s.longitude}` : null;
  const openIssues = s.issues.filter((i) => i.is_open).length;
  const head = `
  <section class="card card-b site-hero">
    <div class="site-head">
      <div class="site-id">${esc(s.site_id)}</div>
      <div style="display:grid;gap:6px">
        <div class="meta">
          ${s.revenue_group ? `<span class="badge ${GROUP_CLASS[s.revenue_group] || ""}">${esc(s.revenue_group)}</span>` : ""}
          ${s.classification ? `<span class="badge">${esc(s.classification)}</span>` : ""}
          ${s.chronic ? '<span class="badge danger">Chronic below base</span>' : ""}
          ${openIssues ? `<span class="badge open">${openIssues} open issue${openIssues > 1 ? "s" : ""}</span>` : ""}
          ${s.is_active ? "" : '<span class="badge danger">Inactive</span>'}
        </div>
        <div class="meta">
          <span>${esc(s.region)}</span>›<a href="${BASE}/?sub_region=${encodeURIComponent(s.sub_region)}">${esc(s.sub_region)}</a>›<a href="${BASE}/sites/?grid=${encodeURIComponent(s.grid)}">${esc(s.grid)}</a>
          <span>·</span><span>${esc(s.city)}${s.district ? ", " + esc(s.district) : ""}</span>
        </div>
      </div>
      <div style="margin-left:auto;display:flex;gap:8px;flex-wrap:wrap">
        ${map ? `<a class="btn" href="${map}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 21s-7-6.3-7-12a7 7 0 0 1 14 0c0 5.7-7 12-7 12Z"/><circle cx="12" cy="9" r="2.5"/></svg>Open map</a>` : ""}
        <a class="btn" href="/admin/network/site/?q=${encodeURIComponent(s.site_id)}">Edit in admin</a>
      </div>
    </div>
  </section>`;

  const kpiTiles = s.kpis.slice(0, 7).map((k, idx) => {
    const i = k.site.length - 1;
    return `<div class="card kpi" style="--ic:var(${kpiColor(k)});--i:${idx}">
      <div class="kpi-top">${kpiIcon(k)}<div><h3>${esc(k.name)}</h3><span class="unit">${esc(k.unit)}</span></div><span class="as-of">${monthLabel(k.latest_month)}</span></div>
      <div class="kpi-main"><b class="${belowBase(k.site[i], k, s.revenue_group) ? "cell-bad" : ""}">${fmtKpi(k.site[i], k, { short: true })}</b>${deltaBadge(k.site[i], k.site[i - 1], k)}<div class="spark" data-spark="${esc(k.code)}"></div></div>
      <p class="note">${esc(s.revenue_group || "Group")} average: <b>${fmtKpi(k.group[i], k, { short: true })}</b></p>
    </div>`;
  }).join("");

  const facts = s.sections.map((sec) => `
    <article class="card card-b"><h2 style="margin-bottom:8px">${esc(sec.title)}</h2>
      <dl>${sec.items.map((it) => `<dt>${esc(it.label)}</dt><dd>${fmtVal(it)}</dd>`).join("")}</dl></article>`).join("");

  const issues = s.issues.length ? `
    <div class="table-wrap"><table class="data"><thead><tr><th>Type</th><th>Reference</th><th>Title / category</th><th>Occurred</th><th>Status</th><th>RCA / action plan</th></tr></thead>
    <tbody>${s.issues.map((i) => `<tr>
      <td><b>${esc(i.type_label)}</b></td><td>${esc(i.reference || "–")}</td><td class="wrap">${esc(i.title || "")}${i.category ? `<br><small class="muted">${esc(i.category)}</small>` : ""}</td>
      <td>${dateTime(i.occurred_at)}</td><td><span class="badge ${i.is_open ? "open" : "closed"}">${esc(i.status || (i.is_open ? "Open" : "Closed"))}</span></td>
      <td class="wrap">${esc(i.rca || "")}${i.action_plan ? `<br><small class="muted">${esc(i.action_plan)}</small>` : ""}</td></tr>`).join("")}</tbody></table></div>`
    : empty("No operational issues recorded for this site");

  root.innerHTML = `${head}
    <section class="grid"><div class="section-h"><h2>Latest KPIs</h2><p>Site value vs. average of all ${esc(s.revenue_group || "")} sites.</p></div>
      <div class="kpi-grid">${kpiTiles || `<div class="card">${empty("No KPI values for this site")}</div>`}</div></section>
    <section class="grid"><div class="section-h"><h2>KPI history</h2><p>Solid line: this site. Dashed: ${esc(s.revenue_group || "group")} average.</p></div>
      <div class="mini-charts">${s.kpis.map((k) => `<article class="card chart-card" style="--ic:var(${kpiColor(k)})"><div class="card-h">${kpiIcon(k)}<h3>${esc(k.name)}</h3><span class="sub">${esc(k.unit)}</span></div><div class="card-b"><div data-chart="${esc(k.code)}"></div></div></article>`).join("")}</div></section>
    <section class="grid"><div class="section-h"><h2>Site profile</h2></div><div class="facts">${facts}</div></section>
    <section class="card"><div class="card-h"><h2>Operational issues</h2><span class="sub">${s.issues.length} total, ${openIssues} open</span>
      <div class="right"><a class="btn sm" href="${BASE}/issues/?q=${encodeURIComponent(s.site_id)}&state=all">Open in issues</a></div></div>
      <div class="card-b" style="padding:12px 0 0">${issues}</div></section>`;

  s.kpis.slice(0, 7).forEach((k) => {
    const sp = $(`[data-spark="${k.code}"]`);
    if (sp) sparkline(sp, k.site.slice(-12), `var(${kpiColor(k)})`);
  });
  const primary = cssVar("--primary");
  s.kpis.forEach((k) => {
    const el = $(`[data-chart="${k.code}"]`);
    const t = k.thresholds && k.thresholds[s.revenue_group];
    lineChart(el, {
      labels: k.months.map(monthLabel), height: 210, ariaLabel: `${k.name} history for site ${s.site_id}`,
      series: [
        { name: `Site ${s.site_id}`, color: primary, values: k.site, area: false, width: 2.4 },
        { name: `${s.revenue_group || "Group"} avg`, color: groupColor(s.revenue_group) || "#888", values: k.group, dash: "5 4", width: 1.6 },
      ],
      format: (v) => fmtKpi(v, k), yFormat: (v) => fmtKpi(v, k, { short: true }),
      threshold: t && t.base != null ? { value: t.base, label: `Base ${t.base}` } : null,
    });
  });
}

init();
