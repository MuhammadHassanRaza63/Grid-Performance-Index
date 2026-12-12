// Dependency-free SVG charts: responsive line chart with tooltip + sparkline.
import { esc } from "./core.js";

const NS = "http://www.w3.org/2000/svg";

function niceTicks(min, max, count = 5) {
  if (min === max) { min -= 1; max += 1; }
  const span = max - min;
  const step0 = span / count;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= count) || 10 * mag;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(+v.toFixed(10));
  return ticks;
}

let chartSeq = 0;

/** Monotone cubic path through points (no overshoot, so values never look higher/lower than real). */
function smoothPath(pts) {
  if (pts.length < 3) return pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("");
  const n = pts.length, dx = [], m = [], t = [];
  for (let i = 0; i < n - 1; i++) { dx[i] = pts[i + 1][0] - pts[i][0]; m[i] = (pts[i + 1][1] - pts[i][1]) / (dx[i] || 1); }
  t[0] = m[0]; t[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (3 * (dx[i - 1] + dx[i])) / ((2 * dx[i] + dx[i - 1]) / m[i - 1] + (dx[i] + 2 * dx[i - 1]) / m[i]);
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += `C${(pts[i][0] + h).toFixed(1)},${(pts[i][1] + h * t[i]).toFixed(1)} ${(pts[i + 1][0] - h).toFixed(1)},${(pts[i + 1][1] - h * t[i + 1]).toFixed(1)} ${pts[i + 1][0].toFixed(1)},${pts[i + 1][1].toFixed(1)}`;
  }
  return d;
}

const ok = (v) => v !== null && v !== undefined && Number.isFinite(v);

/** Band that contains v: min inclusive, max exclusive, null = open-ended. */
export function bandOf(bands, v) {
  if (!bands || !ok(v)) return null;
  return bands.find((b) => (b.min == null || v >= b.min) && (b.max == null || v < b.max)) || null;
}

/**
 * lineChart(el, { labels, series:[{name,color,values,dash?,width?,area?}], format, yFormat, deltaFormat,
 *                 higherIsBetter, threshold:{value,label}, bands:[{label,min,max,color}], height })
 * Hover shows a frosted-glass summary; click pins it (click again / Esc to release).
 * Re-draws on resize and theme change. Returns { update(opts), toggle(name) }.
 */
