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
  /* Top-right badge like the Grid KPI cards: MoM = latest month vs the month before, YoY = latest month vs the same month of 2025.
     good 'down' (complaints, cuts, outage, load shedding) or 'up' (availability): the good direction is green, the other red. */
  const MALL = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const okv = x => x != null && isFinite(x);
  const lastIx = a => { a = a || []; for (let i = a.length - 1; i >= 0; i--) if (okv(a[i])) return i; return -1; };
  function momYoy(ser, py, good, dp) {
    const li = lastIx(ser); if (li < 0) return null;
    dp = dp == null ? 1 : dp;
    const pc = (a, b) => (!okv(a) || !okv(b) || !a ? null : 100 * (b - a) / Math.abs(a));
    const chip = (lab, p) => {
      if (p == null) return '';
      const flat = Math.abs(p) < Math.pow(10, -dp) / 2, up = p > 0;
      const col = flat ? 'inherit' : (up ? 'up' : 'down') === good ? '#12A15F' : '#E0245E';
      return `<i class="trq">${lab}</i> <span style="color:${col}">${flat ? '' : up ? '▲' : '▼'}</span> ${Math.abs(p).toFixed(dp)}%`;
    };
    const a = li > 0 ? chip('MoM', pc(ser[li - 1], ser[li])) : '', b = py ? chip('YoY', pc((py || [])[li], ser[li])) : '';
    if (!a && !b) return null;
    const m = MALL[li], pm = MALL[li - 1] || '';
    return { t: [a, b].filter(Boolean).join('<br>'), tone: 'ink', title: (a ? `MoM: ${pm}-26 vs ${m}-26` : '') + (a && b ? ' · ' : '') + (b ? `YoY: ${m}-25 vs ${m}-26` : '') };
  }

  /* The Scorecard cards, shown on every Complaints & Fiber page: Cell availability, Load shedding, OFC cuts, Complaints, Outage.
     big number = latest month with data, line under it = YTD (Jan–latest average),
     top-right badge = MoM and YoY (no YoY for complaints: no 2025 complaints file is loaded). */
  function octCards(DATA) {
    const C = (DATA && DATA.complaints) || {}, M = C.monthly || {}, L = C.labels || [], N = (DATA.drivers || {}).net || {};
    const q3i = ['Jul', 'Aug', 'Sep'].map(m => MALL.indexOf(m));
    const q3 = a => { const v = q3i.map(i => (a || [])[i]).filter(okv); return v.length ? v.reduce((t, x) => t + x, 0) / v.length : null; };
    const avg = a => { const v = (a || []).slice(0, lastIx(a) + 1).filter(okv); return v.length ? v.reduce((t, x) => t + x, 0) / v.length : null; };
    const fmt = v => (v == null ? '–' : Math.round(v).toLocaleString('en-US'));
    const f2 = v => (v == null ? '–' : (+v).toFixed(2));
    const O = C.ofc || null, X = C.cx || null;
    /* the longest series of each KPI (complaints and OFC run to Nov when the build has it) */
    const cp = (X && X.complaints && X.complaints.length > (M.complaints || []).length) ? X.complaints : (M.complaints || []);
    const cu = (O && O.cuts && O.cuts.length > (M.cuts || []).length) ? O.cuts : (M.cuts || []);
    const cu25 = (O && O.cuts25 && cu === O.cuts) ? O.cuts25 : (M.cuts25 || null);
    const out0 = N.outage26 || ((C.scatter && C.scatter.points) || []).map(p => p.minutes);
    const out = (O && O.outage && O.outage.length > out0.length) ? O.outage : out0;
    const out25 = (O && O.outage25) || N.outage25 || null;
    const av = N.avail26 || [], av25 = N.avail25 || null;
    const mon = a => MALL[Math.max(0, lastIx(a))];
    const lab = a => MALL.slice(0, a.length);
    /* line under the number: YTD (Jan to the latest month) */
    const sub = (a, f, u) => `YTD ${f(avg(a))}${u || ''}`;   /* YTD = Jan to the latest month, monthly average */
    const last = a => (lastIx(a) >= 0 ? a[lastIx(a)] : null);
    const ls = N.ls26 || [], ls25 = N.ls25 || null;
    /* order: 01 availability · 02 load shedding · 03 fiber (OFC) cuts · 04 complaints · then outage minutes */
    return [
      ...(av.length ? [{ l: `Cell availability / ${mon(av)}-26`, v: f2(last(av)), unit: '%', s: sub(av, f2, '%'), tr: momYoy(av, av25, 'up', 2), spark: av, lab: lab(av), u: '%', c: 'var(--m-avail)' }] : []),
      ...(ls.length ? [{ l: `Load shedding / ${mon(ls)}-26`, v: f2(last(ls)), unit: ' hrs/day', s: sub(ls, f2), tr: momYoy(ls, ls25, 'down', 1), spark: ls, lab: lab(ls), u: ' h', c: 'var(--m-ls)', good: 'down' }] : []),
      { l: `Fiber cuts / ${mon(cu)}-26`, v: fmt(last(cu)), s: sub(cu, fmt), tr: momYoy(cu, cu25, 'down'), spark: cu, lab: lab(cu), c: 'var(--m-cuts)' },
      { l: `Complaints / ${mon(cp)}-26`, v: fmt(last(cp)), s: sub(cp, fmt), tr: momYoy(cp, null, 'down'), spark: cp, lab: lab(cp), c: 'var(--m-complaints)' },
      { l: `Outage / ${mon(out)}-26`, v: fmt(last(out)), unit: ' min', s: sub(out, fmt), tr: momYoy(out, out25, 'down'), spark: out.slice(0, 12), lab: lab(out.slice(0, 12)), u: ' min', c: '#7B61FF' },
    ];
  }

  /* Customer Experience page: CPM, CRR, CRS and L-3 TAT tickets. Big number = latest month, line under it = YTD (the monthly
     average, Jan to the latest month), top-right = MoM. A month with no ticket at all in a sheet (L-3 TAT: Feb–Apr, Oct) is "no data",
     not zero: it is left out of the average and gives no MoM. No YoY: no 2025 ticket file is loaded. */
  function setCards(DATA, SETS) {
    const fmt = v => (v == null ? '–' : Math.round(v).toLocaleString('en-US'));
    const SETS_ = [['cpm', 'CPM', DATA, 'var(--m-complaints)'], ['crr', 'CRR', SETS && SETS.crr, '#2563EB'],
      ['crs', 'CRS', SETS && SETS.crs, '#7B61FF'], ['tat', 'L-3 TAT', SETS && SETS.tat, '#0D9488']];
    return SETS_.filter(s => s[2] && s[2].complaints).map(([k, name, P, c]) => {
      const C = P.complaints, cx = C.cx && C.cx.complaints ? C.cx : null;
      const raw = (cx ? cx.complaints : (C.monthly || {}).complaints) || [], lab = (cx ? cx.labels : C.labels) || [];
      const gap = new Set(C.gap || []);
      const ser = raw.map((v, i) => (gap.has(lab[i]) || !(v > 0) ? null : v));
      const li = lastIx(ser), got = ser.filter(okv);
      const tr = momYoy(ser, null, 'down', 1);
      const noPrev = li > 0 && !okv(ser[li - 1]);
      /* the month before has no tickets in this sheet (L-3 TAT: Oct): MoM against the last month that has tickets (Sep) */
      let pi = li - 1; while (pi >= 0 && !okv(ser[pi])) pi--;
      const alt = !tr && noPrev && pi >= 0 ? momYoy([ser[pi], ser[li]], null, 'down', 1) : null;
      let t = tr ? tr.t : alt ? alt.t : (noPrev ? `<i class="trq">MoM</i> –` : '');   /* no YoY: no 2025 ticket file is loaded */
      let title = tr ? tr.title : alt ? `MoM: ${MALL[li - 1]}-26 has no tickets in this sheet, so ${MALL[li]}-26 vs ${MALL[pi]}-26 (${fmt(ser[pi])} → ${fmt(ser[li])})`
        : noPrev ? `MoM: ${MALL[li - 1]}-26 has no tickets in this sheet` : '';
      /* under MoM: CRR closed ratio, CRS satisfaction, L-3 TAT within / over TAT, for the card's month */
      const ex = setRatios(DATA, k, MALL[li]);
      if (ex) { t += (t ? '<br>' : '') + ex.lines.join('<br>'); title += (title ? ' · ' : '') + ex.title; }
      return { l: `${name} / ${MALL[li]}-26`, v: fmt(ser[li]), s: `YTD ${fmt(got.length ? got.reduce((a, b) => a + b, 0) / got.length : null)}`,
        tr: t ? { t, tone: 'ink', title } : null, spark: ser, lab: MALL.slice(0, ser.length), c };
    });
  }

  /* month totals of a status block (DATA.closure / DATA.resolution: sets -> n[sub-region][status][month]) */
  function statusTotals(B, ds, mon) {
    const S = B && B.sets && B.sets[ds], i = B && (B.labels || []).indexOf(mon);
    if (!S || !S.n || i == null || i < 0) return null;
    const out = {};
    Object.values(S.n).forEach(st => Object.keys(st).forEach(k => { out[k] = (out[k] || 0) + ((st[k] || [])[i] || 0); }));
    return out;
  }
  const pct1 = (a, b) => (b ? (100 * a / b).toFixed(1) + '%' : '–');
  function setRatios(DATA, k, mon) {
    if (k === 'crr') {   /* CPM complaints opened in the month that are closed in CRR (same ticket SN): the closure set 'CPM' takes the CRR
                            closure state of each CPM ticket. Closed = Closed by System + Closed with Timeline + Closed by Customer */
      const T = statusTotals(DATA.closure, 'CPM', mon); if (!T) return null;
      const all = Object.values(T).reduce((a, b) => a + b, 0);
      const cl = (T['Closed by System'] || 0) + (T['Complaint Closed with Timeline'] || 0) + (T['Closed by Customer'] || 0);
      return { lines: [`<i class="trq">Closed</i> ${pct1(cl, all)}`],
        title: `Closed ratio ${mon}-26: ${cl} of ${all} CPM complaints opened in ${mon}-26 are closed in CRR (by system, with timeline or by customer); ${all - cl} still open` };
    }
    if (k === 'crs') {   /* closed CRS tickets of the month: closed with satisfaction ('Satisfied') vs closed without it, share of the closed ones */
      const S = DATA.satisfaction, i = S && (S.labels || []).indexOf(mon);
      if (!S || !S.closed || i == null || i < 0) return null;
      const w = (S.closed.with || [])[i] || 0, wo = (S.closed.without || [])[i] || 0, cl = w + wo;
      const c = S.counts || {}, all = ['Satisfied', 'Not Satisfied', 'No Response', 'Other'].reduce((t, x) => t + ((c[x] || [])[i] || 0), 0);
      return { lines: [`<i class="trq">Closed with satisfaction</i> ${pct1(w, cl)}`, `<i class="trq">Closed without satisfaction</i> ${pct1(wo, cl)}`],
        title: `CRS ${mon}-26: ${cl} of ${all} tickets closed — ${w} with satisfaction, ${wo} without; ${all - cl} not closed yet` };
    }
    if (k === 'tat') {   /* closed L-3 TAT tickets of the month: closed within TAT vs closed after TAT (TAT Over), share of the closed ones */
      const S = DATA.tat_closed, i = S && (S.labels || []).indexOf(mon);
      if (!S || i == null || i < 0) return null;
      const c = S.counts || {}, w = (c.with || [])[i] || 0, o = (c.without || [])[i] || 0, op = (c.open || [])[i] || 0, cl = w + o;
      return { lines: [`<i class="trq">Closed with TAT</i> ${pct1(w, cl)}`, `<i class="trq">Closed without TAT</i> ${pct1(o, cl)}`],
        title: `L-3 TAT ${mon}-26: ${cl} of ${cl + op} tickets closed — ${w} within TAT, ${o} after TAT; ${op} not closed yet` };
    }
    return null;
  }

  window.KPI = { render, html, delta, PALETTE, octCards, momYoy, setCards };
})();