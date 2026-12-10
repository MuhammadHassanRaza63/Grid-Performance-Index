/* Shared KPI cards for every RCTO Central dashboard (same look as the Grid Excellence cards).
   Card = small label, big number (+ unit), delta / context line, then a sparkline or a progress bar.

   KPI.render(list)  ->  fills #hero-kpis
   KPI.html(list)    ->  returns the markup

   Each item of `list`:
     l      label (shown in small caps on top)
     v      the big number (already formatted)        unit  small unit after the number ("%", "h", "×")
     c      accent colour (any CSS colour)
     s      context line, HTML allowed (e.g. "Jan–Oct 2026")
     d      delta from KPI.delta(...)  -> coloured "▲ 4.2% vs Sep" in front of the context line
     spark  array of numbers, drawn as a smooth area sparkline (nulls are skipped, long series are averaged down)
     lab    labels for the spark points (e.g. month names); hovering the card's line then shows the exact value of that month      u  unit for those values ("%")      bu  suffix when a long series is averaged (" / day")
     spark25 same months of 2025 (optional): adds the YoY line to the top-right corner (every card with a spark shows its MoM there)
     good   'up' | 'down': which direction is good, colours the MoM green / red        mom: false  hides the corner MoM
     tr     {t, tone, title} explicit top-right pill (overrides the automatic MoM)
     bar    0-100, draws a progress bar instead (optional tick: target position, 0-100)
     meter  -1..1, correlation meter (the old r-scale)                                                       */