export function lineChart(el, opts) {
  let o = opts;
  const uid = `c${++chartSeq}`;
  el.classList.add("chart");
  el.style.height = (o.height || 280) + "px";
  const tip = document.createElement("div");
  tip.className = "tip";
  tip.hidden = true;
  let hidden = new Set();
  let animate = true;
  let pinned = null; // index of pinned month

  function draw() {
    const W = el.clientWidth || 600;
    const H = o.height || 280;
    const hasBands = !!(o.bands && o.bands.length);
    const pad = { t: 18, r: hasBands ? 92 : 18, b: 30, l: o.yWidth || 56 };
    const iw = Math.max(10, W - pad.l - pad.r);
    const ih = H - pad.t - pad.b;
    const series = o.series.filter((s) => !hidden.has(s.name));
    const vals = series.flatMap((s) => s.values).filter(ok);
    if (o.threshold && Number.isFinite(o.threshold.value)) vals.push(o.threshold.value);
    el.innerHTML = "";
    el.append(tip);
    tip.hidden = true;
    if (!vals.length) {
      el.insertAdjacentHTML("afterbegin", `<div class="empty">No values</div>`);
      return;
    }
    let min = Math.min(...vals), max = Math.max(...vals);
    const padV = (max - min) * 0.1 || Math.abs(max) * 0.05 || 1;
    min -= padV; max += padV;
    if (o.zeroBased && min > 0) min = 0;
    const ticks = niceTicks(min, max, H < 200 ? 3 : 5);
    const y0 = ticks[0], y1 = ticks[ticks.length - 1];
    const n = o.labels.length;
    const x = (i) => pad.l + (n <= 1 ? iw / 2 : (i * iw) / (n - 1));
    const y = (v) => pad.t + ih - ((v - y0) / (y1 - y0)) * ih;
    const fmtY = o.yFormat || o.format || ((v) => v);
    const base = pad.t + ih;

    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", o.ariaLabel || "Trend chart");
    if (animate) svg.classList.add("animate");
    let defs = `<filter id="${uid}glow" x="-10%" y="-30%" width="120%" height="160%"><feGaussianBlur stdDeviation="3.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;
    let html = "";
    ticks.forEach((t, ti) => {
      html += `<line class="grid-line${ti === 0 ? " base" : ""}" x1="${pad.l}" x2="${W - pad.r}" y1="${y(t)}" y2="${y(t)}"/>`;
      html += `<text class="axis-text" x="${pad.l - 10}" y="${y(t) + 4}" text-anchor="end">${esc(fmtY(t))}</text>`;
    });
    const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / 58))));
    o.labels.forEach((l, i) => {
      if (i % every === 0 || i === n - 1) {
        html += `<text class="axis-text x-lbl" data-i="${i}" x="${x(i)}" y="${H - 8}" text-anchor="middle">${esc(l)}</text>`;
      }
    });
    for (const b of o.bands || []) {
      const lo = Math.max(b.min == null ? y0 : b.min, y0), hi = Math.min(b.max == null ? y1 : b.max, y1);
      if (hi <= lo) continue;
      const top = y(hi), h = y(lo) - top;
      html += `<rect class="band" x="${pad.l}" y="${top}" width="${iw}" height="${h}" style="fill:${b.color}"/>`;
      if (b.min != null && b.min > y0 && b.min < y1) html += `<line class="band-edge" x1="${pad.l}" x2="${W - pad.r}" y1="${y(b.min)}" y2="${y(b.min)}" style="stroke:${b.color}"/>`;
      // label in the right-hand gutter, centred on the visible part of the zone
      html += `<rect class="band-rail" x="${W - pad.r + 8}" y="${top + 1}" width="3" height="${Math.max(0, h - 2)}" rx="1.5" style="fill:${b.color}"/>`;
      if (h >= 14) {
        const t = esc(b.label);
        const tw = t.length * 6.6 + 14;
        html += `<g class="band-tag" transform="translate(${W - pad.r + 16},${top + h / 2 - 9})"><rect width="${tw}" height="18" rx="9" style="fill:${b.color}"/><text x="${tw / 2}" y="12.5" text-anchor="middle">${t}</text></g>`;
      }
    }
    if (o.threshold && Number.isFinite(o.threshold.value) && o.threshold.value >= y0 && o.threshold.value <= y1) {
      const ty = y(o.threshold.value);
      html += `<rect class="thr-zone" x="${pad.l}" y="${ty}" width="${iw}" height="${Math.max(0, base - ty)}"/>`;
      html += `<line class="thr" x1="${pad.l}" x2="${W - pad.r}" y1="${ty}" y2="${ty}"/>`;
      const lbl = esc(o.threshold.label || "");
      const lw = lbl.length * 6.2 + 16;
      html += `<g class="thr-pill" transform="translate(${W - pad.r - lw},${ty - 10})"><rect width="${lw}" height="20" rx="10"/><text x="${lw / 2}" y="14" text-anchor="middle">${lbl}</text></g>`;
    }
    html += `<line class="cross" id="${uid}cross" x1="0" x2="0" y1="${pad.t}" y2="${base}" visibility="hidden"/>`;

    const areaOpacity = series.length > 2 ? 0.1 : series.length > 1 ? 0.14 : 0.24;
    series.forEach((s, si) => {
      // split into continuous segments so gaps stay gaps
      const segs = [];
      let cur = [];
      s.values.forEach((v, i) => { if (ok(v)) cur.push([x(i), y(v), i]); else if (cur.length) { segs.push(cur); cur = []; } });
      if (cur.length) segs.push(cur);
      const gid = `${uid}a${si}`;
      const drawArea = s.area !== false && !s.dash;
      if (drawArea) defs += `<linearGradient id="${gid}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${s.color}" stop-opacity="${areaOpacity}"/><stop offset="1" stop-color="${s.color}" stop-opacity="0"/></linearGradient>`;
      const delay = `style="animation-delay:${si * 90}ms"`;
      for (const seg of segs) {
        const d = smoothPath(seg);
        if (drawArea && seg.length > 1) html += `<path class="area" ${delay} d="${d}L${seg[seg.length - 1][0].toFixed(1)},${base}L${seg[0][0].toFixed(1)},${base}Z" fill="url(#${gid})"/>`;
        if (!s.dash) html += `<path class="line-glow" ${delay} d="${d}" stroke="${s.color}" stroke-width="${(s.width || 2.4) + 4}" pathLength="1"/>`;
        html += `<path class="line${s.dash ? " dashed" : ""}" ${delay} d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.width || 2.4}"${s.dash ? ` stroke-dasharray="${s.dash}"` : ` pathLength="1"`}/>`;
      }
      if (n <= 36) {
        s.values.forEach((v, i) => {
          if (!ok(v)) return;
          const last = i === n - 1 || !s.values.slice(i + 1).some(ok);
          html += `<circle class="pt${last ? " last" : ""}" cx="${x(i)}" cy="${y(v)}" r="${last ? 4 : 2.6}" fill="var(--surface)" stroke="${s.color}" stroke-width="${last ? 2.4 : 1.8}"/>`;
          if (last && !s.dash) html += `<circle class="pulse" cx="${x(i)}" cy="${y(v)}" r="4" fill="${s.color}"/>`;
        });
      }
    });
    html += `<g id="${uid}hl" class="hl"></g>`;
    html += `<rect x="${pad.l - 10}" y="0" width="${iw + 20}" height="${H}" fill="transparent" id="${uid}hit" style="cursor:crosshair"/>`;
    svg.innerHTML = `<defs>${defs}</defs>${html}`;
    el.prepend(svg);
    animate = false;

    const hit = svg.querySelector(`#${uid}hit`);
    const cross = svg.querySelector(`#${uid}cross`);
    const hl = svg.querySelector(`#${uid}hl`);
    const fmt = o.format || ((v) => v);
    const fmtD = o.deltaFormat || ((d) => fmt(Math.abs(d)));

    const show = (i) => {
      // layout size in CSS px (unaffected by CSS zoom), so the tip lands next to the point
      const r = { width: el.clientWidth || W, height: el.clientHeight || H };
      const sx = r.width / W, sy = r.height / H;
      cross.setAttribute("x1", x(i)); cross.setAttribute("x2", x(i)); cross.setAttribute("visibility", "visible");
      svg.querySelectorAll(".x-lbl").forEach((t) => t.classList.toggle("on", +t.dataset.i === i));
      hl.innerHTML = series.map((s) => ok(s.values[i])
        ? `<circle cx="${x(i)}" cy="${y(s.values[i])}" r="11" fill="${s.color}" opacity=".18"/><circle cx="${x(i)}" cy="${y(s.values[i])}" r="5.2" fill="${s.color}" stroke="var(--surface)" stroke-width="2.4" filter="url(#${uid}glow)"/>`
        : "").join("");
      const prevI = i - 1;
      const rows = series
        .map((s) => ({ s, v: s.values[i], p: prevI >= 0 ? s.values[prevI] : null }))
        .sort((a, b) => (ok(b.v) ? b.v : -Infinity) - (ok(a.v) ? a.v : -Infinity))
        .map(({ s, v, p }) => {
          let chip = "";
          if (ok(v) && ok(p) && Math.abs(v - p) > 1e-9) {
            const up = v > p;
            const good = o.higherIsBetter === undefined ? null : up === !!o.higherIsBetter;
            chip = `<i class="chg ${good === null ? "" : good ? "good" : "bad"}">${up ? "▲" : "▼"} ${esc(fmtD(v - p))}</i>`;
          } else if (ok(v) && ok(p)) chip = `<i class="chg">● 0</i>`;
          const band = bandOf(o.bands, v);
          const tag = band ? `<i class="band-chip" style="--bc:${band.color}">${esc(band.label)}</i>` : "";
          return `<div class="row"><span class="dot" style="background:${s.color};box-shadow:0 0 0 3px color-mix(in srgb, ${s.color} 25%, transparent)"></span><span class="nm">${esc(s.name)}</span>${tag}<b>${esc(fmt(v))}</b>${chip}</div>`;
        }).join("");
      const isPinned = pinned === i;
      tip.innerHTML = `<div class="tip-h"><span>${esc(o.labels[i])}</span>${isPinned ? `<em>Pinned · click to close</em>` : prevI >= 0 ? `<em>vs ${esc(o.labels[prevI])}</em>` : ""}</div>${rows}`;
      tip.classList.toggle("pinned", isPinned);
      tip.hidden = false;
      // place beside the crosshair, flipping side near the right edge
      const px = x(i) * sx;
      const top = Math.min(...series.map((s) => (ok(s.values[i]) ? y(s.values[i]) : base))) * sy;
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      const right = px + 18 + tw <= r.width;
      tip.style.left = (right ? px + 18 : Math.max(0, px - 18 - tw)) + "px";
      tip.style.top = Math.max(0, Math.min(r.height - th, top - th / 2)) + "px";
    };
    const idx = (ev) => {
      const r = svg.getBoundingClientRect();
      const px = ((ev.clientX - r.left) / r.width) * W;
      return Math.max(0, Math.min(n - 1, Math.round(((px - pad.l) / iw) * (n - 1))));
    };
    const hide = () => {
      tip.hidden = true; hl.innerHTML = ""; cross.setAttribute("visibility", "hidden");
      svg.querySelectorAll(".x-lbl.on").forEach((t) => t.classList.remove("on"));
    };
    hit.addEventListener("mousemove", (ev) => { if (pinned === null) show(idx(ev)); });
    hit.addEventListener("mouseleave", () => { if (pinned === null) hide(); });
    hit.addEventListener("click", (ev) => {
      const i = idx(ev);
      pinned = pinned === i ? null : i;
      show(i);
    });
    hit.addEventListener("touchstart", (e) => { pinned = idx(e.touches[0]); show(pinned); }, { passive: true });
    if (pinned !== null && pinned < n) show(pinned); else pinned = null;
  }

  const release = () => { if (pinned !== null) { pinned = null; draw(); } };
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") release(); });
  document.addEventListener("click", (e) => { if (!el.contains(e.target)) release(); });
  let lastW = 0;
  const ro = new ResizeObserver(() => { if (el.clientWidth !== lastW) { lastW = el.clientWidth; draw(); } });
  ro.observe(el);
  window.addEventListener("themechange", () => draw());
  lastW = el.clientWidth;
  draw();
  return {
    update(next) { o = { ...o, ...next }; el.style.height = (o.height || 280) + "px"; animate = true; pinned = null; draw(); },
    toggle(name) { hidden.has(name) ? hidden.delete(name) : hidden.add(name); animate = true; draw(); return !hidden.has(name); },
  };
}

