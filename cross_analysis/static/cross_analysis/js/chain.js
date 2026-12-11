/* KPI Impact Chain: Load shedding -> Cell availability -> Customer complaints, with Fiber cuts as the uncontrollable shock.
   Executive view: hierarchy, Q3 (Jul–Sep average) vs Oct (and Nov for fiber cuts) everywhere, sub-region trends, link charts, Top 5 / Bottom 5 grids, grid driver check.
   Data:
     #chain-data  (grid_report multiyear.json): availability & LS monthly, Oct-24 .. Oct-26, Central / sub-regions / grids
     CROSS.gridlink: complaints (c) per grid Jan .. Oct 2026, fiber cuts (o) Jan .. Nov 2026
     CROSS.executive.ofc_yoy: OFC register 2025 vs 2026 monthly (fiber-cut YoY only)
   Page calls KpiChain.mount(C, D, viewEl). */
(function () {
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov'];
  /* last month with a value: fiber cuts run to Nov, the other KPIs to Oct */
  const lastI = s => { s = s || []; for (let i = s.length - 1; i >= 0; i--) if (s[i] != null && !isNaN(s[i])) return i; return -1; };
  const trim = s => (s || []).slice(0, lastI(s) + 1);
  const span = s => `Jan–${MON[Math.max(0, lastI(s))]}`;
  const AX = '#66739A';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = v => (v == null || v === '' || isNaN(v) ? null : Number(v));
  const mean = a => { const v = (a || []).map(num).filter(x => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
  const st = { rank: 'level', driver: 'all' };

  /* ---------- KPI definitions (hierarchy order) ---------- */
  const DEF = [
    { k: 'ls', n: 'Load shedding', s: 'LS', role: 'Driver · controllable', unit: ' hrs', dec: 2, lo: true, color: '#CA8A04', tone: 't-gold' },
    { k: 'avl', n: 'Cell availability', s: 'Availability', role: 'Network health', unit: '%', dec: 2, lo: false, color: '#2563EB', tone: 't-blue' },
    { k: 'cp', n: 'Customer complaints (CRR)', s: 'Complaints (CRR)', role: 'Customer outcome', unit: '', dec: 0, lo: true, color: '#E11D48', tone: 't-rose' },
    { k: 'fc', n: 'Fiber cuts', s: 'Fiber cuts', role: 'External shock · uncontrollable', unit: '', dec: 0, lo: true, color: '#EA580C', tone: 't-coral' }
  ];
  const BY = Object.fromEntries(DEF.map(d => [d.k, d]));

  const fv = (K, v) => (v == null ? '–' : K.dec ? Number(v).toFixed(K.dec) : Math.round(v).toLocaleString('en-US'));
  const fu = (K, v) => (v == null ? '–' : fv(K, v) + (K.unit || ''));
  /* change a -> b in % (availability with 2 decimals, the rest with 1) */
  function chg(K, a, b) {
    a = num(a); b = num(b);
    if (a == null || b == null || !a) return null;
    const dg = K.k === 'avl' ? 2 : 1;
    const d = (b - a) / Math.abs(a) * 100;
    const flat = Math.abs(d) < (dg === 2 ? 0.005 : 0.05);
    const good = flat ? null : (K.lo ? b < a : b > a);
    return { d, up: d >= 0, flat, good, txt: (flat ? '◆ ' : d >= 0 ? '▲ ' : '▼ ') + Math.abs(d).toFixed(dg) + '%' };
  }
  /* absolute change (used for grid movers so small grids are not exaggerated) */
  const absTxt = (K, d) => (d == null ? '–' : (d > 0 ? '+' : d < 0 ? '−' : '') + (K.dec ? Math.abs(d).toFixed(K.dec) : Math.round(Math.abs(d)).toLocaleString('en-US')) + (K.k === 'avl' ? '%' : K.k === 'ls' ? ' hrs' : ''));
  const q3 = s => mean((s || []).slice(6, 9));                 /* Jul, Aug, Sep */
  const q3c = (K, s) => chg(K, q3(s), (s || [])[9]);           /* Q3 average -> Oct */
  /* Q4 = Oct + Nov only (complaints and fiber cuts run to Nov): q4 = monthly average of Oct and Nov */
  const hasQ4 = s => num((s || [])[10]) != null;
  const q4 = s => (hasQ4(s) ? mean([s[9], s[10]]) : null);
  /* tables that show Oct: the added month is Nov on its own (not the Q4 average) */
  const novv = s => (hasQ4(s) ? num(s[10]) : null);
  const q3nov = (K, s) => (hasQ4(s) ? chg(K, q3(s), num(s[10])) : null);   /* Q3 average -> Nov */
  const cls = c => (!c || c.good == null ? 'nt' : c.good ? 'g' : 'b');
  const chip = (lab, c, title) => `<span class="kc-chip ${cls(c)}"${title ? ` title="${esc(title)}"` : ''}><i>${lab}</i>${c ? c.txt : 'n/a'}</span>`;

  /* ---------- data assembly ---------- */
  function build(D) {
    let CH = null;
    try { const el = document.getElementById('chain-data'); CH = el ? JSON.parse(el.textContent) : null; } catch (e) { CH = null; }
    const GL = (D && D.gridlink) || {};
    if (!CH || !CH.labels || !CH.central || !GL.grids) return null;
    const L = CH.labels, i26 = L.indexOf('Jan-26'), i25 = L.indexOf('Jan-25');
    if (i26 < 0) return null;
    const y26 = s => MON.map((_, i) => num((s || [])[i26 + i]));
    const y25 = s => (i25 < 0 ? null : MON.map((_, i) => num((s || [])[i25 + i])));
    const sumM = (rows, k) => MON.map((_, i) => rows.reduce((a, r) => a + (num((r[k] || [])[i]) || 0), 0));
    const yoy = (D.executive && D.executive.ofc_yoy) || [];
    /* OFC-classified cuts by month (same basis as the Fiber cuts KPI); older data without it has no fiber-cut YoY */
    const reg = y => ((yoy.find(r => r.year === y) || {}).ofc_monthly || null);

    const cen = {
      ls: { s26: y26(CH.central.ls), s25: y25(CH.central.ls) },
      avl: { s26: y26(CH.central.avl), s25: y25(CH.central.avl) },
      cp: { s26: (D.complaints && (D.complaints.monthly_all || D.complaints.monthly)) ? (D.complaints.monthly_all || D.complaints.monthly).map(num) : sumM(GL.grids, 'c'), s25: null },   /* Central: every complaint */
      fc: { s26: (D.ofc && D.ofc.monthly) ? D.ofc.monthly.map(num) : sumM(GL.grids, 'o'), s25: null, reg26: reg(2026), reg25: reg(2025) }
    };
    const glBy = Object.fromEntries(GL.grids.map(g => [g.grid, g]));
    const grids = (CH.grids || []).filter(g => glBy[g.name]).map(g => {
      const x = glBy[g.name];
      return { grid: g.name, sub: g.region || x.sub, sites: g.sites || x.sites,
        ls: { s26: y26(g.ls), s25: y25(g.ls) }, avl: { s26: y26(g.avl), s25: y25(g.avl) },
        cp: { s26: (x.c || []).map(num), s25: null }, fc: { s26: (x.o || []).map(num), s25: null } };
    });
    const subBy = Object.fromEntries((GL.subs || []).map(x => [x.sub, x]));
    const subs = (CH.regions || []).filter(r => subBy[r.name]).map(r => {
      const x = subBy[r.name];
      return { name: r.name, sites: r.sites || x.sites,
        ls: { s26: y26(r.ls), s25: y25(r.ls) }, avl: { s26: y26(r.avl), s25: y25(r.avl) },
        cp: { s26: (x.c || []).map(num), s25: null }, fc: { s26: (x.o || []).map(num), s25: null } };
    }).sort((a, b) => a.name.localeCompare(b.name));
    return { cen, grids, subs };
  }
  /* Oct, Sep, Oct-25, Q3 average and the three comparisons for one KPI series */
  function stat(K, o) {
    const s = o.s26 || [], oct = num(s[9]), nov = num(s[10]), sep = num(s[8]), q3 = mean(s.slice(6, 9)), q4v = q4(s);
    const oct25 = o.s25 ? num(o.s25[9]) : null;
    let yoyC = chg(K, oct25, oct), yoyNote = '';
    let yoyV = null;
    if (K.k === 'fc' && o.reg26 && o.reg25) { yoyC = chg(K, o.reg25[9], o.reg26[9]);
      yoyV = hasQ4(o.reg26) ? chg(K, num(o.reg25[10]), num(o.reg26[10])) : null; yoyNote = `OFC cuts: Oct-25 ${fv(K, o.reg25[9])} → Oct-26 ${fv(K, o.reg26[9])}`; }
    const n = lastI(s) + 1;   /* Jan .. last month with data, same months for 2025 */
    const ytd = mean(s), ytd25 = o.s25 ? mean(o.s25.slice(0, n)) : (K.k === 'fc' && o.reg25 ? mean(o.reg25.slice(0, n)) : null);
    const ytdBase = K.k === 'fc' && o.reg26 ? mean(o.reg26.slice(0, n)) : ytd;
    return { oct, nov, q4: q4v, sep, q3, oct25, ytd, ytd25, span: span(s), mom: chg(K, sep, oct), yoy: yoyC, yoyNote, q3c: chg(K, q3, oct), q3n: q4v == null ? null : chg(K, q3, q4v),
      /* cards: the latest month (Nov) when the series runs past Oct */
      nv: q4v == null ? null : nov, q3v: q4v == null ? null : chg(K, q3, nov), yoyV, ytdc: chg(K, ytd25, ytdBase) };
  }

  /* ---------- hero cards (same card system as Insights) ---------- */
  function badge(S) {
    const one = (lab, c) => `<span class="${cls(c) === 'nt' ? '' : cls(c)}"><i>${lab}</i>${c ? c.txt : '–'}</span>`;
    if (S.nv != null) return `<div class="k-dl" title="Q3: Jul–Sep 26 average vs Nov-26 · YoY: Nov-25 vs Nov-26">${one('Q3→Nov', S.q3v)}${S.yoyV ? one('YoY', S.yoyV) : ''}</div>`;
    return `<div class="k-dl" title="Q3: Jul–Sep 26 average vs Oct-26 · YoY: Oct-25 vs Oct-26">${one('Q3', S.q3c)}${S.yoy ? one('YoY', S.yoy) : ''}</div>`;
  }
  /* hero cards: Oct-26 value, Q3 (Jul–Sep) average under it, badge = Q3 -> Oct change and YoY */
  function cards(X) {
    return DEF.map(K => {
      const o = X.cen[K.k], s = o.s26 || [], S = stat(K, o);
      const nv = S.nv != null;   /* complaints and fiber cuts: Nov against Q3 */
      return { v: fv(K, nv ? S.nv : S.oct), unit: K.unit.trim() || undefined, l: `${K.k === 'fc' ? 'OFC · fiber cuts' : K.n} · ${nv ? 'Nov-26' : 'Oct-26'}`, tone: K.tone, sparkColor: K.color, delta: badge(S),
        sub: `${nv ? `Q3 ${fu(K, S.q3)} · ` : ''}${S.span} ${fu(K, S.ytd)}`, spark: trim(s), sparkLabels: MON.slice(0, trim(s).length), sparkFmt: v => fu(K, v), sparkName: `${K.n} 2026` };
    });
  }

  /* inline sparkline (no d3), used in chain nodes and the scorecard */
  let _spk = 0;
  function spark(vals, color, w = 160, h = 38) {
    const v = (vals || []).map(num), pts = v.map((y, i) => (y == null ? null : [i, y])).filter(Boolean);
    if (pts.length < 2) return '';
    const ys = pts.map(q => q[1]), lo = Math.min(...ys), hi = Math.max(...ys);
    const X = i => 2 + i * (w - 4) / Math.max(1, v.length - 1), Y = y => h - 3 - (hi === lo ? 0.5 : (y - lo) / (hi - lo)) * (h - 8);
    const d = pts.map((q, k) => (k ? 'L' : 'M') + X(q[0]).toFixed(1) + ',' + Y(q[1]).toFixed(1)).join('');
    const a = d + `L${X(pts[pts.length - 1][0]).toFixed(1)},${h}L${X(pts[0][0]).toFixed(1)},${h}Z`, id = 'kcs' + (++_spk);
    return `<svg class="kc-spk" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".38"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs><path d="${a}" fill="url(#${id})"/><path d="${d}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
  }
  /* plots first (bars / lines), summary tables after */
  const SECS = [['chain', 'Impact chain'], ['subc', 'Sub-region trends'], ['ofc', 'OFC cuts'], ['link', 'KPI links'], ['rank', 'Top / Bottom 5'],
    ['sub', 'Sub-regions'], ['rep', 'Repeats'], ['ofct', 'OFC tables'], ['score', 'Scorecard'], ['drv', 'Driver check']];
  const sec = (k, sub, tools) => { const i = SECS.findIndex(x => x[0] === k); return `<div class="kc-sec" id="kc-s-${k}"><span>${String(i + 1).padStart(2, '0')}</span><h3>${SECS[i][1]}</h3>${sub ? `<em>${sub}</em>` : ''}<i></i>${tools || ''}</div>`; };

  /* ---------- 1 · impact chain diagram ---------- */
  function node(K, S, area, series) {
    const L = S.nv != null ? S.q3v : S.q3c;   /* verdict: Nov vs Q3 when there is a Nov */
    const verdict = L && L.good != null ? (L.good ? 'Better than Q3' : 'Worse than Q3') : 'Same as Q3';
    return `<div class="kc-node${area === 'fc' ? ' wide' : ''}" style="--c:${K.color};grid-area:${area}">
      <span class="kc-role">${K.role}</span>
      <h3>${K.n}</h3>
      ${S.nv != null ? `<div class="kc-val">${fv(K, S.nv)}<small>${esc(K.unit.trim())}</small><em>Nov-26</em></div>`
        : `<div class="kc-val">${fv(K, S.oct)}<small>${esc(K.unit.trim())}</small><em>Oct-26</em></div>`}
      <div class="kc-chips"><span class="kc-chip nt"><i>${S.span} avg</i>${fu(K, S.ytd)}</span>${S.nv != null ? chip('Q3→Nov', S.q3v) : chip('Q3→Oct', S.q3c)}</div>
      <div class="kc-verdict ${cls(L)}">${verdict}</div>
      ${series ? `<div class="kc-nspark">${spark(trim(series), K.color, 220, 44)}<span>Jan</span><span>${MON[lastI(series)]}</span></div>` : ''}
    </div>`;
  }
  function narrative(S) {
    const w = (K, c, upWord, dnWord) => (!c ? 'had no comparison' : c.flat ? 'held flat' : `${c.up ? upWord : dnWord} ${c.txt.replace(/^[▲▼◆] /, '')}`);
    const ls = S.ls.q3c, av = S.avl.q3c, cp = S.cp.nv != null ? S.cp.q3v : S.cp.q3c, fc = S.fc.nv != null ? S.fc.q3v : S.fc.q3c;
    const lines = [
      `<i style="background:${BY.ls.color}"></i><b>Power:</b> load shedding ${w(BY.ls, ls, 'rose', 'fell')} vs Q3 to <b>${fu(BY.ls, S.ls.oct)}</b>.`,
      `<i style="background:${BY.avl.color}"></i><b>Network:</b> cell availability ${w(BY.avl, av, 'rose', 'fell')} to <b>${fu(BY.avl, S.avl.oct)}</b>.`,
      S.cp.nv != null ? `<i style="background:${BY.cp.color}"></i><b>Customers:</b> CRR complaints ${w(BY.cp, cp, 'rose', 'fell')} vs Q3 to <b>${fu(BY.cp, S.cp.nv)}</b> in Nov.`
        : `<i style="background:${BY.cp.color}"></i><b>Customers:</b> CRR complaints ${w(BY.cp, cp, 'rose', 'fell')} to <b>${fu(BY.cp, S.cp.oct)}</b>.`,
      S.fc.nv != null ? `<i style="background:${BY.fc.color}"></i><b>Fiber:</b> cuts ${w(BY.fc, S.fc.q3v, 'rose', 'fell')} vs Q3 to <b>${fu(BY.fc, S.fc.nv)}</b> in Nov.`
        : `<i style="background:${BY.fc.color}"></i><b>Fiber:</b> cuts ${w(BY.fc, fc, 'rose', 'fell')} to <b>${fu(BY.fc, S.fc.oct)}</b>.`
    ];
    let read;
    if (av && cp && av.good && cp.good) read = ls && ls.good ? 'LS down, availability up, CRR complaints down.' : 'Availability up, CRR complaints down.';
    else if (av && cp && av.good === false && cp.good === false) read = ls && ls.good === false ? 'LS up, availability down, CRR complaints up.' : 'Availability down, CRR complaints up.';
    else if (cp && cp.good === false && fc && fc.good === false) read = 'CRR complaints up along with fiber cuts.';
    else if (cp && cp.good && fc && fc.good) read = 'CRR complaints down along with fiber cuts.';
    else read = 'CRR complaints not following availability vs Q3.';
    return `<div class="kc-story" style="grid-area:nr"><span class="kc-role">Executive Insights · Oct-26 vs Q3-26 avg</span><ul>${lines.map(l => `<li>${l}</li>`).join('')}</ul><p class="kc-read ${cp && cp.good ? 'g' : cp && cp.good === false ? 'b' : ''}">${read}</p></div>`;
  }
  const arrow = (area, dir, label) => `<div class="kc-arr ${dir}" style="grid-area:${area}"><span>${label}</span></div>`;


  /* ---------- 1b · sub-region trends ---------- */
  const SUBCOL = ['#2F6BFF', '#00B8A9', '#FFB020', '#8B5CF6', '#F0558A', '#64748B'];
  const subColor = (name, i) => { const m = /(\d)/.exec(name || ''); return SUBCOL[(m ? +m[1] - 1 : i) % SUBCOL.length]; };
  const short = n => String(n).replace('Central-', 'C-');
  function subTable(X, D) {
    const sum = a => (a || []).map(num).filter(v => v != null).reduce((t, v) => t + v, 0);
    const rows = X.subs.map(r => {
      const o = { r };
      DEF.forEach(K => {
        const s26 = r[K.k].s26, s25 = r[K.k].s25, rate = !!K.dec;
        o[K.k] = num(s26[9]);                                   /* Oct-26 */
        o[K.k + 'q'] = q3(s26);                                 /* Q3-26 average */
        o[K.k + 'p'] = rate ? null : (r.sites && o[K.k] != null ? o[K.k] / r.sites * 100 : null);
        o[K.k + 'm'] = q3c(K, s26);                             /* Q3 -> Oct */
        o[K.k + 'n'] = novv(s26);                               /* Nov-26 (complaints, fiber cuts) */
        o[K.k + 'nm'] = q3nov(K, s26);
      });
      return o;
    });
    /* best / worst per column: rates by value, counts by per-100-sites */
    const key = K => (K.dec ? K.k : K.k + 'p');
    const ext = {};
    DEF.forEach(K => { const v = rows.map(o => o[key(K)]).filter(x => x != null); ext[K.k] = K.lo ? [d3.min(v), d3.max(v)] : [d3.max(v), d3.min(v)]; });
    const mark = (K, o) => (o[key(K)] === ext[K.k][0] ? ' kc-best' : o[key(K)] === ext[K.k][1] ? ' kc-worst' : '');
    const cell = (K, o) => `<td class="num${mark(K, o)}"><b>${fu(K, o[K.k])}</b>${K.dec ? ''
        : `<span class="cellsub">${o[K.k + 'p'] == null ? '' : o[K.k + 'p'].toFixed(1) + ' per 100 sites'}</span>`}
        <span class="cellsub">Q3 ${fu(K, o[K.k + 'q'])}</span><span class="kc-chip sm ${cls(o[K.k + 'm'])}" title="Q3-26 average vs Oct-26">Q3→Oct ${o[K.k + 'm'] ? o[K.k + 'm'].txt : '–'}</span>${novCell(K, o[K.k + 'n'], o[K.k + 'nm'])}</td>`;
    function novCell(K, v, m) { return v == null ? '' : `<span class="cellsub kc-nov">Nov <b>${fu(K, v)}</b></span><span class="kc-chip sm ${cls(m)}" title="Q3-26 average vs Nov-26">Q3→Nov ${m ? m.txt : '–'}</span>`; }
    /* repeat complaints (sites with 2+, Jan–Oct) and repeat fiber cuts (sections with 2+, Jan–Nov), per sub-region */
    const RB = [['cp', (D.complaints || {}).by_sub, 'sites', 'CRR complaints', (D.complaints || {}).site],
                ['fc', (D.ofc || {}).by_sub, 'sections', 'cuts', (D.ofc || {}).section]].filter(x => x[1]);
    const int = v => Math.round(v || 0).toLocaleString('en-US');
    /* 5+ when fiber cuts have sections repeating 5+ times, else 2+ */
    const fcBy = (D.ofc || {}).by_sub || {};
    const TH = Object.values(fcBy).some(x => (x.repeat5 || 0) > 0) ? 5 : 2;
    const RK = TH === 5 ? 'repeat5' : 'repeat', RE = RK + '_events', CK = TH === 5 ? 'chronic5' : 'chronic';
    const shr = x => (x && x.total ? (x[RE] || 0) / x.total * 100 : null);
    const CB = (D.complaints || {}).by_sub;
    const cext = CB ? d3.extent(Object.values(CB), x => x.total) : null;
    const tcCell = (name, t) => { if (!CB) return ''; const x = t || CB[name]; if (!x) return '<td class="num">–</td>';
      const mk = t ? '' : x.total === cext[0] ? ' kc-best' : x.total === cext[1] ? ' kc-worst' : '';
      return `<td class="num${mk}"><b>${int(x.total)}</b><span class="cellsub">${int(x.unique)} sites · ${int(x[RE])} from ${TH}+ sites</span></td>`; };
    const rext = {};
    RB.forEach(([k, by]) => { const v = rows.map(o => shr(by[o.r.name])).filter(x => x != null); rext[k] = [d3.min(v), d3.max(v)]; });
    const rcell = ([k, by, what, noun], name, tot) => {
      const x = tot || by[name]; if (!x) return '<td class="num">–</td>';
      const sh = shr(x), mk = tot ? '' : sh === rext[k][0] ? ' kc-best' : sh === rext[k][1] ? ' kc-worst' : '';
      return `<td class="num${mk}"><b>${int(x[RK])}</b> <small class="kc-mut">${what}</small><span class="cellsub">${sh == null ? '–' : sh.toFixed(0) + '%'} of ${noun} · ${int(x[CK])} in every period</span></td>`;
    };
    const head = '<thead><tr><th>Sub-region</th><th class="num">Sites</th>' + DEF.map(K => `<th class="num">${K.k === 'fc' ? 'OFC · fiber cuts' : K.n}<span class="cellsub">${(K.k === 'fc' || K.k === 'cp') && lastI(X.cen[K.k].s26) >= 10 ? 'Oct-26 · Nov-26' : 'Oct-26'} · vs Q3 avg</span></th>`).join('')
      + (CB ? '<th class="num kc-rh">Total complaints (CRR)<span class="cellsub">Jan–' + (lastI(X.cen.cp.s26) >= 10 ? 'Nov' : 'Oct') + ' 2026</span></th>' : '')
      + RB.map(([k, , what, noun]) => `<th class="num kc-rh">Repeat ${noun}<span class="cellsub">${what} with ${TH}+</span></th>`).join('') + '</tr></thead><tbody>';
    const body = rows.map((o, i) => `<tr><td><span class="kc-dot" style="background:${subColor(o.r.name, i)}"></span><b>${esc(o.r.name)}</b></td><td class="num">${(o.r.sites || 0).toLocaleString('en-US')}</td>${DEF.map(K => cell(K, o)).join('')}${tcCell(o.r.name)}${RB.map(b => rcell(b, o.r.name)).join('')}</tr>`).join('');
    /* Central total row */
    const tSites = rows.reduce((a, o) => a + (o.r.sites || 0), 0);
    const tCell = K => { const s26 = X.cen[K.k].s26 || []; const v = num(s26[9]); const m = q3c(K, s26), nv = num(s26[10]);
      return `<td class="num"><b>${fu(K, v)}</b>${K.dec ? '' : `<span class="cellsub">${tSites && v != null ? (v / tSites * 100).toFixed(1) + ' per 100 sites' : ''}</span>`}<span class="cellsub">Q3 ${fu(K, q3(s26))}</span><span class="kc-chip sm ${cls(m)}" title="Q3-26 average vs Oct-26">Q3→Oct ${m ? m.txt : '–'}</span>${novCell(K, novv(s26), q3nov(K, s26))}</td>`; };
    /* Central = sum of the sub-regions */
    const addUp = by => Object.values(by).reduce((a, x) => { Object.keys(x).forEach(k => { a[k] = (a[k] || 0) + (x[k] || 0); }); return a; }, {});
    const tot = RB.map(b => rcell(b, null, addUp(b[1]))).join('');
    const foot = `<tr class="kc-tot"><td><b>Central</b></td><td class="num"><b>${tSites.toLocaleString('en-US')}</b></td>${DEF.map(tCell).join('')}${CB ? tcCell(null, addUp(CB)) : ''}${tot}</tr>`;
    return head + body + foot + '</tbody>';
  }
  function mline(C, sel, o) {
    const n = o.labels.length;
    C.chart(sel, { h: o.h || 270, m: { t: 16, r: 58, b: 28, l: 52 } }, (g, w, h, svg, anim) => {
      if (!o.series.length) return;
      const x = d3.scalePoint().domain(d3.range(n)).range([0, w]).padding(0.3);
      const all = o.series.flatMap(s => s.values.filter(v => v != null));
      const lo = d3.min(all), hi = d3.max(all), pad = (hi - lo) * 0.1 || 1;
      const y = d3.scaleLinear().domain([o.zero ? 0 : lo - pad, hi + pad]).nice().range([h, 0]);
      const half = x.step() / 2;
      g.append('rect').attr('x', x(6) - half).attr('width', x.step() * 3).attr('y', 0).attr('height', h).attr('rx', 8).style('fill', 'var(--line)').attr('opacity', 0.45);
      g.append('text').attr('x', x(7)).attr('y', 12).attr('text-anchor', 'middle').style('fill', AX).style('font', '700 12px var(--font)').text('Q3');
      if (n >= 11) {   /* Q4 = Oct + Nov */
        g.append('rect').attr('x', x(9) - half).attr('width', x.step() * 2).attr('y', 0).attr('height', h).attr('rx', 8).style('fill', '#0E7490').attr('opacity', 0.1);
        g.append('text').attr('x', (x(9) + x(10)) / 2).attr('y', 12).attr('text-anchor', 'middle').style('fill', '#0E7490').style('font', '700 12px var(--font)').text(n >= 12 ? 'Q4' : 'Q4 Oct–Nov');
      }
      y.ticks(5).forEach(t => {
        g.append('line').attr('x1', 0).attr('x2', w).attr('y1', y(t)).attr('y2', y(t)).style('stroke', 'var(--line)').attr('stroke-dasharray', '2 5');
        g.append('text').attr('x', -8).attr('y', y(t) + 4).attr('text-anchor', 'end').style('fill', AX).attr('font-size', 12.5).text(o.tick(t));
      });
      o.labels.forEach((l, i) => g.append('text').attr('x', x(i)).attr('y', h + 19).attr('text-anchor', 'middle').style('fill', AX).attr('font-size', 13).text(l));
      const line = d3.line().defined(d => d != null).x((d, i) => x(i)).y(d => y(d)).curve(d3.curveMonotoneX);
      const ends = [];
      o.series.forEach(s => {
        const p = g.append('path').attr('d', line(s.values)).attr('fill', 'none').style('stroke', s.color).attr('stroke-width', s.w || 2.4)
          .attr('stroke-dasharray', s.dash || null).attr('stroke-linecap', 'round');
        g.selectAll(null).data(s.values.map((v, i) => ({ v, i })).filter(d => d.v != null)).join('circle').attr('cx', d => x(d.i)).attr('cy', d => y(d.v))
          .attr('r', d => (d.i === n - 1 ? 4.2 : 2.4)).style('fill', s.color).style('stroke', 'var(--card)').style('stroke-width', 1.2);
        const li = lastI(s.values); if (li >= 0) ends.push({ s, y: y(s.values[li]) });
      });
      ends.sort((a, b) => a.y - b.y); for (let k = 1; k < ends.length; k++) if (ends[k].y - ends[k - 1].y < 12) ends[k].y = ends[k - 1].y + 12;
      ends.forEach(e => g.append('text').attr('x', x(Math.max(0, lastI(e.s.values))) + 9).attr('y', e.y + 4).style('fill', e.s.color).style('font', '800 12px var(--font)').text(short(e.s.name)));
      const guide = g.append('line').attr('y1', 0).attr('y2', h).style('stroke', 'var(--ink)').attr('opacity', 0).attr('stroke-dasharray', '3 4');
      g.selectAll(null).data(d3.range(n)).join('rect').attr('x', i => x(i) - half).attr('width', x.step()).attr('y', 0).attr('height', h).attr('fill', 'transparent')
        .on('mousemove', (ev, i) => {
          guide.attr('x1', x(i)).attr('x2', x(i)).attr('opacity', 0.25);
          const items = o.series.map(s => ({ s, v: s.values[i], p: i >= 9 ? mean(s.values.slice(6, 9)) : null }))   /* Oct and Nov show their change vs the Q3 average */.filter(a => a.v != null).sort((a, b) => (o.K.lo ? a.v - b.v : b.v - a.v));
          C.tip.show(`<b>${o.labels[i]}-26 · ${o.K.n}</b>` + items.map(a => { const c = chg(o.K, a.p, a.v);
            return C.row(a.s.tipColor || a.s.color, `${esc(a.s.name)}: <b>${o.fmt(a.v)}</b>${c ? ` <span class="kc-tt ${cls(c)}">${c.txt} vs Q3</span>` : ''}`); }).join(''), ev);
        })
        .on('mouseleave', () => { guide.attr('opacity', 0); C.tip.hide(); });
    });
  }
  function drawSubs(C, X) {
    DEF.forEach(K => {
      const ser = X.subs.map((r, i) => ({ key: r.name, name: r.name, color: subColor(r.name, i), values: r[K.k].s26 }));
      if (K.dec) ser.push({ key: 'cen', name: 'Central', color: 'var(--ink)', tipColor: '#94A3B8', values: X.cen[K.k].s26, dash: '5 5', w: 2 });
      /* one-line legend: full names when they fit, else C-1 .. C-6 like the line-end labels */
      const host = document.getElementById('kc-sub-' + K.k), short = host && host.clientWidth < 600;
      const items = ser.map(s => ({ key: s.key, label: short && s.key !== 'cen' ? s.name.replace('Central-', 'C-') : s.name, color: s.tipColor || s.color, type: s.key === 'cen' ? 'kc-dashlg' : '' }));
      const nM = d3.max(ser, s => lastI(s.values) + 1) || 10;
      ser.forEach(s => { s.values = (s.values || []).slice(0, nM); });
      C.withLegend('#kc-sub-' + K.k, items, hd => mline(C, '#kc-sub-' + K.k, { labels: MON.slice(0, nM), K, series: ser.filter(s => !hd.has(s.key)),
        fmt: v => fu(K, v), tick: v => (K.dec ? v.toFixed(1) : Math.round(v).toLocaleString('en-US')), zero: !K.dec }));
      if (host && host.nextElementSibling) host.nextElementSibling.classList.add('kc-sublg');
    });
  }


  /* ---------- 1c · repeat complaints (sites with 2+) and repeat fiber cuts (sections with 2+) ---------- */
  function repBlocks(D) {
    const C_ = D.complaints || {}, O_ = D.ofc || {}, RM = (D.gridlink && D.gridlink.repeat_monthly) || {};
    const out = [];
    if (C_.site && C_.site.kpi) out.push({ id: 'cp', K: BY.cp, b: C_.site, what: 'sites', one: 'Site', title: 'Repeat complaints (CRR)', noun: 'complaints', rep: RM.complaints, tot: C_.monthly, span: span(C_.monthly), nov: lastI(C_.monthly) >= 10 });
    if (O_.section && O_.section.kpi) out.push({ id: 'fc', K: BY.fc, b: O_.section, what: 'fiber sections', one: 'Fiber section', title: 'Repeat fiber cuts', noun: 'cuts', rep: RM.cuts, tot: O_.monthly, span: span(O_.monthly), nov: lastI(O_.monthly) >= 10 });
    return out;
  }
  function repTable(r) {
    const L = (r.b.lists && r.b.lists.all) || [];
    const mx = d3.max(L, x => x.all) || 1;
    return `<article class="card c6" style="--c:${r.K.color}"><div class="head"><div><h2>Most repeated ${r.what}${r.id === 'cp' ? ' · CRR complaints' : ''} · ${r.span} 2026</h2></div><span class="badge">top ${Math.min(10, L.length)}</span></div>
      <div class="kc-full"><table class="tbl kc-rtbl"><thead><tr><th>#</th><th>${r.one}</th><th>Grid</th><th class="num">H1</th><th class="num">Q3</th>${r.nov ? '<th class="num">Q4</th>' : '<th class="num">Oct</th>'}<th class="num">Total</th></tr></thead><tbody>` +
      L.slice(0, 10).map((x, i) => `<tr><td><span class="kc-rk${i < 3 ? ' top' : ''}">${i + 1}</span></td><td class="cellname"><b>${esc(x.k)}</b><span class="cellsub">${esc(x.t)}</span></td><td>${esc(x.g)}</td>
        <td class="num">${x.h1}</td><td class="num">${x.q3}</td><td class="num">${r.nov ? x.oct + (x.nov ?? 0) : x.oct}</td>
        <td class="num"><b>${x.all}</b><span class="kc-ibar"><i style="width:${x.all / mx * 100}%"></i></span></td></tr>`).join('') + '</tbody></table></div></article>';
  }

  /* ---------- 1d · OFC cut operations: link type, sub-regions, root cause, vendors, focus grids ---------- */
  const LT = [['FTTS', 'ftts', '#EA580C'], ['Metro', 'metro', '#2563EB'], ['LH', 'lh', '#8B5CF6']];
  const nf = v => (v == null ? '–' : Math.round(v).toLocaleString('en-US'));
  const hf = v => (v == null ? '–' : Number(v).toFixed(1) + ' h');
  const VEND_ROWS = (O, sla, mxV) => O.vendors.map(v => `<tr><td><b>${esc(v.vendor)}</b></td><td class="num">${nf(v.cuts)}</td>
      <td class="num kc-vbar"><b>${hf(v.mean_h)}</b><span><i style="width:${(v.mean_h || 0) / mxV * 100}%;background:${(v.mean_h || 0) > sla ? '#DC2626' : '#16A34A'}"></i></span></td>
      <td class="num"><span class="kc-chip sm ${v.sla_pct == null || O.total.sla_pct == null ? '' : v.sla_pct > O.total.sla_pct + 1 ? 'b' : v.sla_pct < O.total.sla_pct - 1 ? 'g' : ''}" title="Central: ${O.total.sla_pct}%">${v.sla_pct == null ? '–' : v.sla_pct.toFixed(0) + '%'}</span></td><td class="num">${nf(v.out_site_h)}</td></tr>`).join('');
  function ofcHtml(O) {
    const sla = O.sla_h, P = span(O.by_type.FTTS || []);
    return `${sec('ofc', P + ' 2026 · SLA ' + sla + ' h · mean restoration')}
      <section class="grid">
        <article class="card c7"><div class="head"><div><h2>OFC cuts per month by link type · ${P} 2026</h2></div><span class="badge">${nf(O.total.cuts)} cuts</span></div><div class="chart" id="kc-ofc-mon"></div></article>
        <article class="card c5"><div class="head"><div><h2>Root cause of OFC cuts · % of cuts</h2></div><span class="badge">${P} 2026</span></div><div class="chart" id="kc-ofc-rca"></div></article>
      </section>${O.out_min_type ? `
      <section class="grid">
        <article class="card c12"><div class="head"><div><h2>OFC outage minutes per month by link type · ${P} 2026</h2></div><span class="badge">${MON[(O.out_min_type.FTTS || []).length - 1]}-26 · ${kmin(d3.sum(LT, t => (O.out_min_type[t[0]] || []).slice(-1)[0] || 0))} min</span></div><div class="chart" id="kc-ofc-min"></div></article>
      </section>` : ''}${O.sub_type ? `
      <section class="grid">
        <article class="card c12"><div class="head"><div><h2>Sub-region ranking · OFC outage minutes by link type · ${MON[(O.out_min_type.FTTS || []).length - 1]}-26</h2></div><span class="badge">MoM ${MON[(O.out_min_type.FTTS || []).length - 2]} → ${MON[(O.out_min_type.FTTS || []).length - 1]}</span></div><div class="chart" id="kc-ofc-subrank"></div></article>
      </section>` : ''}${O.tod && O.tod.length ? `
      <section class="grid">
        <article class="card c12"><div class="head"><div><h2 id="kc-tod-h">At what time of day fiber cuts happen</h2></div><span class="badge" id="kc-tod-peak"></span></div>
          <div class="xtool" id="kc-tod-mon"></div>
          <div class="kc-parts" id="kc-tod-parts"></div>
          <div class="chart" id="kc-tod-hour"></div>
          <div class="kc-tod-sub">By day of week</div>
          <div class="chart" id="kc-tod-wd"></div></article>
      </section>` : ''}`;
  }
  function ofcTables(O) {
    const sla = O.sla_h, P = span(O.by_type.FTTS || []);
    const mix = r => `<span class="kc-mix">${LT.map(t => `<i style="width:${r.cuts ? r[t[1]] / r.cuts * 100 : 0}%;background:${t[2]}"></i>`).join('')}</span>`;
    const subRow = (r, tot) => `<tr${tot ? ' class="kc-tot"' : ''}><td>${tot ? '<b>Central</b>' : `<span class="kc-dot" style="background:${subColor(r.sub, 0)}"></span><b>${esc(r.sub)}</b>`}</td>
      <td class="num"><b>${nf(r.cuts)}</b>${mix(r)}</td>${LT.map(t => `<td class="num">${nf(r[t[1]])}<span class="cellsub">${r.cuts ? Math.round(r[t[1]] / r.cuts * 100) : 0}%</span></td>`).join('')}
      <td class="num"><b>${nf(r.sla)}</b><span class="cellsub">${r.sla_pct == null ? '–' : r.sla_pct.toFixed(0) + '%'} of cuts</span></td>
      <td class="num"><b>${hf(r.mean_h)}</b></td><td class="num"><b>${nf(r.out_sites)}</b><span class="cellsub">${nf(r.out_site_h)} site-h</span></td></tr>`;
    const subs = [...O.subs].sort((a, b) => a.sub.localeCompare(b.sub));
    const mxV = d3.max(O.vendors, v => v.mean_h) || 1;
    const vend = VEND_ROWS(O, sla, mxV);
    return `${sec('ofct', P + ' 2026 · SLA ' + sla + ' h')}
      <section class="grid">
        <article class="card c12"><div class="head"><div><h2>Sub-region view · where cuts happen and their impact · ${P} 2026</h2></div><span class="badge">SLA ${sla} h</span></div>
          <div class="kc-full"><table class="tbl kc-ofctbl"><thead><tr><th>Sub-region</th><th class="num">OFC cuts</th><th class="num">FTTS</th><th class="num">Metro</th><th class="num">LH</th><th class="num">SLA breached<span class="cellsub">over ${sla} h</span></th><th class="num">Mean h<span class="cellsub">restoration</span></th><th class="num">Outage sites</th></tr></thead>
          <tbody>${subs.map(r => subRow(r)).join('')}${subRow(O.total, true)}</tbody></table></div></article>
      </section>
      <section class="grid">
        <article class="card c5"><div class="head"><div><h2>Restoration by vendor · OFC cuts · ${P} 2026</h2></div><span class="badge">mean h</span></div>
          <div class="kc-full"><table class="tbl kc-vtbl"><thead><tr><th>Vendor</th><th class="num">Cuts</th><th class="num">Mean restoration</th><th class="num">SLA breached</th><th class="num">Outage site-h</th></tr></thead><tbody>${vend}</tbody></table></div></article>
        <article class="card c7"><div class="head"><div><h2>Focus grids · ${P} 2026</h2></div><span class="badge">top 12 by cuts</span></div>
          <div class="kc-full"><table class="tbl kc-ftbl" id="kc-focus"></table></div></article>
      </section>`;
  }
  /* Oct (blue) and Nov (green) bands behind monthly bars, label above the plot */
  function octNov(g, x, MO, h) {
    [['Oct', '#2563EB'], ['Nov', '#12A15F']].forEach(([m, c]) => { const i = MO.indexOf(m); if (i < 0) return;
      const pad = x.step() * x.paddingInner() / 2;
      g.append('rect').attr('x', x(i) - pad).attr('width', x.bandwidth() + pad * 2).attr('y', -18).attr('height', h + 18).attr('rx', 6).attr('fill', c).attr('opacity', 0.1);
      g.append('text').attr('x', x(i) + x.bandwidth() / 2).attr('y', -6).attr('text-anchor', 'middle').style('fill', c).style('font', '800 12px var(--font)').text(m); });
  }
  const kmin = v => (v == null ? '–' : v >= 1e6 ? (v / 1e6).toFixed(2) + 'M' : v >= 1e3 ? (v / 1e3).toFixed(1) + 'k' : Math.round(v).toLocaleString('en-US'));
  /* outage minutes (register Duration of OFC cuts) per month, stacked by link type */
  function drawOfcMin(C, O) {
    const OM = O.out_min_type, TT = O.timed_type || {};
    if (!OM || !document.getElementById('kc-ofc-min')) return;
    const MO = MON.slice(0, (OM.FTTS || []).length);
    const li = MO.length - 1, LM = MO[li], allL = d3.sum(LT, t => (OM[t[0]] || [])[li] || 0) || 1;   /* legend and badge: the latest month (Nov) */
    C.withLegend('#kc-ofc-min', LT.map(t => ({ key: t[0], label: `${t[0]} · ${LM}-26 ${kmin(OM[t[0]][li])} min · ${(OM[t[0]][li] / allL * 100).toFixed(1)}%`, color: t[2] })), hd => C.chart('#kc-ofc-min', { h: 320, m: { t: 44, r: 10, b: 28, l: 52 } }, (g, w, h) => {
      const on = LT.filter(t => !hd.has(t[0])), tot = MO.map((_, i) => d3.sum(on, t => OM[t[0]][i] || 0));
      const x = d3.scaleBand().domain(d3.range(MO.length)).range([0, w]).padding(0.3);
      const y = d3.scaleLinear().domain([0, (d3.max(tot) || 1) * 1.12]).nice().range([h, 0]);
      octNov(g, x, MO, h);
      y.ticks(4).forEach(t => { g.append('line').attr('x1', 0).attr('x2', w).attr('y1', y(t)).attr('y2', y(t)).style('stroke', 'var(--line)').attr('stroke-dasharray', '2 5');
        g.append('text').attr('x', -8).attr('y', y(t) + 4).attr('text-anchor', 'end').style('fill', AX).style('font', '600 12px var(--font)').text(t >= 1e3 ? d3.format(',')(t / 1e3) + 'k' : t); });
      const per = (t, i) => { const n = (TT[t] || [])[i]; return n ? Math.round(OM[t][i] / n) : null; };
      MO.forEach((m, i) => {
        let acc = 0;
        on.forEach(t => { const v = OM[t[0]][i] || 0, y0 = y(acc), y1 = y(acc + v); acc += v;
          g.append('rect').attr('x', x(i)).attr('width', x.bandwidth()).attr('y', y1).attr('height', Math.max(0, y0 - y1)).attr('fill', t[2]).style('stroke', 'var(--card)').style('stroke-width', 1.5)
            .on('mousemove', ev => C.tip.show(`<b>${m}-26 · outage minutes</b>` + on.map(q => C.row(q[2], `${q[0]}: <b>${nf(OM[q[0]][i])}</b> min · ${nf(O.by_type[q[0]][i])} cuts${per(q[0], i) == null ? '' : ` · ${nf(per(q[0], i))} min/cut`}`)).join('') + C.row('#64748B', `Total: <b>${nf(tot[i])}</b> min`), ev)).on('mouseleave', C.tip.hide);
          if (y0 - y1 > 16) g.append('text').attr('x', x(i) + x.bandwidth() / 2).attr('y', (y0 + y1) / 2 + 4).attr('text-anchor', 'middle').attr('pointer-events', 'none').style('fill', '#fff').style('font', '700 11px var(--font)').text(kmin(v));
        });
        g.append('text').attr('x', x(i) + x.bandwidth() / 2).attr('y', y(tot[i]) - 7).attr('text-anchor', 'middle').style('fill', 'var(--ink)').style('font', '800 12px var(--font)').text(kmin(tot[i]));
        g.append('text').attr('x', x(i) + x.bandwidth() / 2).attr('y', h + 19).attr('text-anchor', 'middle').style('fill', AX).style('font', '600 12px var(--font)').text(m);
      });
    }));
  }
  /* OFC cuts by time of day ('Fiber Break Time'): day parts, hour curve, weekday bars; one month or Jan..latest */
  function drawOfcTod(C, O) {
    const TD = O.tod; if (!TD || !TD.length || !document.getElementById('kc-tod-hour')) return;
    const FC = '#EA580C', LITE = '#FDBA8C', WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], pad2 = h => String(h).padStart(2, '0');
    const PARTS = [{ n: 'Night', r: '00–06', a: 0, b: 6, c: '#5B6BD6' }, { n: 'Morning', r: '06–12', a: 6, b: 12, c: '#FFB020' },
      { n: 'Afternoon', r: '12–18', a: 12, b: 18, c: '#EA580C' }, { n: 'Evening', r: '18–24', a: 18, b: 24, c: '#7B61FF' }];
    const last = TD.length - 1, monEl = document.getElementById('kc-tod-mon');
    let sel = last;
    const paint = () => {
      monEl.innerHTML = `<button type="button" class="vchip${sel === 'all' ? ' on' : ''}" data-m="all">Jan–${MON[last]}</button>`
        + TD.map((_, i) => `<button type="button" class="vchip${sel === i ? ' on' : ''}" data-m="${i}">${MON[i]}</button>`).join('');
      const mats = sel === 'all' ? TD : [TD[sel]];
      const byHour = d3.range(24).map(h => d3.sum(mats, m => d3.sum(m, r => r[h])));
      const byDay = d3.range(7).map(w => d3.sum(mats, m => d3.sum(m[w])));
      const allN = d3.sum(byHour) || 1, peakH = d3.maxIndex(byHour), topD = d3.maxIndex(byDay);
      document.getElementById('kc-tod-h').textContent = `At what time of day fiber cuts happen · ${sel === 'all' ? `Jan–${MON[last]}` : MON[sel]} 2026`;
      document.getElementById('kc-tod-peak').textContent = `Peak ${pad2(peakH)}:00`;
      PARTS.forEach(p => { p.v = d3.sum(byHour.slice(p.a, p.b)); });
      const topP = d3.maxIndex(PARTS, p => p.v);
      document.getElementById('kc-tod-parts').innerHTML = PARTS.map((p, i) => `<div class="kc-part${i === topP ? ' top' : ''}" style="--c:${p.c}"><b>${Math.round(p.v / allN * 100)}%</b><span>${p.n}</span><small>${p.r} · ${nf(p.v)} cuts</small><i style="width:${p.v / (PARTS[topP].v || 1) * 100}%"></i></div>`).join('');
      C.chart('#kc-tod-hour', { h: 220, m: { t: 26, r: 10, b: 28, l: 42 } }, (g, w, h) => {
        const x = d3.scaleLinear().domain([0, 23]).range([0, w]);
        const y = d3.scaleLinear().domain([0, (d3.max(byHour) || 1) * 1.18]).nice().range([h, 0]);
        PARTS.forEach(p => {
          g.append('rect').attr('x', x(p.a)).attr('width', x(Math.min(p.b, 23)) - x(p.a)).attr('height', h).attr('fill', p.c).attr('opacity', 0.07);
          g.append('text').attr('x', x(p.a) + 6).attr('y', -9).style('fill', p.c).style('font', '700 13px var(--font)').text(p.n);
        });
        y.ticks(4).forEach(t => { g.append('line').attr('x1', 0).attr('x2', w).attr('y1', y(t)).attr('y2', y(t)).style('stroke', 'var(--line)');
          g.append('text').attr('x', -8).attr('y', y(t) + 4).attr('text-anchor', 'end').style('fill', AX).style('font', '600 12px var(--font)').text(nf(t)); });
        d3.range(0, 24, 3).forEach(t => g.append('text').attr('x', x(t)).attr('y', h + 20).attr('text-anchor', 'middle').style('fill', AX).style('font', '600 12px var(--font)').text(pad2(t) + ':00'));
        g.append('path').attr('d', d3.area().x((d, i) => x(i)).y0(h).y1(d => y(d)).curve(d3.curveMonotoneX)(byHour)).attr('fill', FC).attr('opacity', 0.16);
        g.append('path').attr('d', d3.line().x((d, i) => x(i)).y(d => y(d)).curve(d3.curveMonotoneX)(byHour)).attr('fill', 'none').attr('stroke', FC).attr('stroke-width', 3.2).attr('stroke-linecap', 'round');
        g.append('circle').attr('cx', x(peakH)).attr('cy', y(byHour[peakH])).attr('r', 6).attr('fill', '#fff').attr('stroke', FC).attr('stroke-width', 3);
        g.append('text').attr('x', x(peakH)).attr('y', y(byHour[peakH]) - 12).attr('text-anchor', 'middle').style('fill', FC).style('font', '800 13px var(--font)').text(nf(byHour[peakH]));
        const guide = g.append('line').attr('y1', 0).attr('y2', h).style('stroke', 'var(--ink)').attr('stroke-dasharray', '3 4').attr('opacity', 0);
        g.append('g').selectAll('rect').data(d3.range(24)).join('rect').attr('x', i => x(i) - x(1) / 2).attr('width', x(1)).attr('height', h).attr('fill', 'transparent')
          .on('mousemove', (ev, i) => { guide.attr('x1', x(i)).attr('x2', x(i)).attr('opacity', 0.3); C.tip.show(`<b>${pad2(i)}:00 – ${pad2(i)}:59</b><br>${nf(byHour[i])} OFC cuts · ${(byHour[i] / allN * 100).toFixed(1)}%`, ev); })
          .on('mouseleave', () => { guide.attr('opacity', 0); C.tip.hide(); });
      });
      C.chart('#kc-tod-wd', { h: 190, m: { t: 10, r: 10, b: 28, l: 42 } }, (g, w, h) => {
        const x = d3.scaleBand().domain(d3.range(7)).range([0, w]).padding(0.28);
        const y = d3.scaleLinear().domain([0, (d3.max(byDay) || 1) * 1.1]).nice().range([h, 0]);
        y.ticks(3).forEach(t => { g.append('line').attr('x1', 0).attr('x2', w).attr('y1', y(t)).attr('y2', y(t)).style('stroke', 'var(--line)');
          g.append('text').attr('x', -8).attr('y', y(t) + 4).attr('text-anchor', 'end').style('fill', AX).style('font', '600 12px var(--font)').text(nf(t)); });
        byDay.forEach((v, i) => {
          const col = i === topD ? FC : LITE;
          g.append('rect').attr('x', x(i)).attr('width', x.bandwidth()).attr('y', y(v)).attr('height', h - y(v)).attr('rx', 6).attr('fill', col)
            .on('mousemove', ev => C.tip.show(`<b>${WD[i]}</b><br>${nf(v)} OFC cuts · ${(v / allN * 100).toFixed(1)}%`, ev)).on('mouseleave', C.tip.hide);
          g.append('text').attr('x', x(i) + x.bandwidth() / 2).attr('y', h - y(v) >= 26 ? y(v) + 18 : y(v) - 6).attr('text-anchor', 'middle').attr('pointer-events', 'none')
            .style('fill', i === topD && h - y(v) >= 26 ? '#fff' : 'var(--ink)').style('font', '800 13px var(--font)').text(nf(v));
          g.append('text').attr('x', x(i) + x.bandwidth() / 2).attr('y', h + 20).attr('text-anchor', 'middle').style('fill', AX).style('font', '600 13px var(--font)').text(WD[i]);
        });
      });
    };
    monEl.onclick = e => { const b = e.target.closest('button'); if (!b) return; sel = b.dataset.m === 'all' ? 'all' : +b.dataset.m; paint(); };
    paint();
  }
  /* sub-regions ranked by outage minutes in the latest month, stacked by link type; MoM vs the month before */
  function drawOfcSubRank(C, O) {
    const ST = O.sub_type; if (!ST || !document.getElementById('kc-ofc-subrank')) return;
    const li = (O.out_min_type.FTTS || []).length - 1, LM = MON[li], PM = MON[li - 1];
    const subs = Object.keys(ST).sort();
    C.withLegend('#kc-ofc-subrank', LT.map(t => ({ key: t[0], label: t[0], color: t[2] })), hd => {
      const on = LT.filter(t => !hd.has(t[0]));
      const R = subs.map((sb, k) => { const v = on.map(t => ST[sb][t[0]].min[li] || 0), c = on.map(t => ST[sb][t[0]].cuts[li] || 0);
        return { sb, k, v, c, tot: d3.sum(v), cuts: d3.sum(c), prev: d3.sum(on, t => ST[sb][t[0]].min[li - 1] || 0) }; }).sort((a, b) => b.tot - a.tot);
      const mx = d3.max(R, r => r.tot) || 1;
      C.chart('#kc-ofc-subrank', { h: R.length * 50 + 10, m: { t: 4, r: 230, b: 6, l: 140 } }, (g, w, h) => {
        const y = d3.scaleBand().domain(d3.range(R.length)).range([0, h]).padding(0.24), x = d3.scaleLinear().domain([0, mx]).range([0, w]);
        R.forEach((r, i) => {
          const yy = y(i), bh = y.bandwidth(), cy = yy + bh / 2;
          g.append('circle').attr('cx', -126).attr('cy', cy).attr('r', 12).attr('fill', i === 0 ? '#DC2626' : i < 3 ? '#F97316' : '#94A3B8');
          g.append('text').attr('x', -126).attr('y', cy + 4.5).attr('text-anchor', 'middle').style('fill', '#fff').style('font', '800 12.5px var(--font)').text(i + 1);
          g.append('text').attr('x', -104).attr('y', cy + 5).style('fill', subColor(r.sb, r.k)).style('font', '800 14.5px var(--font)').text(r.sb);
          g.append('rect').attr('x', 0).attr('y', yy).attr('width', w).attr('height', bh).attr('rx', 6).style('fill', 'var(--line)').attr('opacity', 0.35);
          let acc = 0;
          on.forEach((t, j) => { const v = r.v[j]; if (!v) return;
            const x0 = x(acc), ww = Math.max(2, x(acc + v) - x0); acc += v;
            g.append('rect').attr('x', x0).attr('y', yy).attr('width', ww).attr('height', bh).attr('fill', t[2]).style('stroke', 'var(--card)').style('stroke-width', 1.5)
              .on('mousemove', ev => C.tip.show(`<b>${esc(r.sb)} · ${LM}-26</b>` + on.map((q, n) => C.row(q[2], `${q[0]}: <b>${nf(r.v[n])}</b> min · ${nf(r.c[n])} cuts${r.c[n] ? ` · ${nf(r.v[n] / r.c[n])} min/cut` : ''}`)).join('')
                + C.row('#64748B', `Total: <b>${nf(r.tot)}</b> min · ${(r.tot / (d3.sum(R, q => q.tot) || 1) * 100).toFixed(1)}% of Central`) + C.row('#64748B', `${PM}-26: ${nf(r.prev)} min`), ev)).on('mouseleave', C.tip.hide);
            if (ww >= 46) g.append('text').attr('x', x0 + ww / 2).attr('y', cy + 4.5).attr('text-anchor', 'middle').attr('pointer-events', 'none').style('fill', '#fff').style('font', '800 12px var(--font)').text(kmin(v));
          });
          const tx = x(r.tot) + 10;
          const T = g.append('text').attr('x', tx).attr('y', cy + 5).style('fill', 'var(--ink)').style('font', '800 14px var(--font)').text(kmin(r.tot) + ' min');
          T.append('tspan').attr('dx', 6).style('fill', AX).style('font', '600 12px var(--font)').text(`${nf(r.cuts)} cuts`);
          const d = r.prev ? (r.tot - r.prev) / r.prev * 100 : null, col = d == null || Math.abs(d) < 0.05 ? '#64748B' : d < 0 ? '#16A34A' : '#DC2626';
          if (d != null) {
            const lx = w + 150;
            g.append('rect').attr('x', lx).attr('y', cy - 11).attr('width', 74).attr('height', 22).attr('rx', 11).attr('fill', col).attr('opacity', 0.13);
            g.append('text').attr('x', lx + 37).attr('y', cy + 4.5).attr('text-anchor', 'middle').style('fill', col).style('font', '800 12px var(--font)')
              .text(`${Math.abs(d) < 0.05 ? '◆' : d < 0 ? '▼' : '▲'} ${Math.abs(d).toFixed(1)}%`).append('title').text(`${PM}-26 ${nf(r.prev)} → ${LM}-26 ${nf(r.tot)} min`);
          }
        });
      });
    });
  }
  function drawOfc(C, X, O) {
    drawOfcMin(C, O);
    drawOfcSubRank(C, O);
    drawOfcTod(C, O);
    // monthly stacked bars by link type
    C.withLegend('#kc-ofc-mon', LT.map(t => ({ key: t[0], label: t[0], color: t[2] })), hd => C.chart('#kc-ofc-mon', { h: 300, m: { t: 44, r: 10, b: 28, l: 44 } }, (g, w, h) => {
      const MO = MON.slice(0, (O.by_type.FTTS || []).length || 10);
      const on = LT.filter(t => !hd.has(t[0])), tot = MO.map((_, i) => d3.sum(on, t => O.by_type[t[0]][i] || 0));
      const x = d3.scaleBand().domain(d3.range(MO.length)).range([0, w]).padding(0.3);
      const y = d3.scaleLinear().domain([0, (d3.max(tot) || 1) * 1.12]).nice().range([h, 0]);
      octNov(g, x, MO, h);
      y.ticks(4).forEach(t => { g.append('line').attr('x1', 0).attr('x2', w).attr('y1', y(t)).attr('y2', y(t)).style('stroke', 'var(--line)').attr('stroke-dasharray', '2 5');
        g.append('text').attr('x', -8).attr('y', y(t) + 4).attr('text-anchor', 'end').style('fill', AX).style('font', '600 12px var(--font)').text(nf(t)); });
      MO.forEach((m, i) => {
        let acc = 0;
        on.forEach(t => { const v = O.by_type[t[0]][i] || 0, y0 = y(acc), y1 = y(acc + v); acc += v;
          g.append('rect').attr('x', x(i)).attr('width', x.bandwidth()).attr('y', y1).attr('height', Math.max(0, y0 - y1)).attr('fill', t[2]).style('stroke', 'var(--card)').style('stroke-width', 1.5)
            .on('mousemove', ev => C.tip.show(`<b>${m}-26</b>` + on.map(q => C.row(q[2], `${q[0]}: <b>${nf(O.by_type[q[0]][i])}</b>`)).join('') + C.row('#64748B', `Total: <b>${nf(tot[i])}</b>`), ev)).on('mouseleave', C.tip.hide);
          if (y0 - y1 > 16) g.append('text').attr('x', x(i) + x.bandwidth() / 2).attr('y', (y0 + y1) / 2 + 4).attr('text-anchor', 'middle').attr('pointer-events', 'none').style('fill', '#fff').style('font', '700 11px var(--font)').text(nf(v));
        });
        g.append('text').attr('x', x(i) + x.bandwidth() / 2).attr('y', y(tot[i]) - 7).attr('text-anchor', 'middle').style('fill', 'var(--ink)').style('font', '800 12px var(--font)').text(nf(tot[i]));
        g.append('text').attr('x', x(i) + x.bandwidth() / 2).attr('y', h + 19).attr('text-anchor', 'middle').style('fill', AX).style('font', '600 12px var(--font)').text(m);
      });
    }));
    // root cause bars
    const RC = O.causes.filter(c => c.n > 0);
    C.chart('#kc-ofc-rca', { h: RC.length * 38 + 12, m: { t: 4, r: 150, b: 4, l: 196 } }, (g, w, h) => {
      const y = d3.scaleBand().domain(d3.range(RC.length)).range([0, h]).padding(0.25);
      const x = d3.scaleLinear().domain([0, d3.max(RC, c => c.pct) || 1]).range([0, w]);
      RC.forEach((c, i) => {
        const col = c.cause === 'Other' ? '#94A3B8' : '#EA580C';
        g.append('text').attr('x', -10).attr('y', y(i) + y.bandwidth() / 2 + 5).attr('text-anchor', 'end').style('fill', 'var(--ink)').style('font', '700 15px var(--font)').text(c.cause);
        g.append('rect').attr('x', 0).attr('y', y(i)).attr('height', y.bandwidth()).attr('width', Math.max(2, x(c.pct))).attr('rx', 5).attr('fill', col).attr('opacity', i < 3 ? 1 : 0.75)
          .on('mousemove', ev => C.tip.show(`<b>${esc(c.cause)}</b>` + C.row(col, `${nf(c.n)} cuts · <b>${c.pct.toFixed(1)}%</b>`) + C.row('#64748B', `Mean restoration: <b>${hf(c.mean_h)}</b>`), ev)).on('mouseleave', C.tip.hide);
        g.append('text').attr('x', x(c.pct) + 7).attr('y', y(i) + y.bandwidth() / 2 + 5).style('fill', 'var(--ink)').style('font', '800 15px var(--font)').text(c.pct.toFixed(1) + '%')
          .append('tspan').attr('dx', 7).style('fill', AX).style('font', '600 13px var(--font)').text(`${nf(c.n)} · ${hf(c.mean_h)}`);
      });
    });
    // focus grids: cuts, FTTS sites with 10+ cuts, outage site-hours, YTD availability, complaints per 100 sites, lens
    const GL = Object.fromEntries(X.grids.map(g => [g.grid, g]));
    const G = O.grids.slice(0, 12);
    const q75 = (k) => { const v = O.grids.map(g => g[k]).filter(x => x > 0).sort((a, b) => a - b); return v.length ? v[Math.floor(v.length * 0.75)] : Infinity; };
    const tOut = q75('out_site_h'), tFt = q75('ftts10');
    document.getElementById('kc-focus').innerHTML = '<thead><tr><th>Grid</th><th class="num">Cuts</th><th class="num">FTTS sites<span class="cellsub">10+ cuts</span></th><th class="num">Outage<span class="cellsub">site-h</span></th><th class="num">YTD avail</th><th class="num">CRR complaints<span class="cellsub">/100 sites</span></th><th>Lens</th></tr></thead><tbody>'
      + G.map(r => { const x = GL[r.grid], av = x ? mean(x.avl.s26) : null, cp = x && x.sites ? d3.sum(x.cp.s26 || []) / x.sites * 100 : null;
        const tags = [r.out_site_h >= tOut ? '<span class="kc-tag" style="--c:#DC2626">Outage</span>' : '', r.ftts10 >= tFt ? '<span class="kc-tag" style="--c:#EA580C">FTTS</span>' : ''].join(' ');
        return `<tr><td><b>${esc(r.grid)}</b><span class="cellsub">${esc(x ? x.sub : '')}</span></td><td class="num"><b>${nf(r.cuts)}</b></td><td class="num">${nf(r.ftts10)}</td><td class="num">${nf(r.out_site_h)}</td>
          <td class="num">${av == null ? '–' : av.toFixed(2) + '%'}</td><td class="num">${cp == null ? '–' : cp.toFixed(0)}</td><td>${tags || '<span class="kc-mut">–</span>'}</td></tr>`; }).join('') + '</tbody>';
  }

  /* ---------- 2 · scorecard table ---------- */
  function scorecard(S, X) {
    const cell = c => `<td class="num"><span class="kc-chip ${cls(c)}">${c ? c.txt : 'n/a'}</span></td>`;
    const dash = '<td class="num kc-mut">–</td>';
    return '<thead><tr><th>KPI</th><th class="num">Q3-26 avg</th><th class="num">Oct-26</th><th class="num">Nov-26</th><th class="num">Q3 → Oct</th><th class="num">Q3 → Nov</th><th class="num">YoY · Oct</th><th class="num">YoY · Nov</th><th>Trend · 2026</th></tr></thead><tbody>' +
      DEF.map(K => { const s = S[K.k], nv = s.nv != null;
        return `<tr><td><span class="kc-dot" style="background:${K.color}"></span><b>${K.n}</b><span class="cellsub">${s.span}</span></td>
          <td class="num">${fu(K, s.q3)}</td><td class="num"><b>${fu(K, s.oct)}</b></td>${nv ? `<td class="num"><b>${fu(K, s.nv)}</b></td>` : dash}${cell(s.q3c)}${nv ? cell(s.q3v) : dash}${cell(s.yoy)}${nv ? cell(s.yoyV) : dash}<td class="kc-trend">${spark(trim(X.cen[K.k].s26), K.color, 160, 30)}</td></tr>`; }).join('') + '</tbody>';
  }

  /* ---------- 3 · link charts: bars = one KPI, line = the KPI it is linked to ---------- */
  function dual(C, sel, o) {
    const n = o.labels.length;
    const exs = o.extra ? [].concat(o.extra) : [];
    C.chart(sel, { h: (o.h || 260) + exs.length * 27, m: { t: 30, r: 50, b: 28 + exs.length * 27 + (exs.length ? 4 : 0), l: 50 } }, (g, w, h, svg, anim) => {
      const x = d3.scaleBand().domain(d3.range(n)).range([0, w]).padding(0.32);
      const bv = o.bars.filter(v => v != null), lv = o.line.filter(v => v != null);
      const bLo = o.barsAuto ? d3.min(bv) * 0.8 : 0;
      const yb = d3.scaleLinear().domain([bLo, (d3.max(bv) || 1) * 1.14]).nice().range([h, 0]);
      const le = d3.extent(lv), pad = (le[1] - le[0]) * 0.35 || 0.5;
      const yl = d3.scaleLinear().domain([le[0] - pad, le[1] + pad]).nice().range([h, 0]);
      const half = (x.step() - x.bandwidth()) / 2;
      if (n >= 10) {
        g.append('rect').attr('x', x(6) - half).attr('width', x.step() * 3).attr('y', -22).attr('height', h + 22).attr('rx', 8).style('fill', 'var(--line)').attr('opacity', 0.55);
        g.append('text').attr('x', x(6) - half + x.step() * 1.5).attr('y', -9).attr('text-anchor', 'middle').style('fill', AX).style('font', '700 12px var(--font)').text('Q3');
      }
      if (n >= 11) {   /* Q4 = Oct + Nov */
        g.append('rect').attr('x', x(9) - half).attr('width', x.step() * 2).attr('y', -22).attr('height', h + 22).attr('rx', 8).style('fill', '#0E7490').attr('opacity', 0.1);
        g.append('text').attr('x', x(9) - half + x.step()).attr('y', -9).attr('text-anchor', 'middle').style('fill', '#0E7490').style('font', '700 12px var(--font)').text(n >= 12 ? 'Q4' : 'Q4 Oct–Nov');
      }
      yb.ticks(4).forEach(t => {
        g.append('line').attr('x1', 0).attr('x2', w).attr('y1', yb(t)).attr('y2', yb(t)).style('stroke', 'var(--line)').attr('stroke-dasharray', '2 5');
        g.append('text').attr('x', -8).attr('y', yb(t) + 4).attr('text-anchor', 'end').style('fill', o.barColor).attr('font-size', 12.5).text(o.barTick ? o.barTick(t) : t);
      });
      yl.ticks(4).forEach(t => g.append('text').attr('x', w + 8).attr('y', yl(t) + 4).style('fill', o.lineColor).attr('font-size', 12.5).text(o.lineTick ? o.lineTick(t) : t));
      o.labels.forEach((l, i) => g.append('text').attr('x', x(i) + x.bandwidth() / 2).attr('y', h + 19).attr('text-anchor', 'middle').style('fill', AX).style('font', `${i === n - 1 ? 800 : 500} 13px var(--font)`).text(l));
      exs.forEach((ex, r) => {
        const y0 = h + 32 + r * 27;
        g.append('text').attr('x', -8).attr('y', y0 + 14).attr('text-anchor', 'end').style('fill', ex.color).style('font', '800 11px var(--font)').text(ex.short || ex.name);
        ex.vals.forEach((v, i) => {
          const cx = x(i) + x.bandwidth() / 2, last = i === n - 1;
          g.append('rect').attr('x', cx - x.step() / 2 + 2).attr('width', x.step() - 4).attr('y', y0).attr('height', 21).attr('rx', 6)
            .attr('fill', ex.color).attr('opacity', last ? 0.26 : 0.12);
          g.append('text').attr('x', cx).attr('y', y0 + 14.5).attr('text-anchor', 'middle').style('fill', ex.color).style('font', `${last ? 800 : 700} 11.5px var(--font)`).text(ex.fmt(v));
        });
      });
      g.selectAll(null).data(o.bars.map((v, i) => ({ v, i }))).join('rect').attr('x', d => x(d.i)).attr('width', x.bandwidth()).attr('rx', 4)
        .attr('fill', o.barColor).attr('opacity', d => (d.i === n - 1 || (n >= 11 && d.i === n - 2) ? 1 : 0.5))
        .attr('y', anim ? h : d => (d.v == null ? h : yb(d.v))).attr('height', anim ? 0 : d => (d.v == null ? 0 : h - yb(d.v)))
        .call(r => { if (anim) r.transition().delay(d => 120 + d.i * 45).duration(600).ease(d3.easeCubicOut).attr('y', d => (d.v == null ? h : yb(d.v))).attr('height', d => (d.v == null ? 0 : h - yb(d.v))); });
      if (window.__vals !== false) g.selectAll(null).data(o.bars.map((v, i) => ({ v, i }))).join('text').attr('x', d => x(d.i) + x.bandwidth() / 2).attr('y', d => (d.v == null ? h : yb(d.v)) - 5)
        .attr('text-anchor', 'middle').style('fill', 'var(--ink)').attr('opacity', d => (d.i === n - 1 ? 1 : 0.65)).style('font', d => `${d.i === n - 1 ? 800 : 600} 11.5px var(--font)`).text(d => (d.v == null ? '' : (o.barLbl || o.barFmt)(d.v)));
      const pts = o.line.map((v, i) => ({ v, i })).filter(d => d.v != null);
      const line = d3.line().x(d => x(d.i) + x.bandwidth() / 2).y(d => yl(d.v)).curve(d3.curveMonotoneX);
      const p = g.append('path').attr('d', line(pts)).attr('fill', 'none').attr('stroke', o.lineColor).attr('stroke-width', 2.8).attr('stroke-linecap', 'round');
      if (anim) { const Lp = p.node().getTotalLength(); p.attr('stroke-dasharray', `${Lp} ${Lp}`).attr('stroke-dashoffset', Lp).transition().delay(250).duration(900).attr('stroke-dashoffset', 0); }
      g.selectAll(null).data(pts).join('circle').attr('cx', d => x(d.i) + x.bandwidth() / 2).attr('cy', d => yl(d.v)).attr('r', d => (d.i === n - 1 ? 5.5 : 3.2))
        .attr('fill', o.lineColor).style('stroke', 'var(--card)').style('stroke-width', 1.6);
      const last = pts[pts.length - 1];
      if (last) g.append('text').attr('x', x(last.i) + x.bandwidth() / 2).attr('y', yl(last.v) - 14).attr('text-anchor', 'middle').style('fill', o.lineColor).style('paint-order', 'stroke').style('stroke', 'var(--card)').style('stroke-width', 3).style('font', '800 12.5px var(--font)').text(o.lineFmt(last.v));
      g.selectAll(null).data(d3.range(n)).join('rect').attr('x', i => x(i) - half).attr('width', x.step()).attr('y', -22).attr('height', h + 22).attr('fill', 'transparent')
        .on('mousemove', (ev, i) => {
          const late = i >= 9, pb = late ? mean(o.bars.slice(6, 9)) : null, pl = late ? mean(o.line.slice(6, 9)) : null;   /* Oct and Nov vs Q3 */
          const dd = (K, a, b) => { const c = late ? chg(K, a, b) : null; return c ? ` <span class="kc-tt ${cls(c)}">${c.txt} vs Q3</span>` : ''; };
          C.tip.show(`<b>${o.labels[i]}-26</b>${C.row(o.barColor, `${o.barName}: <b>${o.barFmt(o.bars[i])}</b>${dd(o.barK, pb, o.bars[i])}`)}${C.row(o.lineColor, `${o.lineName}: <b>${o.lineFmt(o.line[i])}</b>${dd(o.lineK, pl, o.line[i])}`)}${exs.map(ex => C.row(ex.color, `${ex.name}:${ex.tip ? `<b>${ex.tip(i)}</b>` : ` <b>${ex.fmt(ex.vals[i])}</b>`}`)).join('')}`, ev);
        })
        .on('mouseleave', C.tip.hide);
    });
  }

  /* ---------- 4 · Top 5 / Bottom 5 grids ---------- */
  /* level and Q3 change use the latest month with data for that KPI (Nov when it has Nov, else Oct) */
  const rankIx = (K, grids) => (grids.some(g => num((g[K.k].s26 || [])[10]) != null) ? 10 : 9);
  const RANK_MODES = [['level', 'level'], ['q3', 'Q3 → latest month']];
  function rankCard(K, grids) {
    const ix = rankIx(K, grids), LM = MON[ix];
    const val = g => { const s = g[K.k].s26 || []; const oct = num(s[ix]);
      if (st.rank === 'level') return oct;
      const base = q3(s);
      if (oct == null || base == null) return null;
      return K.k === 'avl' ? (base ? (oct - base) / base * 100 : null) : oct - base; };
    const rows = grids.map(g => ({ g, v: val(g), oct: num((g[K.k].s26 || [])[ix]), mom: chg(K, q3(g[K.k].s26), (g[K.k].s26 || [])[ix]) })).filter(r => r.v != null);
    const better = (a, b) => (K.lo ? a.v - b.v : b.v - a.v);
    const best = [...rows].sort(better).slice(0, 5), worst = [...rows].sort((a, b) => better(b, a)).slice(0, 5);
    const mx = d3.max(rows, r => Math.abs(r.v)) || 1;
    const lvl = st.rank === 'level';
    const li = (r, i, tone) => `<li><span class="kc-rk">${i + 1}</span><span class="kc-gn"><b>${esc(r.g.grid)}</b><small>${esc(r.g.sub)} · ${r.g.sites || '–'} sites</small></span>
        <span class="kc-bar"><i class="${tone}" style="width:${Math.max(4, Math.abs(r.v) / mx * 100)}%"></i></span>
        <span class="kc-v">${lvl ? fu(K, r.v) : absTxt(K, r.v)}</span>${lvl ? `<span class="kc-chip sm ${cls(r.mom)}" title="Q3-26 average vs ${LM}-26">${r.mom ? r.mom.txt : '–'}</span>` : `<span class="kc-mut">→ ${fu(K, r.oct)}</span>`}</li>`;
    const hb = lvl ? ['Top 5 · best', 'Bottom 5 · needs attention'] : ['Top 5 · most improved', 'Bottom 5 · most declined'];
    return `<article class="card c6 kc-rcard" style="--c:${K.color}"><div class="head"><div><h2>${K.n} · ${st.rank === 'level' ? `${LM}-26` : `Q3 avg → ${LM}-26`}</h2></div></div>
      <div class="kc-rank"><div><h4 class="g">${hb[0]}</h4><ol>${best.map((r, i) => li(r, i, 'g')).join('')}</ol></div>
      <div><h4 class="b">${hb[1]}</h4><ol>${worst.map((r, i) => li(r, i, 'b')).join('')}</ol></div></div></article>`;
  }

  /* ---------- 5 · grid driver check ---------- */
  const DRV = [
    ['ls', 'Load shedding', '#CA8A04'], ['fc', 'Fiber cuts', '#EA580C'], ['avl', 'Availability', '#2563EB'],
    ['oth', 'Non-network', '#8B5CF6'], ['ok', 'CRR complaints down', '#16A34A']
  ];
  function driverOf(r) {
    const up = (K, c) => c && c.good === false;
    if (!(r.cp && r.cp.good === false)) return 'ok';
    if (up(BY.avl, r.avl) && up(BY.ls, r.ls)) return 'ls';
    if (up(BY.avl, r.avl) && up(BY.fc, r.fc)) return 'fc';
    if (up(BY.avl, r.avl)) return 'avl';
    if (up(BY.fc, r.fc)) return 'fc';
    return 'oth';
  }
  /* latest month vs the month before (Nov vs Oct when every KPI has Nov, else Oct vs Q3 average) */
  function driverRows(grids) {
    const nov = grids.some(g => DEF.every(K => hasQ4(g[K.k].s26)));
    const rows = grids.map(g => {
      const r = { g };
      DEF.forEach(K => { const s = g[K.k].s26 || [];
        if (nov) { r[K.k] = chg(K, s[9], s[10]); r[K.k + 'v'] = num(s[10]); r[K.k + 'p'] = num(s[9]); }
        else { r[K.k] = q3c(K, s); r[K.k + 'v'] = num(s[9]); r[K.k + 'p'] = q3(s); } });
      r.drv = driverOf(r);
      return r;
    }).sort((a, b) => (b.cpv || 0) - (a.cpv || 0));
    rows.M = nov ? 'Nov' : 'Oct'; rows.P = nov ? 'Oct' : 'Q3 avg';
    return rows;
  }
  function driverTable(rows) {
    const shown = st.driver === 'all' ? rows : rows.filter(r => r.drv === st.driver);
    const td = (K, r) => `<td class="num"><b>${fu(K, r[K.k + 'v'])}</b><span class="kc-chip sm ${cls(r[K.k])}" title="${rows.P}-26 vs ${rows.M}-26">${r[K.k] ? r[K.k].txt : '–'}</span><span class="cellsub kc-nov">${rows.P} ${fu(K, r[K.k + 'p'])}</span></td>`;
    const D_ = Object.fromEntries(DRV.map(d => [d[0], d]));
    const sub = `<span class="cellsub">${rows.M}-26 · vs ${rows.P}</span>`;
    return `<thead><tr><th>#</th><th>Grid</th><th>Sub-region</th><th class="num">Sites</th><th class="num">Load shedding${sub}</th><th class="num">Availability${sub}</th><th class="num">Fiber cuts${sub}</th><th class="num">Complaints (CRR)${sub}</th><th>Likely driver of CRR complaints</th></tr></thead><tbody>` +
      (shown.length ? shown.map((r, i) => `<tr><td>${i + 1}</td><td class="cellname"><b>${esc(r.g.grid)}</b></td><td>${esc(r.g.sub)}</td><td class="num">${r.g.sites || '–'}</td>
        ${td(BY.ls, r)}${td(BY.avl, r)}${td(BY.fc, r)}${td(BY.cp, r)}<td><span class="kc-tag" style="--c:${D_[r.drv][2]}">${D_[r.drv][1]}</span></td></tr>`).join('')
        : '<tr><td colspan="9" class="kc-mut">No grids in this group.</td></tr>') + '</tbody>';
  }

  /* ---------- mount ---------- */
  function mount(C, D, view) {
    const X = build(D);
    if (!X) { view.innerHTML = '<div class="empty-note">KPI chain data is missing: needs grid_report/data/multiyear.json and the grid link data in cross.json.</div>'; return; }
    const S = Object.fromEntries(DEF.map(K => [K.k, stat(K, X.cen[K.k])]));
    const OPS = (D.ofc && D.ofc.ops && D.ofc.ops.subs) ? D.ofc.ops : null;
    const OUT = OPS && OPS.out_min_mon ? OPS.out_min_mon : null, OUTC = '#C026D3', SITES = OPS && OPS.out_mon, SITC = '#DB2777';
    const avgM = OUT ? Math.round(d3.mean(OUT)) : 0, avgS = SITES ? Math.round(d3.mean(SITES)) : 0;
    const HOT = D.complaints && D.complaints.hot && D.complaints.hot.sites ? D.complaints.hot : null;
    const HS = '#DB2777', HC = '#C026D3';
    C.kpis(cards(X));
    const DR = driverRows(X.grids);
    const cnt = Object.fromEntries(DRV.map(d => [d[0], DR.filter(r => r.drv === d[0]).length]));
    const improvedAv = X.grids.filter(g => { const c = q3c(BY.avl, g.avl.s26); return c && c.good; }).length;
    const fewerCp = X.grids.filter(g => { const c = q3c(BY.cp, g.cp.s26); return c && c.good; }).length;

    view.innerHTML = `
      <nav class="kc-nav" id="kc-nav" aria-label="Sections">${SECS.map(x => `<button type="button" data-kcgo="${x[0]}">${x[1]}</button>`).join('')}</nav>
      ${sec('chain', 'Central · Oct-26 vs Q3-26 avg · complaints &amp; fiber cuts Nov-26')}
      <section class="grid">
        <article class="card c12"><div class="head"><div><h2>KPI impact chain · how power, network, fiber and customers connect</h2></div><span class="badge">Central · Oct-26</span></div>
          <div class="kc-flow">
            <span class="kc-tier" style="grid-area:t1">1 · Cause</span><span class="kc-tier" style="grid-area:t2">2 · Network effect</span><span class="kc-tier" style="grid-area:t3">3 · Customer impact</span>
            ${node(BY.ls, S.ls, 'ls', X.cen.ls.s26)}${arrow('a1', 'h', 'site outages')}
            ${node(BY.avl, S.avl, 'av', X.cen.avl.s26)}${arrow('a2', 'h', 'site downtime')}
            ${node(BY.cp, S.cp, 'cp', X.cen.cp.s26)}
            ${arrow('u1', 'v', 'sites down')}${arrow('u2', 'v', 'service hit')}
            ${node(BY.fc, S.fc, 'fc', X.cen.fc.s26)}
            ${narrative(S)}
          </div>
          <div class="kc-foot"><span><b>${improvedAv}</b> of ${X.grids.length} grids improved availability vs Q3</span><span><b>${fewerCp}</b> of ${X.grids.length} grids reduced CRR complaints vs Q3</span><span><b>${cnt.ls}</b> grids: CRR complaints up with load shedding up and availability down</span><span><b>${cnt.fc}</b> grids: CRR complaints up with fiber cuts up</span></div>
        </article>
      </section>
      ${sec('subc', span(X.cen.cp.s26) + ' 2026')}
      <section class="grid">
        ${DEF.map(K => `<article class="card c6" style="--c:${K.color}"><div class="head"><div><h2>${K.k === 'fc' ? 'OFC · fiber cuts' : K.n} by sub-region · ${span(X.cen[K.k].s26)} 2026</h2></div></div><div class="chart" id="kc-sub-${K.k}"></div></article>`).join('')}
      </section>
      ${OPS ? ofcHtml(OPS) : ''}
      ${sec('link', span(X.cen.avl.s26) + ' 2026')}
      <section class="grid">
        <article class="card c4"><div class="head"><div><h2>Load shedding → Availability · ${span(X.cen.avl.s26)} 2026</h2></div></div><div class="chart" id="kc-l1"></div><div class="legend static"><span><i style="background:${BY.ls.color}"></i>Load shedding (hrs)</span><span><i style="background:${BY.avl.color}"></i>Cell availability %</span></div></article>
        <article class="card c4"><div class="head"><div><h2>Availability → Complaints (CRR) · ${span(X.cen.cp.s26)} 2026</h2></div>${HOT ? `<span class="badge kc-outb" title="Sites with ${HOT.min}+ CRR complaints in the month">Avg/month · ${Math.round(d3.mean(HOT.sites))} sites ${HOT.min}+ · ${Math.round(d3.mean(HOT.cmp))} CRR complaints</span>` : ''}</div><div class="chart" id="kc-l2"></div><div class="legend static"><span><i style="background:${BY.cp.color}"></i>Complaints (CRR)</span><span><i style="background:${BY.avl.color}"></i>Cell availability %</span></div></article>
        <article class="card c4"><div class="head"><div><h2>Fiber cuts → Complaints (CRR) · ${span(X.cen.fc.s26)} 2026</h2></div>${OUT ? `<span class="badge kc-outb">Avg/month · ${Math.round(avgM / 1000)}k min${SITES ? ` · ${d3.format(',')(avgS)} sites` : ''}</span>` : ''}</div><div class="chart" id="kc-l3"></div><div class="legend static"><span><i style="background:${BY.fc.color}"></i>Fiber cuts</span><span><i style="background:${BY.cp.color}"></i>Complaints (CRR)</span></div></article>
      </section>
      ${sec('rank', 'grids per KPI', `<div class="xtool kc-stool" id="kc-rmode">${RANK_MODES.map(m => `<button type="button" class="vchip${st.rank === m[0] ? ' on' : ''}" data-kcrank="${m[0]}">${m[0] === 'level' ? `${MON[rankIx(BY.cp, X.grids)]}-26 level` : `Q3 → ${MON[rankIx(BY.cp, X.grids)]} change`}</button>`).join('')}</div>`)}
      <section class="grid" id="kc-ranks"></section>
      ${sec('sub', 'Oct-26 vs Q3-26 avg · complaints &amp; fiber cuts Nov-26')}
      <section class="grid">
        <article class="card c12"><div class="head"><div><h2>Sub-regions · Oct-26 vs Q3-26 avg · complaints &amp; fiber cuts Nov-26</h2></div><span class="badge">${X.subs.length} sub-regions</span></div>
          <div class="kc-full"><table class="tbl kc-subtbl" id="kc-subtbl"></table></div></article>
      </section>
      ${repBlocks(D).length ? `${sec('rep', 'sites and fiber sections with 2+')}<section class="grid">${repBlocks(D).map(repTable).join('')}</section>` : ''}
      ${OPS ? ofcTables(OPS) : ''}
      ${sec('score', 'Central')}
      <section class="grid">
        <article class="card c12"><div class="head"><div><h2>Scorecard · Q3 vs Oct · Nov</h2></div><span class="badge">Central</span></div><div class="tscroll"><table class="tbl kc-score" id="kc-score"></table></div></article>
      </section>
      ${sec('drv', 'Oct-26 vs Q3-26 avg')}
      <section class="grid">
        <article class="card c12"><div class="head"><div><h2>Grid driver check · ${DR.M}-26 vs ${DR.P === 'Oct' ? 'Oct-26' : 'Q3-26 avg'}</h2></div><span class="badge">${X.grids.length} grids · sorted by ${DR.M} CRR complaints</span></div>
          <div class="xtool" id="kc-dmode"><button type="button" class="vchip${st.driver === 'all' ? ' on' : ''}" data-kcdrv="all">All · ${DR.length}</button>${DRV.map(d => `<button type="button" class="vchip kc-dchip${st.driver === d[0] ? ' on' : ''}" style="--c:${d[2]}" data-kcdrv="${d[0]}"><i></i>${d[1]} · ${cnt[d[0]]}</button>`).join('')}</div>
          <div class="tscroll xtable"><table class="tbl kc-drv" id="kc-drv"></table></div>
        </article>
      </section>`;

    document.getElementById('kc-score').innerHTML = scorecard(S, X);
    if (X.subs.length) { document.getElementById('kc-subtbl').innerHTML = subTable(X, D); drawSubs(C, X); }
    if (OPS) drawOfc(C, X, OPS);
    const c = X.cen;
    const NL = Math.max(10, Math.min(lastI(c.ls.s26), lastI(c.avl.s26)) + 1), NC = Math.max(10, Math.min(lastI(c.cp.s26), lastI(c.avl.s26)) + 1);
    const M10 = MON.slice(0, NL), MC = MON.slice(0, NC), M3 = MON.slice(0, Math.max(10, lastI(c.fc.s26) + 1));
    dual(C, '#kc-l1', { labels: M10, bars: c.ls.s26.slice(0, NL), line: c.avl.s26.slice(0, NL), barsAuto: true, barColor: BY.ls.color, lineColor: BY.avl.color, barName: 'Load shedding', lineName: 'Availability',
      barK: BY.ls, lineK: BY.avl, barFmt: v => fu(BY.ls, v), barLbl: v => v.toFixed(2), lineFmt: v => fu(BY.avl, v), barTick: v => v.toFixed(1), lineTick: v => v.toFixed(1) });
    dual(C, '#kc-l2', { labels: MC, bars: c.cp.s26.slice(0, NC), line: c.avl.s26.slice(0, NC), barColor: BY.cp.color, lineColor: BY.avl.color, barName: 'Complaints (CRR)', lineName: 'Availability',
      barK: BY.cp, lineK: BY.avl, barFmt: v => fv(BY.cp, v), lineFmt: v => fu(BY.avl, v), lineTick: v => v.toFixed(1),
      extra: HOT ? [
        { vals: HOT.sites.slice(0, NC), name: `Sites with ${HOT.min}+ CRR complaints`, short: `Sites ${HOT.min}+`, color: HS, fmt: v => d3.format(',')(v || 0) },
        { vals: HOT.cmp.slice(0, NC), name: 'Their CRR complaints', short: 'CRR', color: HC, fmt: v => d3.format(',')(v || 0),
          tip: i => ` ${d3.format(',')(HOT.cmp[i])} <span class="kc-mut">· ${c.cp.s26[i] ? (HOT.cmp[i] / c.cp.s26[i] * 100).toFixed(1) : '–'}% of all</span>` }] : null });
    dual(C, '#kc-l3', { labels: M3, bars: c.fc.s26.slice(0, M3.length), line: c.cp.s26.slice(0, M3.length), barColor: BY.fc.color, lineColor: BY.cp.color, barName: 'Fiber cuts', lineName: 'Complaints (CRR)',
      barK: BY.fc, lineK: BY.cp, barFmt: v => fv(BY.fc, v), lineFmt: v => fv(BY.cp, v),
      extra: OUT ? [{ vals: OUT, name: 'Outage', short: 'Out min', color: OUTC, fmt: v => Math.round((v || 0) / 1000) + 'k',
        tip: i => ` ${d3.format(',')(OUT[i])} min <span class="kc-mut">· ${d3.format(',')(Math.round(OUT[i] / 60))} h</span>` }]
        .concat(SITES ? [{ vals: SITES, name: 'Sites affected', short: 'Sites', color: SITC, fmt: v => d3.format(',')(v || 0) }] : []) : null });

    /* grids per KPI: availability and complaints only (load shedding and fiber cuts ranking cards removed) */
    const drawRanks = () => { document.getElementById('kc-ranks').innerHTML = DEF.filter(K => K.k !== 'ls' && K.k !== 'fc').map(K => rankCard(K, X.grids)).join(''); };
    const drawDrv = () => { document.getElementById('kc-drv').innerHTML = driverTable(DR); };
    drawRanks(); drawDrv();
    document.getElementById('kc-nav').onclick = e => { const b = e.target.closest('[data-kcgo]'); if (!b) return;
      const t = document.getElementById('kc-s-' + b.dataset.kcgo); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(es => es.forEach(en => { if (!en.isIntersecting) return; const k = en.target.id.replace('kc-s-', '');
        document.querySelectorAll('#kc-nav button').forEach(x => x.classList.toggle('on', x.dataset.kcgo === k)); }), { rootMargin: '-15% 0px -75% 0px' });
      document.querySelectorAll('.kc-sec').forEach(el => io.observe(el));
    }
    document.getElementById('kc-rmode').onclick = e => { const b = e.target.closest('[data-kcrank]'); if (!b) return; st.rank = b.dataset.kcrank;
      document.querySelectorAll('#kc-rmode .vchip').forEach(x => x.classList.toggle('on', x === b)); drawRanks(); };
    document.getElementById('kc-dmode').onclick = e => { const b = e.target.closest('[data-kcdrv]'); if (!b) return; st.driver = b.dataset.kcdrv;
      document.querySelectorAll('#kc-dmode .vchip').forEach(x => x.classList.toggle('on', x === b)); drawDrv(); };
  }

  window.KpiChain = { mount };
})();
