/* Grid KPI cards: one builder for the Grid report and the Analysis page, so both show the same 8 cards.
   Each card: big number = latest month (e.g. Nov), line under it = YTD (Jan to latest month 2026 average),
   badge = MoM (previous month -> latest month) and YoY (same month 2025 -> 2026). */
(function () {
  const f1 = n => (n == null || isNaN(n)) ? '–' : Number(n).toFixed(1);
  const f2 = n => (n == null || isNaN(n)) ? '–' : Number(n).toFixed(2);
  const int = n => (n == null || isNaN(n)) ? '–' : Math.round(n).toLocaleString('en-US');
  const nz = v => v == null ? null : Number(v);
  const lastOf = a => { if (!a) return null; for (let i = a.length - 1; i >= 0; i--) if (a[i] != null && !isNaN(a[i])) return Number(a[i]); return null; };
  const ytdOf = a => { if (!a) return null; const v = a.filter(x => x != null && !isNaN(x)); return v.length ? v.reduce((x, y) => x + Number(y), 0) / v.length : null; };

  /* o: { el, row, grids, KD, sF, sU, M, META, TGT_FUEL, TGT_UNITS, draw, css, y25 }   y25 = Jan–Nov 2025 series per KPI key */
  function render(o) {
    const { row, grids, M, META, draw, css } = o, KD = o.KD || {}, sU = o.sU;
    /* fuel: latest month = the report's own value for this row (Central Nov 145), the trend sheet's other months as they are */
    const sF = o.sF ? o.sF.slice() : o.sF, fLi = (sF || []).reduce((p, v, j) => v == null || isNaN(v) ? p : j, -1);
    if (fLi >= 0 && row.fuel != null && !isNaN(row.fuel)) sF[fLi] = Number(row.fuel);
    const NOW = META.now || 'Oct';
    const Q3I = ['Jul', 'Aug', 'Sep'].map(m => M.indexOf(m)).filter(i => i >= 0);
    const q3of = a => { if (!a) return null; const v = Q3I.map(i => a[i]).filter(x => x != null && !isNaN(x)); return v.length ? v.reduce((x, y) => x + Number(y), 0) / v.length : null; };
    const oct = (a, fb) => { const v = lastOf(a); return v != null ? v : fb; };
    /* Month of the last value available in the series. */
    const monOf = a => { const i = (a || []).reduce((p, v, j) => v == null || isNaN(v) ? p : j, -1); return i >= 0 && M[i] ? M[i] : NOW; };
    /* YTD under the value: the report's own YTD for this row (avl_ytd, fuel_ytd ...) when it has one, else the mean of the monthly series */
    const YT = (k, ser) => { const v = row[k + '_ytd']; return v != null && !isNaN(v) ? Number(v) : ytdOf(ser); };
    const TGT = (META.score || {}).target || 90;
    const n90 = grids.filter(g => g.score >= TGT).length, ng = grids.length || 1;
    const tiles = [
      {c:'--good', l:'Grids ≥ '+TGT+'%', v:n90+'<small> / '+grids.length+'</small>', s:Math.round(100*n90/ng)+'% on target', mini:[100*n90/ng, 90]},
      {c:'--s1', dk:'avl', ser:row.t_avl, l:'Cell availability - '+NOW, v:f2(oct(row.t_avl, row.avl))+'<small>%</small>', s:'YTD '+f2(YT('avl', row.t_avl)), sp:'t_avl', fmt:v=>v.toFixed(2)+'%'},
      {c:'--s4', dk:'ls', lo:1, ser:row.t_ls, l:'Load shedding - '+NOW, v:f2(oct(row.t_ls, row.ls))+'<small> hrs</small>', s:'YTD '+f2(YT('ls', row.t_ls)), sp:'t_ls', fmt:v=>v.toFixed(2)},
      {c:'--s6', dk:'fuel', lo:1, ser:sF, l:'Fuel / site - '+NOW, v:int(oct(sF, row.fuel))+'<small> Liter</small>', s:'YTD '+int(YT('fuel', sF))+' · target '+int(o.TGT_FUEL), sp:'t_fuel', series:sF, fmt:v=>Math.round(v).toLocaleString()},
      {c:'--accent', dk:'units', lo:1, ser:sU, l:'CP Units / site - '+monOf(sU), v:int(oct(sU, row.units))+'<small> units</small>', s:'YTD '+int(YT('units', sU))+' · target '+int(o.TGT_UNITS), sp:'t_units', series:sU, fmt:v=>Math.round(v).toLocaleString()},
      {c:'--s3', dk:'rev', l:'Revenue / site - '+M[(META.rev_months || M.length)-1], ser:row.t_rev, v:f1(oct(row.t_rev, row.rev)/1000)+'<small> K</small>', s:'YTD '+f1(YT('rev', row.t_rev)/1000), sp:'t_rev', fmt:v=>(v/1000).toFixed(0)+'K'},
      {c:'--gc-purple', dk:'data', l:'Data GB / site / day - '+NOW, ser:row.t_data, v:int(oct(row.t_data, row.data))+'<small> GB</small>', s:'YTD '+int(YT('data', row.t_data)), sp:'t_data', fmt:v=>v.toFixed(0)},
      {c:'--s2', dk:'voice', l:'Voice ERL / site / day - '+NOW, ser:row.t_voice, v:int(oct(row.t_voice, row.voice))+'<small> ERL</small>', s:'YTD '+int(YT('voice', row.t_voice)), sp:'t_voice', fmt:v=>v.toFixed(0)}
    ];
    const dlt = t => {
      if (!t.dk) return '';
      const y = KD[t.dk] || {};
      const one = (lab, a, b) => {
        if (a == null || b == null || !a) return '<span><i>' + lab + '</i>–</span>';
        const p = (b - a) / Math.abs(a) * 100, up = p >= 0, good = t.lo ? !up : up, dg = t.dk === 'avl' ? 2 : 1;
        return '<span class="' + (Math.abs(p) < 0.005 ? '' : good ? 'g' : 'b') + '"><i>' + lab + '</i>' + (up ? '▲' : '▼') + ' ' + Math.abs(p).toFixed(dg) + '%</span>';
      };
      const nov25Units = t.dk === 'units' ? lastOf((o.y25 || {}).units) : null;
      const py = nov25Units != null ? nov25Units : (y.py !== undefined ? y.py : y.oct25);
      /* MoM: previous month vs latest month of the card's own series (fallback: Tracker previous month) */
      const sr = (t.ser || []).map(nz), li = sr.reduce((a, v, j) => v == null || isNaN(v) ? a : j, -1);
      const pv = li > 0 && sr[li - 1] != null ? sr[li - 1] : (y.prev !== undefined ? y.prev : null), cv = li >= 0 ? sr[li] : null;
      const PREV = li > 0 ? M[li - 1] : (META.last || '');
      const CUR = li >= 0 && M[li] ? M[li] : NOW;
      const nw = (t.dk === 'fuel' || t.dk === 'units') && cv != null ? cv : (y.now !== undefined ? y.now : y.oct26);
      return '<div class="dl" title="MoM: ' + PREV + '-26 vs ' + CUR + '-26 · YoY: ' + CUR + '-25 vs ' + CUR + '-26">' + one('MoM', pv, cv) + one('YoY', py, nw) + '</div>';
    };
    o.el.classList.add('gc');
    o.el.innerHTML = tiles.map((t, i) => {
      let extra = '';
      if (t.sp && (t.series || row[t.sp])) extra = '<div class="sp" id="gcsp' + i + '"></div>';
      else if (t.mini) extra = '<div class="track mini"><i style="width:' + Math.min(100, t.mini[0]) + '%;background:var(' + t.c + ')"></i>' + (t.mini[1] ? '<u style="left:' + t.mini[1] + '%"></u>' : '') + '</div>';
      return '<div class="kpi" style="--c:var(' + t.c + ')">' + dlt(t) + '<div class="lab">' + t.l + '</div><div class="val">' + t.v + '</div><div class="sub">' + t.s + '</div>' + extra + '</div>';
    }).join('');
    const Y = o.y25 || {};
    tiles.forEach((t, i) => {
      if (!t.sp || !(t.series || row[t.sp])) return;
      const col = css(t.c), vals = (t.series || row[t.sp] || []).map(nz), lastI = vals.reduce((a, v, j) => v == null ? a : j, 0);
      const prev = (Y[t.dk] || []).slice(0, M.length).map(nz), has25 = prev.some(v => v != null);
      const el = document.getElementById('gcsp' + i); if (!el) return;
      el.innerHTML = sparkSvg(vals, has25 ? prev : null, col, M, t.fmt, lastI);
      /* legend under the Q3 / YoY badge (top-right corner), away from the line */
      const dl = has25 && el.closest('.kpi') && el.closest('.kpi').querySelector('.dl');
      if (dl) dl.insertAdjacentHTML('beforeend', '<div class="gc-lg"><span><i style="background:' + col + '"></i>2026</span><span><i class="d"></i>2025</span></div>');
    });
  }

  /* card line plot as plain SVG (always visible): 2026 solid in the card colour, 2025 dashed grey, dot on the latest month;
     hovering a month shows both years */
  function sparkSvg(v26, v25, col, M, fmt, lastI) {
    const W = 300, H = 46, P = 4, n = M.length;
    const all = v26.concat(v25 || []).filter(x => x != null && isFinite(x));
    if (all.length < 2) return '';
    let lo = Math.min.apply(null, all), hi = Math.max.apply(null, all);
    if (hi === lo) { hi += 1; lo -= 1; }
    const X = j => P + j * (W - 2 * P) / Math.max(1, n - 1), Yv = y => H - P - (y - lo) / (hi - lo) * (H - 2 * P);
    /* smooth line: monotone cubic curve through each run of months that have a value (no overshoot above / below the data) */
    const path = a => {
      const runs = []; let cur = [];
      a.forEach((y, j) => { if (y == null || !isFinite(y)) { if (cur.length) runs.push(cur); cur = []; } else cur.push([X(j), Yv(y)]); });
      if (cur.length) runs.push(cur);
      return runs.map(p => {
        if (p.length === 1) return 'M' + p[0][0].toFixed(1) + ' ' + p[0][1].toFixed(1);
        const n = p.length, dx = [], m = [], s = [];
        for (let k = 0; k < n - 1; k++) { dx[k] = p[k + 1][0] - p[k][0]; s[k] = (p[k + 1][1] - p[k][1]) / dx[k]; }
        m[0] = s[0]; m[n - 1] = s[n - 2];
        for (let k = 1; k < n - 1; k++) m[k] = s[k - 1] * s[k] <= 0 ? 0 : 3 * (dx[k - 1] + dx[k]) / ((2 * dx[k] + dx[k - 1]) / s[k - 1] + (dx[k] + 2 * dx[k - 1]) / s[k]);
        let d = 'M' + p[0][0].toFixed(1) + ' ' + p[0][1].toFixed(1);
        for (let k = 0; k < n - 1; k++) {
          const h = dx[k] / 3;
          d += 'C' + (p[k][0] + h).toFixed(1) + ' ' + (p[k][1] + m[k] * h).toFixed(1) + ' ' + (p[k + 1][0] - h).toFixed(1) + ' ' + (p[k + 1][1] - m[k + 1] * h).toFixed(1) + ' ' + p[k + 1][0].toFixed(1) + ' ' + p[k + 1][1].toFixed(1);
        }
        return d;
      }).join('');
    };
    const f = y => (y == null || !isFinite(y) ? '–' : fmt(y));
    const d26 = path(v26), d25 = v25 ? path(v25) : '';
    const area = d26 ? d26 + 'L' + X(lastI).toFixed(1) + ' ' + H + 'L' + X(v26.findIndex(y => y != null)).toFixed(1) + ' ' + H + 'Z' : '';
    const hit = M.map((m, j) => '<rect x="' + (X(j) - (W - 2 * P) / (2 * Math.max(1, n - 1))).toFixed(1) + '" y="0" width="' + ((W - 2 * P) / Math.max(1, n - 1)).toFixed(1) + '" height="' + H + '" fill="transparent"><title>'
      + m + ' · 2026: ' + f(v26[j]) + (v25 ? ' · 2025: ' + f(v25[j]) : '') + '</title></rect>').join('');
    return '<svg class="gc-spk" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" width="100%" height="' + H + '">'
      + (area ? '<path d="' + area + '" fill="' + col + '" opacity=".18"/>' : '')
      + (d25 ? '<path d="' + d25 + '" fill="none" style="stroke:var(--gc25,#334155)" stroke-width="2" stroke-dasharray="4 3" vector-effect="non-scaling-stroke" opacity="1"/>' : '')
      + '<path d="' + d26 + '" fill="none" stroke="' + col + '" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>'
      + '<circle cx="' + X(lastI).toFixed(1) + '" cy="' + Yv(v26[lastI]).toFixed(1) + '" r="3.2" fill="' + col + '"/>'
      + hit + '</svg>';
  }

  window.GridCards = { render };
})();