/** Small inline trend line with soft area. `color` may be a CSS colour or var(--token). */
export function sparkline(el, values, color) {
  const gid = `sp${++chartSeq}`;
  const draw = () => {
    const W = el.clientWidth || 140, H = el.clientHeight || 46;
    const v = values.map((x) => (ok(x) ? x : null));
    const nums = v.filter((x) => x !== null);
    if (nums.length < 2) { el.innerHTML = ""; return; }
    const min = Math.min(...nums), max = Math.max(...nums);
    const x = (i) => 3 + (i * (W - 8)) / (v.length - 1);
    const y = (val) => (max === min ? H / 2 : 4 + (H - 10) * (1 - (val - min) / (max - min)));
    const pts = [];
    v.forEach((val, i) => { if (val !== null) pts.push([x(i), y(val)]); });
    const d = smoothPath(pts);
    const [lx, ly] = pts[pts.length - 1];
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" height="100%" aria-hidden="true" style="overflow:visible">
      <defs><linearGradient id="${gid}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" style="stop-color:${color};stop-opacity:.28"/><stop offset="1" style="stop-color:${color};stop-opacity:0"/></linearGradient></defs>
      <path class="spark-area" d="${d}L${lx.toFixed(1)},${H}L${pts[0][0].toFixed(1)},${H}Z" fill="url(#${gid})"/>
      <path class="spark-line" d="${d}" pathLength="1" style="fill:none;stroke:${color};stroke-width:2.2;stroke-linejoin:round;stroke-linecap:round"/>
      <circle cx="${lx}" cy="${ly}" r="6" style="fill:${color};opacity:.18"/><circle cx="${lx}" cy="${ly}" r="3.2" style="fill:var(--surface);stroke:${color};stroke-width:2"/></svg>`;
  };
  let lastW = el.clientWidth;
  const ro = new ResizeObserver(() => { if (el.clientWidth !== lastW) { lastW = el.clientWidth; draw(); } });
  ro.observe(el);
  draw();
}
