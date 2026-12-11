/* Executive scorecard: latest month at a glance, city movers, critical sites and fiber restoration.
   Every figure comes from DATA.scorecard (computed from the raw files, nothing typed in by hand). */
VIEWS.scorecard = {
  h1: 'Executive scorecard',
  sub: 'RCTO Central · latest month, hotspots and fiber restoration · January to November 2026',
  body: `
<section class="grid">
  <article class="card c12">
    <div class="head"><div><h2 id="sc-fop-h">FOPs scorecard</h2><p class="cap" id="sc-fop-cap"></p></div></div>
    <div class="tscroll"><table class="tbl" id="sc-fops"></table></div>
  </article>
</section>
<section class="grid">
  <article class="card c12">
    <div class="head"><div><h2 id="sc-mv-h">Biggest movers</h2><p class="cap">Cities with the largest change in complaints</p></div></div>
    <div class="split2">
      <div><h3 class="sub bad">Rising</h3><div class="tscroll"><table class="tbl compact" id="sc-up"></table></div></div>
      <div><h3 class="sub good">Falling</h3><div class="tscroll"><table class="tbl compact" id="sc-down"></table></div></div>
    </div>
    <p class="note" id="sc-mv-note"></p>
  </article>
  <article class="card c12">
    <div class="head"><div><h2>Fiber restoration time</h2><p class="cap" id="sc-fib-cap"></p></div><span class="badge neutral" id="sc-fib-badge"></span></div>
    <div class="tscroll"><table class="tbl compact" id="sc-vendors"></table></div>
    <h3 class="sub">By link type</h3>
    <div class="tscroll"><table class="tbl compact" id="sc-links"></table></div>
  </article>
</section>
<section class="grid">
  <article class="card c12">
    <div class="head"><div><h2>Sites with the most complaints</h2><p class="cap" id="sc-site-cap"></p></div></div>
    <div class="tscroll"><table class="tbl" id="sc-sites"></table></div>
  </article>
</section>`
};

