/* The one comparison rule of every dashboard (the same rule in Python: monthly_update/sources.py compare()).
   For a monthly series that ends in month i (0 = Jan):
     quarter complete (Mar, Jun, Sep, Dec)  -> the quarter before vs this quarter, monthly averages
     one month of the quarter               -> the quarter before (monthly average) vs that month
     two months of the quarter              -> the last two months against each other
   January-March have no quarter before them in this year: month vs month. */
window.Period = (function () {
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const num = v => (v == null || v === '' || !isFinite(v) ? null : Number(v));
  const last = s => { s = s || []; for (let i = s.length - 1; i >= 0; i--) if (num(s[i]) != null) return i; return -1; };
  function rule(i) {
    const q = Math.floor(i / 3), n = i % 3 + 1, s = q * 3;
    const out = (base, cur, from, to) => ({ base, cur, from, to, quarter: base.length > 1, tag: base.length > 1 ? `${from}→${to}` : 'MoM',
      title: `${from}-26 vs ${to}-26` + (base.length > 1 ? ' (monthly average of the quarter)' : '') });
    if (n === 2 || q === 0) return out(i > 0 ? [i - 1] : [], [i], MON[i - 1] || '', MON[i]);
    const base = [s - 3, s - 2, s - 1];
    return n === 1 ? out(base, [i], 'Q' + q, MON[i]) : out(base, [s, s + 1, s + 2], 'Q' + q, 'Q' + (q + 1));
  }
  /* average of the months ix; null when one of them has no value (gaps(s, ix) names them) */
  const mean = (s, ix) => { const v = ix.map(i => num((s || [])[i])); return v.length && v.every(x => x != null) ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const gaps = (s, ix) => ix.filter(i => num((s || [])[i]) == null).map(i => MON[i] + '-26');
  /* one series compared: a = base, b = latest, r = the rule, note = why there is no comparison */
  function of(s, i) {
    const li = i == null ? last(s) : i; if (li < 0) return null;
    const r = rule(li), a = mean(s, r.base), b = mean(s, r.cur), g = gaps(s, r.base.concat(r.cur));
    return { r, a, b, li, note: !r.base.length ? 'No month before it' : g.length ? `Not compared: no data for ${g.join(', ')}` : '' };
  }
  /* quarters to shade on a chart of n months: the quarter before and the running one */
  function bands(n) {
    const s = n - 1 - (n - 1) % 3, q = s / 3, out = [];
    if (q > 0) out.push({ a: s - 3, b: s - 1, t: 'Q' + q });
    out.push({ a: s, b: n - 1, t: 'Q' + (q + 1) + (n - s === 3 ? '' : n - s === 1 ? ' ' + MON[s] : ` ${MON[s]}–${MON[n - 1]}`), now: 1 });
    return out;
  }
  return { MON, rule, mean, last, of, bands };
})();