(function () {
  'use strict';
  const PALETTE = ['#B4F03C', '#14B870', '#2F6BFF', '#FF9A1F', '#F0147F', '#7B61FF'];
  let uid = 0;

  /* keep real points only; a long series (daily) is averaged into `max` buckets, each bucket keeps its first-last label */
  function clean(pairs, max) {
    if (pairs.length <= max) return { v: pairs.map(p => p[0]), l: pairs.map(p => p[1]), bucket: false };
    const v = [], l = [], step = pairs.length / max;
    for (let i = 0; i < max; i++) {
      const part = pairs.slice(Math.round(i * step), Math.max(Math.round((i + 1) * step), Math.round(i * step) + 1));
      v.push(part.reduce((x, y) => x + y[0], 0) / part.length);
      const f = part[0][1], t = part[part.length - 1][1];
      l.push(f == null ? null : f === t ? f : `${f} – ${t}`);
    }
    return { v, l, bucket: true };
  }

  /* smooth line through the points (Catmull-Rom -> cubic bezier), control points kept inside the chart box */
  function smooth(p, top, bot) {
    const clamp = y => Math.min(bot, Math.max(top, y));
    let d = `M${p[0][0].toFixed(1)},${p[0][1].toFixed(1)}`;
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c;
      d += ` C${(b[0] + (c[0] - a[0]) / 6).toFixed(1)},${clamp(b[1] + (c[1] - a[1]) / 6).toFixed(1)} ${(c[0] - (e[0] - b[0]) / 6).toFixed(1)},${clamp(c[1] - (e[1] - b[1]) / 6).toFixed(1)} ${c[0].toFixed(1)},${c[1].toFixed(1)}`;
    }
    return d;
  }

  const num = (v, u) => (Number.isInteger(v) ? v.toLocaleString('en-US') : (+v).toFixed(2).replace(/0$/, '')) + (u || '');
  const esc = t => String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

  /* sparkline + hover data: every point carries its x/y (chart box %), label and exact value text, read by the hover handler below */
  function spark(raw, lab, unit, bu, name) {
    const pairs = (raw || []).map((v, i) => [v, lab ? lab[i] : null]).filter(p => p[0] != null && isFinite(p[0]));
    const c = clean(pairs, 36), a = c.v;
    if (a.length < 2) return '';
    const W = 200, H = 56, X0 = 6, X1 = 192, top = 8, bot = 46;
    const mn = Math.min(...a), mx = Math.max(...a), span = mx - mn;
    const p = a.map((v, i) => [X0 + i * (X1 - X0) / (a.length - 1), span ? bot - (v - mn) / span * (bot - top) : (top + bot) / 2]);
    const line = smooth(p, top, bot), id = 'kg' + (++uid), last = p[p.length - 1];
    const pts = p.map((q, i) => [+(q[0] / W * 100).toFixed(2), +(q[1] / H * 100).toFixed(2), c.l[i] || '', num(a[i], c.bucket ? (bu || ' avg') : unit)]);
    return `<div class="spk" data-n="${esc(name || '')}" data-p="${esc(JSON.stringify(pts))}"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".34"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
      <path class="ar" d="${line} L${last[0].toFixed(1)},${H} L${p[0][0].toFixed(1)},${H} Z" fill="url(#${id})"/>
      <path class="ln" d="${line}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>
      <i class="dot" style="left:${pts[pts.length - 1][0]}%;top:${pts[pts.length - 1][1]}%"></i>
      <i class="hl"></i><i class="hd"></i></div>`;
  }

  /* hover / touch: guide line + ring on the nearest point, floating tooltip with the exact number (one handler for every card) */
  let tip = null, cur = null;
  const tipEl = () => tip || (tip = Object.assign(document.body.appendChild(document.createElement('div')), { className: 'ktip' }));
  function hoverOff() { if (cur) { cur.classList.remove('hv'); cur = null; } if (tip) tip.classList.remove('on'); }
  function hover(e) {
    const sp = e.target.closest && e.target.closest('.kpi .spk');
    if (!sp) { hoverOff(); return; }
    let pts; try { pts = sp._pts || (sp._pts = JSON.parse(sp.dataset.p)); } catch (x) { return; }
    const r = sp.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width * 100;
    let k = 0; pts.forEach((q, i) => { if (Math.abs(q[0] - fx) < Math.abs(pts[k][0] - fx)) k = i; });
    const q = pts[k];
    if (cur && cur !== sp) cur.classList.remove('hv');
    cur = sp; sp.classList.add('hv');
    sp.style.setProperty('--hx', q[0] + '%'); sp.style.setProperty('--hy', q[1] + '%');
    const t = tipEl(), c = getComputedStyle(sp).color;
    t.innerHTML = `<span class="kn">${esc(sp.dataset.n)}</span><span class="kv"><i style="background:${c}"></i><b>${esc(q[3])}</b>${q[2] ? `<em>${esc(q[2])}</em>` : ''}</span>`;
    t.classList.add('on');
    const px = r.left + r.width * q[0] / 100, py = r.top + r.height * q[1] / 100, tw = t.offsetWidth, th = t.offsetHeight;
    t.style.left = Math.max(8, Math.min(innerWidth - tw - 8, px - tw / 2)) + 'px';
    t.style.top = Math.max(8, py - th - 14) + 'px';
  }
  document.addEventListener('pointermove', hover, { passive: true });
  document.addEventListener('pointerdown', hover, { passive: true });
  document.addEventListener('pointerleave', hoverOff);
  window.addEventListener('scroll', hoverOff, { passive: true });

  const clampPct = v => Math.max(0, Math.min(100, v));
  const prog = (v, tick) => `<div class="prog"><i style="width:${clampPct(v).toFixed(1)}%"></i>${tick != null ? `<b style="left:${clampPct(tick).toFixed(1)}%"></b>` : ''}</div>`;
  const meter = r => `<div class="prog meter"><b style="left:50%"></b><i class="mk" style="left:${((r + 1) / 2 * 100).toFixed(1)}%"></i></div>`;

  /* delta between two numbers -> { t, dir, tone }.  opts: good 'up' (default) | 'down' | null, unit '%' | '', pct true = show relative change in %, dp decimals, vs 'Sep' */
  function delta(cur, prev, o) {
    o = o || {};
    if (cur == null || prev == null || !isFinite(cur) || !isFinite(prev)) return null;
    const dp = o.dp != null ? o.dp : 1;
    const diff = o.pct ? (prev ? 100 * (cur - prev) / Math.abs(prev) : null) : cur - prev;
    if (diff == null) return null;
    const flat = Math.abs(diff) < Math.pow(10, -dp) / 2, dir = flat ? '' : diff > 0 ? 'up' : 'down';
    const unit = o.unit != null ? o.unit : (o.pct ? '%' : '');
    const good = o.good === undefined ? 'up' : o.good;
    const tone = flat || good == null ? '' : (dir === good ? 'good' : 'bad');
    return { dir, tone, t: `${flat ? '' : diff > 0 ? '▲' : '▼'} ${diff > 0 ? '+' : diff < 0 ? '−' : ''}${Math.abs(diff).toFixed(dp)}${unit}${o.vs ? ' vs ' + o.vs : ''}`.trim() };
  }

  /* Top-right corner of a card with a monthly series (same look as the Grid Excellence cards):
        MoM ▲ 0.17%     last month shown vs the month before (spark = 2026)
        YoY ▼ 0.58%     last month shown vs the same month of 2025 (spark25 = 2025, optional; no YoY line without it)
     Counts -> relative %, percentages (unit or u = '%') -> percentage points. k.good 'up' | 'down' colours it green / red; k.mom === false hides it. */
  function momHtml(k) {
    /* top-right corner on every card with a monthly series: ONLY the change of Oct vs the Q3 (Jul-Sep) monthly average.
       arrow red = lower, green = higher; number stays black, "-" shown for a fall. Counts -> %, percentages -> % points (shown as %).
       Complaints, fiber cuts, load shedding and outage cards: a fall (negative) is GOOD, so its sign is green (a rise is red). */
    if (!k.spark || k.mom === false || k.bu) return '';
    const v = k.spark, MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const lab = k.lab || (v.length <= 12 ? MON.slice(0, v.length) : null);
    if (!lab || lab.length !== v.length) return '';
    const ok = x => x != null && isFinite(x), at = n => lab.findIndex(l => typeof l === 'string' && l.slice(0, 3) === n);
    const oi = at('Oct'), q = ['Jul', 'Aug', 'Sep'].map(at).filter(i => i >= 0 && ok(v[i]));
    if (oi < 0 || !ok(v[oi]) || !q.length) return '';
    const avg = q.reduce((t, i) => t + v[i], 0) / q.length, pp = k.unit === '%' || k.u === '%';
    const good = k.good || (/complaint|\bcuts?\b|load shedding|outage/i.test(String(k.l)) ? 'down' : 'up');   // which direction is good for this card
    const d = avg ? 100 * (v[oi] - avg) / Math.abs(avg) : null;   /* % change for counts and rates alike */
    if (d == null) return '';
    const dp = pp ? 2 : 1, up = d >= 0, num = Math.abs(d).toFixed(dp), flat = Number(num) === 0;
    const ok2 = flat ? null : (up ? 'up' : 'down') === good, col = flat ? 'inherit' : ok2 ? '#12A15F' : '#E0245E';
    /* visible "Q3" so the badge says what it compares: Oct vs the Jul–Sep average */
    const t = `<i class="trq">Q3</i> <span style="color:${col}">${flat ? '' : up ? '▲' : '▼'}${d < 0 && !flat ? ' -' : ''}</span> ${num}%`;
    return `<span class="tr ink" title="Oct vs Q3 (Jul–Sep) average: ${v[oi].toFixed ? +v[oi].toFixed(2) : v[oi]} vs ${+avg.toFixed(2)}">${t}</span>`;
  }

  function card(k, i) {
    const c = k.c || PALETTE[i % PALETTE.length];
    const viz = k.meter != null ? meter(k.meter) : k.bar != null ? prog(k.bar, k.tick) : k.spark ? spark(k.spark, k.lab, k.u, k.bu, String(k.l).replace(/<br\s*\/?>/g, ' ')) : '';
    /* every card with a monthly series shows its period under the number (e.g. "Jan–Oct") when no context line is given */
    let per = '';
    if (!k.s && k.spark && !k.bu) {
      const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const lab = k.lab || (k.spark.length <= 12 ? MON.slice(0, k.spark.length) : null);
      if (lab && lab.length === k.spark.length) {
        const ix = lab.map((l, j) => j).filter(j => k.spark[j] != null && isFinite(k.spark[j]) && typeof lab[j] === 'string' && /^[A-Z][a-z]{2}/.test(lab[j]));
        if (ix.length > 1) per = `${lab[ix[0]].slice(0, 3)}–${lab[ix[ix.length - 1]].slice(0, 3)}`;
      }
    }
    const sub = (k.s ? `<span class="sx">${k.s}</span>` : per ? `<span class="sx">${per}</span>` : '');
    const tr = k.tr ? `<span class="tr ${k.tr.tone || ''}" title="${esc(k.tr.title || '')}">${k.tr.t}</span>` : momHtml(k);
    return `<div class="kpi${viz ? '' : ' plain'}${tr ? ' has-tr' : ''}" style="--c:${c};--i:${i}">
      ${tr}<div class="l">${k.l}</div>
      <div class="v">${k.v}${k.unit ? `<small>${k.unit}</small>` : ''}</div>
      ${sub ? `<div class="s">${sub}</div>` : ''}${viz}</div>`;
  }

  const html = list => list.map(card).join('');
  function render(list) {
    const host = document.getElementById('hero-kpis');
    if (host) host.innerHTML = html(list);
  }
  /* The three Oct-based cards shown on every Complaints & Fiber page, in the Grid-report style:
     big number = latest month (Oct), line under it = Q3 (Jul–Sep average), top-right badge = Q3 → Oct and YoY (Oct-25 → Oct-26). */
  function octCards(DATA) {
    const C = (DATA && DATA.complaints) || {}, M = C.monthly || {}, L = C.labels || [], N = (DATA.drivers || {}).net || {};
    const io = L.indexOf('Oct') >= 0 ? L.indexOf('Oct') : L.length - 1, now = L[io] || 'Oct';
    const q3i = ['Jul', 'Aug', 'Sep'].map(m => L.indexOf(m)).filter(i => i >= 0);
    const q3 = a => { const v = q3i.map(i => (a || [])[i]).filter(x => x != null && isFinite(x)); return v.length ? v.reduce((t, x) => t + x, 0) / v.length : null; };
    const fmt = v => (v == null ? '–' : Math.round(v).toLocaleString('en-US'));
    /* line under the Oct number: Jan–Oct 2026 monthly average */
    const ytd = a => { const v = (a || []).slice(0, io + 1).filter(x => x != null && isFinite(x)); return v.length ? v.reduce((t, x) => t + x, 0) / v.length : null; };
    const pc = (a, b) => (a == null || b == null || !a ? null : 100 * (b - a) / Math.abs(a));
    /* lower is better for all three: a fall is green */
    const chip = (lab, p) => p == null ? '' : `<i class="trq">${lab}</i> <span style="color:${Math.abs(p) < 0.05 ? 'inherit' : p < 0 ? '#12A15F' : '#E0245E'}">${p < 0 ? '▼' : '▲'}</span> ${Math.abs(p).toFixed(1)}%`;
    const badge = (ser, py) => { const a = chip('Q3', pc(q3(ser), ser[io])), b = py == null ? '' : chip('YoY', pc(py, ser[io]));
      return { t: a + (b ? '<br>' + b : ''), tone: 'ink', title: `Q3: Jul–Sep 2026 average vs ${now}-26` + (b ? ` · YoY: ${now}-25 vs ${now}-26` : '') }; };
    const cp = M.complaints || [], cu = M.cuts || [], out = N.outage26 || ((C.scatter && C.scatter.points) || []).map(p => p.minutes);
    /* fiber cuts and outage run one month past the complaints (OFC log to Nov): latest month big, Oct under it, Q3 -> Oct and Q3 -> Nov */
    const O = C.ofc || null, LO = (O && O.labels) || L, ino = LO.length - 1, nowO = LO[ino];
    const avgO = a => { const v = (a || []).slice(0, ino + 1).filter(x => x != null && isFinite(x)); return v.length ? v.reduce((t, x) => t + x, 0) / v.length : null; };
    /* Q4 = Oct + Nov only: monthly average of the two, against the Q3 average and against Q4-25 */
    const q4 = a => { const v = [(a || [])[io], (a || [])[ino]].filter(x => x != null && isFinite(x)); return v.length === 2 ? (v[0] + v[1]) / 2 : null; };
    const badgeO = (ser, py) => { const a = chip('Q3→Q4', pc(q3(ser), q4(ser))), b = py == null ? '' : chip('YoY', pc(py, q4(ser)));
      return { t: a + (b ? '<br>' + b : ''), tone: 'ink', title: 'Q3: Jul–Sep 2026 average vs Q4: Oct–Nov 2026 average' + (b ? ' · YoY: Q4-25 vs Q4-26 (Oct–Nov)' : '') }; };
    const ext = O && ino > io;
    const cuO = ext ? O.cuts : cu, outO = ext ? (O.outage || out) : out;
    /* complaints can also run to Nov (block cx): then the same Q4 card as the fiber cuts */
    const X = C.cx || null, LX = (X && X.labels) || L, extC = X && LX.length - 1 > io && LX.length - 1 === ino;
    const cpX = extC ? X.complaints : cp, nowX = LX[LX.length - 1];
    return [
      extC ? { l: 'Complaints / Q4-26 avg', v: fmt(q4(cpX)), s: `Q3 ${fmt(q3(cpX))} · Jan–${nowX} ${fmt(avgO(cpX))}`, tr: badgeO(cpX, null), spark: cpX, lab: LX, c: 'var(--m-complaints)' }
        : { l: `Complaints / ${now}-26`, v: fmt(cp[io]), s: `Jan–${now} ${fmt(ytd(cp))}`, tr: badge(cp, null), spark: cp, lab: L, c: 'var(--m-complaints)' },
      ext ? { l: 'OFC cuts / Q4-26 avg', v: fmt(q4(cuO)), s: `Q3 ${fmt(q3(cuO))} · Jan–${nowO} ${fmt(avgO(cuO))}`, tr: badgeO(cuO, q4(O.cuts25)), spark: cuO, lab: LO, c: 'var(--m-cuts)' }
        : { l: `OFC cuts / ${now}-26`, v: fmt(cu[io]), s: `Jan–${now} ${fmt(ytd(cu))}`, tr: badge(cu, (M.cuts25 || [])[io]), spark: cu, lab: L, c: 'var(--m-cuts)' },
      ext ? { l: 'Outage / Q4 avg', v: fmt(q4(outO)), unit: ' min', s: `Q3 ${fmt(q3(outO))} · Jan–${nowO} ${fmt(avgO(outO))}`, tr: badgeO(outO, q4(O.outage25 || N.outage25)), spark: outO.slice(0, LO.length), lab: LO, u: ' min', c: '#7B61FF' }
        : { l: `Outage / ${now}-26`, v: fmt(out[io]), unit: ' min', s: `Jan–${now} ${fmt(ytd(out))} min`, tr: badge(out, (N.outage25 || [])[io]), spark: out.slice(0, L.length), lab: L, u: ' min', c: '#7B61FF' },
    ];
  }

  window.KPI = { render, html, delta, PALETTE, octCards };
})();