pages.scorecard = function (C) {
  const { D, T, fmt, f1, f2 } = C;
  const H = D.head, L = H.label, Pv = H.prev_label;
  /* complaints and OFC cuts run one month past availability (Nov): X = that month, per team and Central */
  const X = D.next || null, XN = X ? X.label : null, XR = X ? Object.fromEntries(X.rows.map(r => [r.team, r])) : {};
  const sgn = (v, d = 1) => (v == null ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d));
  const pill = (v, goodWhenUp, unit = '%', d = 1) => {
    if (v == null) return '<span class="dl">–</span>';
    const up = v > 0, flat = v === 0;
    const good = flat ? null : (up === goodWhenUp);
    return `<span class="dl ${flat ? '' : good ? 'good' : 'bad'}">${flat ? '' : up ? '▲' : '▼'} ${sgn(v, d).replace(/^[+−]/, '')}${unit}</span>`;
  };
  const pc = (a, b) => (b ? +(100 * (a - b) / b).toFixed(1) : null);
  const hdr = cols => '<thead><tr>' + cols.map(c => `<th class="${c[1] || ''}">${c[0]}</th>`).join('') + '</tr></thead>';
  const tag = t => `<span class="tm" style="--tc:${T.teams[t - 1]}">C${t}</span>`;

  /* hero + takeaways */
  const MM = DATA.complaints.monthly;
  /* under each Oct number: its Q3 (Jul–Sep) average, the same baseline as the card badge */
  const q3m = a => { const v = [6, 7, 8].map(i => (a || [])[i]).filter(x => x != null && isFinite(x)); return v.length ? v.reduce((t, x) => t + x, 0) / v.length : null; };
  /* line under each Oct number: Jan–Oct 2026 monthly average */
  const q3s = (a, f) => { const v = (a || []).slice(0, 10).filter(x => x != null && isFinite(x)); return v.length ? `Jan–Oct ${f(v.reduce((t, x) => t + x, 0) / v.length)}` : undefined; };
  C.kpis(KPI.octCards(DATA));   /* Complaints, OFC cuts, Outage, Cell availability: the same cards on every Complaints & Fiber page */
  const top = D.rows.slice().sort((a, b) => b.per100 - a.per100)[0];
  const HAS_T = H.cuts_target != null;   // CUTS_TARGET = None in settings.py hides the target
  const gap = HAS_T ? H.cuts_target - H.cuts : 0;
  const XT = X && X.total, gapX = XT && HAS_T ? H.cuts_target - XT.cuts : 0;
  C.story([
    XT ? { c: T.complaints, t: `${XN} complaints are <b>${sgn(XT.vs_h1)}%</b> against the January–June average` }
      : { c: T.complaints, t: `${L} complaints are <b>${sgn(H.complaints_vs_h1)}%</b> against the January–June average` },
    XT ? { c: T.cuts, t: `OFC cuts January–${XN}: <b>${fmt(XT.cuts_ytd)}</b> · <b>${sgn(pc(XT.cuts_ytd, XT.cuts_ytd_py))}%</b> vs the same months of 2025` }
      : { c: T.cuts, t: `OFC cuts January–${L}: <b>${fmt(H.cuts_ytd)}</b> · <b>${sgn(pc(H.cuts_ytd, H.cuts_ytd_py))}%</b> vs the same months of 2025` },
    ...(HAS_T ? [XT ? { c: T.cuts, t: `${XN} OFC cuts: ${gapX >= 0 ? `<b>${fmt(gapX)}</b> under` : `<b>${fmt(-gapX)}</b> over`} the ${fmt(H.cuts_target)} target` }
      : { c: T.cuts, t: `${L} OFC cuts: ${gap >= 0 ? `<b>${fmt(gap)}</b> under` : `<b>${fmt(-gap)}</b> over`} the ${fmt(H.cuts_target)} target` }] : []),
    { c: T.teams[top.team - 1], t: `Highest complaint rate in ${L}: <b>C${top.team}</b> · ${f2(top.per100)} per 100 sites` },
    { c: T.avail, t: `Median fiber restoration: <b>${f1(D.fiber.overall.median_h)} h</b> · ${f1(D.fiber.overall.median_h_py)} h in the same months of 2025` },
  ]);

  /* FOPs scorecard */
  document.getElementById('sc-fop-h').textContent = `FOPs scorecard · ${X ? `${L} & ${XN}` : L} 2026`;
  document.getElementById('sc-fop-cap').textContent =
    `Complaints are routed to the team; availability, load shedding, cuts and sites belong to the matching site region · change vs ${Pv} and vs ${L} 2025 (no 2025 complaints file is loaded)`;
  const rows = D.rows.map(r => `<tr>
      <td>${tag(r.team)}</td><td class="num">${fmt(r.complaints)}</td><td class="num">${pill(r.mom, false)}</td>
      ${X ? `<td class="num"><b>${fmt(XR[r.team].complaints)}</b></td><td class="num">${pill(XR[r.team].mom, false)}</td>` : ''}
      <td class="num">${pill(r.vs_h1, false)}</td><td class="num">${fmt(X ? XR[r.team].ytd : r.ytd)}</td><td class="num">${f1(X ? XR[r.team].share : r.share)}%</td>
      <td class="num">${f2(r.per100)}</td>
      <td class="num">${f2(r.avail)}%</td><td class="num">${pill(+(r.avail - r.avail_prev).toFixed(2), true, '%', 2)}</td><td class="num">${pill(+(r.avail - r.avail_py).toFixed(2), true, '%', 2)}</td>
      <td class="num">${f2(r.ls)} h</td><td class="num">${pill(+(r.ls - r.ls_prev).toFixed(2), false, ' h', 2)}</td><td class="num">${pill(+(r.ls - r.ls_py).toFixed(2), false, ' h', 2)}</td>
      <td class="num">${fmt(r.cuts)}</td><td class="num">${fmt(r.cuts_py)}</td><td class="num">${pill(pc(r.cuts, r.cuts_py), false)}</td>
      ${X ? `<td class="num"><b>${fmt(XR[r.team].cuts)}</b></td><td class="num">${fmt(XR[r.team].cuts_py)}</td><td class="num">${pill(pc(XR[r.team].cuts, XR[r.team].cuts_py), false)}</td>` : ''}</tr>`).join('');
  const t = D.total;
  document.getElementById('sc-fops').innerHTML = hdr([
    ['FOPs team'], [`Complaints ${L}`, 'num'], [`vs ${Pv}`, 'num'], ...(X ? [[`Complaints ${XN}`, 'num'], [`vs ${L}`, 'num']] : []), [`${L} vs Jan–Jun avg`, 'num'], ['Jan–' + (XN || L), 'num'], ['Share', 'num'],
    ['Per 100 sites', 'num'], [`Availability ${L}`, 'num'], [`vs ${Pv}`, 'num'], [`vs ${L} 2025`, 'num'], [`Load shedding ${L}`, 'num'], [`vs ${Pv}`, 'num'], [`vs ${L} 2025`, 'num'],
    [`OFC cuts ${L}`, 'num'], [`${L} 2025`, 'num'], ['YoY', 'num'], ...(X ? [[`OFC cuts ${XN}`, 'num'], [`${XN} 2025`, 'num'], ['YoY', 'num']] : []),
  ]) + `<tbody>${rows}</tbody><tfoot><tr><td>Central</td><td class="num">${fmt(t.complaints)}</td><td class="num">${pill(t.mom, false)}</td>
      ${X ? `<td class="num">${fmt(XT.complaints)}</td><td class="num">${pill(XT.mom, false)}</td>` : ''}
      <td class="num">${pill(t.vs_h1, false)}</td><td class="num">${fmt(X ? XT.ytd : t.ytd)}</td><td class="num">100%</td><td class="num"></td>
      <td class="num">${f2(t.avail)}%</td><td class="num">${pill(+(H.avail - H.avail_prev).toFixed(2), true, '%', 2)}</td><td class="num">${pill(+(H.avail - H.avail_py).toFixed(2), true, '%', 2)}</td>
      <td class="num">${f2(t.ls)} h</td><td class="num">${pill(+(H.ls - H.ls_prev).toFixed(2), false, ' h', 2)}</td><td class="num">${pill(+(H.ls - H.ls_py).toFixed(2), false, ' h', 2)}</td>
      <td class="num">${fmt(t.cuts)}</td><td class="num">${fmt(t.cuts_py)}</td><td class="num">${pill(pc(t.cuts, t.cuts_py), false)}</td>
      ${X ? `<td class="num">${fmt(XT.cuts)}</td><td class="num">${fmt(XT.cuts_py)}</td><td class="num">${pill(pc(XT.cuts, XT.cuts_py), false)}</td>` : ''}</tr></tfoot>`;

  /* movers: the last complaint month (Nov) against the month before */
  const MV = X && X.movers && !X.movers.unavailable ? X.movers : D.movers;
  document.getElementById('sc-mv-h').textContent = `Biggest movers · ${MV.prev} → ${MV.now}`;
  const mv = list => hdr([['City'], [MV.prev, 'num'], [MV.now, 'num'], ['Change', 'num']]) + '<tbody>' +
    (list.length ? list.map(m => `<tr><td>${m.city}</td><td class="num">${fmt(m.prev)}</td><td class="num">${fmt(m.now)}</td>
      <td class="num"><b>${sgn(m.diff, 0)}</b>${m.pct == null ? '' : ` <span class="mut">(${sgn(m.pct, 0)}%)</span>`}</td></tr>`).join('')
      : '<tr><td colspan="4" class="mut">None</td></tr>') + '</tbody>';
  document.getElementById('sc-up').innerHTML = mv(MV.up);
  document.getElementById('sc-down').innerHTML = mv(MV.down);
  const al = Object.entries(MV.aliases || {}).map(([a, b]) => `${a} is counted with ${b}`).join('; ');
  document.getElementById('sc-mv-note').textContent = MV.unavailable ? `City is missing in this sheet for ${MV.prev} or ${MV.now}, so city movers cannot be shown.` : al ? `Note: ${al} (same city, spelled two ways in the complaints file).` : '';

  /* fiber restoration */
  /* MTTR (total restoration hours / OFC cuts with a Duration): previous month vs latest month (default, e.g. Oct vs Nov 2026)
     or Q3-2026 (Jul–Sep) against Q3-2025 (switch on the card) */
  const F = D.fiber, FQ = F.q3 || { overall: {}, vendors: [], links: [] }, FM = F.mom || null;
  const hh = v => (v == null ? '–' : f1(v) + ' h');
  const chg = (a, b) => (a != null && b != null ? pill(+(a - b).toFixed(1), false, ' h', 1) : '–');
  const cchg = (a, b) => (a != null && b ? pill(pc(a, b), false) : '–');
  window.__fibMode = window.__fibMode || (FM ? 'mom' : 'q3');
  const drawFiber = () => {
    const M = window.__fibMode === 'mom' && FM;
    if (M) {
      const a = FM.prev, b = FM.now;
      document.getElementById('sc-fib-cap').textContent = `MTTR · OFC cuts ${a} vs ${b} 2026 · vendors with ${F.min_cuts}+ cuts in 2026`;
      document.getElementById('sc-fib-badge').textContent = `MTTR ${b}-26 ${f1(FM.overall.mttr_h)} h · ${a}-26 ${f1(FM.overall.mttr_h_prev)} h`;
      const row = (name, v) => `<tr><td>${name}</td><td class="num mut">${fmt(v.cuts_prev)}</td><td class="num">${fmt(v.cuts)}</td><td class="num">${cchg(v.cuts, v.cuts_prev)}</td>`
        + `<td class="num mut">${hh(v.mttr_h_prev)}</td><td class="num"><b>${hh(v.mttr_h)}</b></td><td class="num">${chg(v.mttr_h, v.mttr_h_prev)}</td></tr>`;
      const h = first => hdr([[first], [`OFC cuts ${a}`, 'num'], [`OFC cuts ${b}`, 'num'], ['Change', 'num'], [`MTTR ${a}`, 'num'], [`MTTR ${b}`, 'num'], ['Change', 'num']]);
      const tot = `<tfoot><tr><td>Central</td><td class="num mut">${fmt(FM.overall.cuts_prev)}</td><td class="num">${fmt(FM.overall.cuts)}</td><td class="num">${cchg(FM.overall.cuts, FM.overall.cuts_prev)}</td>`
        + `<td class="num mut">${hh(FM.overall.mttr_h_prev)}</td><td class="num"><b>${hh(FM.overall.mttr_h)}</b></td><td class="num">${chg(FM.overall.mttr_h, FM.overall.mttr_h_prev)}</td></tr></tfoot>`;
      document.getElementById('sc-vendors').innerHTML = h('Vendor') + '<tbody>' + FM.vendors.map(v => row(v.vendor, v)).join('') + '</tbody>' + tot;
      document.getElementById('sc-links').innerHTML = h('Link type') + '<tbody>' + FM.links.map(v => row(v.link, v)).join('') + '</tbody>' + tot;
      return;
    }
    document.getElementById('sc-fib-cap').textContent = `MTTR · OFC cuts Q3 (Jul–Sep) 2026 vs 2025 · vendors with ${F.min_cuts}+ cuts in 2026`;
    document.getElementById('sc-fib-badge').textContent = `MTTR Q3-26 ${f1(FQ.overall.mttr_h)} h · Q3-25 ${f1(FQ.overall.mttr_h_py)} h`;
    const frow = (name, v) => `<tr><td>${name}</td><td class="num">${fmt(v.cuts)}</td><td class="num mut">${fmt(v.cuts_py)}</td><td class="num"><b>${hh(v.mttr_h)}</b></td><td class="num mut">${hh(v.mttr_h_py)}</td>`
      + `<td class="num">${chg(v.mttr_h, v.mttr_h_py)}</td></tr>`;
    const fh = first => hdr([[first], ['OFC cuts Q3-26', 'num'], ['OFC cuts Q3-25', 'num'], ['MTTR Q3-26', 'num'], ['MTTR Q3-25', 'num'], ['Change', 'num']]);
    document.getElementById('sc-vendors').innerHTML = fh('Vendor') + '<tbody>' + FQ.vendors.map(v => frow(v.vendor, v)).join('') + '</tbody>';
    document.getElementById('sc-links').innerHTML = fh('Link type') + '<tbody>' + FQ.links.map(v => frow(v.link, v)).join('') + '</tbody>';
  };
  if (FM) {
    const head = document.getElementById('sc-fib-badge').closest('.head');
    const seg = document.createElement('div'); seg.className = 'seg gt'; seg.setAttribute('role', 'group');
    seg.innerHTML = [['mom', `${FM.prev} vs ${FM.now}`], ['q3', 'Q3 26 vs 25']].map(([k, l]) => `<button type="button" data-f="${k}"${window.__fibMode === k ? ' class="on"' : ''}>${l}</button>`).join('');
    head.appendChild(seg);
    seg.onclick = e => { const bt = e.target.closest('button'); if (!bt || window.__fibMode === bt.dataset.f) return; window.__fibMode = bt.dataset.f;
      seg.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === bt)); drawFiber(); };
  }
  drawFiber();

  /* sites: top 10 by complaints January..latest month; previous month vs latest month (e.g. Oct vs Nov) for complaints, availability, load shedding */
  const PV = (FM && FM.prev) || Pv;
  const dd = (a, b, good, unit, d) => (a == null || b == null ? '–' : pill(+(a - b).toFixed(d), good, unit, d));
  document.getElementById('sc-site-cap').textContent =
    `Top 10 sites by complaints, January–${L} · ${PV} vs ${L} 2026 for complaints, availability and load shedding`;
  document.getElementById('sc-sites').innerHTML = hdr([['Site'], ['Grid'], ['FOPs'], ['City'], [`Complaints Jan–${L}`, 'num'],
    [`Complaints ${PV}`, 'num'], [`Complaints ${L}`, 'num'], ['Change', 'num'],
    [`Availability ${PV}`, 'num'], [`Availability ${L}`, 'num'], ['Change', 'num'],
    [`Load shedding ${PV}`, 'num'], [`Load shedding ${L}`, 'num'], ['Change', 'num']]) +
    '<tbody>' + D.sites.map(s => `<tr><td><b>${s.site}</b></td><td>${s.grid}</td><td>${tag(s.team)}</td><td>${s.city}</td><td class="num"><b>${fmt(s.complaints)}</b></td>
      <td class="num mut">${s.c_prev == null ? '–' : fmt(s.c_prev)}</td><td class="num"><b>${s.c_last == null ? '–' : fmt(s.c_last)}</b></td><td class="num">${s.c_prev == null ? '–' : dd(s.c_last, s.c_prev, false, '', 0)}</td>
      <td class="num mut">${s.avail_prev == null ? '–' : f2(s.avail_prev) + '%'}</td><td class="num">${s.avail_last == null ? '–' : f2(s.avail_last) + '%'}</td><td class="num">${dd(s.avail_last, s.avail_prev, true, '%', 2)}</td>
      <td class="num mut">${s.ls_prev == null ? '–' : f2(s.ls_prev) + ' h'}</td><td class="num">${s.ls_last == null ? '–' : f2(s.ls_last) + ' h'}</td><td class="num">${dd(s.ls_last, s.ls_prev, false, ' h', 2)}</td></tr>`).join('') + '</tbody>';

  [['#sc-fops', '2026']].forEach(() => {});
};
