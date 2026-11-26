/* Cost to Revenue Profitability tab.
   DATA: the numbers below are the figures from the approved dashboard design. To feed live numbers later,
   add a `profitability` object with the same shape to the cross.json payload (CROSS.profitability) and it is used instead. */
(function () {
  const DEFAULT = {
    period: 'Central region · KPIs to Oct-26 · All initiatives',
    revenue: {
      title: 'Revenue Improvement',
      kpis: [
        { k: 'Activities Closed', v: '570', sub: 'Rated 562 · Waiting for data 0', c: 'green' },
        { k: 'Net Saved per Month', v: 'PKR 37.2M', sub: 'Gross 58.8M · Excluded 21.6M', c: 'blue', t: 'blue' },
        { k: 'Net Realised So Far', v: 'PKR 309M', sub: 'Gross 522M', c: 'orange', t: 'orange' },
        { k: 'Net per Year', v: 'PKR 447M', sub: 'Gross 706M / year', c: 'green' },
        { k: 'Unique Closed Sites', v: '530', sub: '', c: 'pink', t: 'pink' },
        { k: 'Net per Site / Month', v: 'PKR 70,256', sub: '', c: 'green' }
      ],
      caption: 'Selected-site impact · change at selected sites, not savings',
      tiles: [
        { k: 'Electricity', icon: 'bolt', tone: 'blue', strong: true, big: '−28,650', unit: 'kWh / month', line: 'PKR −1.7M / month' },
        { k: 'Fuel', icon: 'fuel', tone: 'orange', big: '1,494', unit: 'litres / month', line: 'PKR 0.5M / month' },
        { k: 'Revenue Improved', icon: 'star', tone: 'green', strong: true, big: 'PKR 58.8M', unit: '/ month', line: 'PKR 706M / year' }
      ]
    },
    opex: {
      title: 'OPEX Savings',
      kpis: [
        { k: 'Activities Closed', v: '1,496', sub: 'Rated 1,493 · Waiting for data 3', c: 'green' },
        { k: 'Net Saved per Month', v: 'PKR 13.7M', sub: 'Gross 17.8M · Excluded 4.0M', c: 'blue', t: 'blue' },
        { k: 'Net Realised So Far', v: 'PKR 98M', sub: 'Gross 124M', c: 'orange', t: 'orange' },
        { k: 'Net per Year', v: 'PKR 165M', sub: 'Gross 213M / year', c: 'green' },
        { k: 'Unique Closed Sites', v: '1,291', sub: '', c: 'pink', t: 'pink' },
        { k: 'Net per Site / Month', v: 'PKR 10,624', sub: '', c: 'green' }
      ],
      tiles: [
        { k: 'Electricity Saved', icon: 'bolt', tone: 'blue', big: '170,440', unit: 'kWh / month', lineHtml: 'PKR <b>10.2M</b> <u>gross / month</u>' },
        { k: 'Fuel Saved', icon: 'fuel', tone: 'orange', big: '20,912', unit: 'litres / month', lineHtml: 'PKR <b>7.5M</b> <u>gross / month</u>' },
        { k: 'Revenue', note: 'change at selected sites, not savings', icon: 'star', tone: 'green', big: 'PKR 64.2M', unit: '/ month', lineHtml: 'PKR 770M <u>/ year</u>' }
      ],
      chart: {
        title: 'Monthly Savings Breakdown', max: 12, ticks: [0, 2, 4, 6, 8, 10, 12], unit: 'M',
        rows: [
          { l: 'Electricity', v: 10.2, label: 'PKR 10.2M', color: '#3B4EF0' },
          { l: 'Fuel', v: 7.5, label: 'PKR 7.5M', color: '#FB923C' }
        ]
      }
    },
    summary: {
      title: 'Programme Summary',
      head: ['Initiative', 'Activities Closed', 'Net Saved / Month', 'Net / Year'],
      rows: [['Revenue Improvement', '570', 'PKR 37.2M', 'PKR 447M'], ['OPEX Savings', '1,496', 'PKR 13.7M', 'PKR 165M']]
    }
  };

  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ICON = {
    bolt: '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M13.5 2 5 13.5h5.5L9.5 22 19 9.5h-5.7z"/></svg>',
    fuel: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 21V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v16"/><path d="M3 21h13"/><rect x="7" y="6" width="5" height="4" rx="1" fill="currentColor" stroke="none"/><path d="M15 9h2.5a1.5 1.5 0 0 1 1.5 1.5V16a1.5 1.5 0 0 0 3 0V8l-3-3"/></svg>',
    star: '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="m12 2.5 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z"/></svg>'
  };

  const kpiRow = list => `<div class="pf-kpis">${list.map(x => `<article class="pf-kpi c-${x.c}"><h3${x.t ? ` class="t-${x.t}"` : ''}>${esc(x.k)}</h3><b>${esc(x.v)}</b>${x.sub ? `<small>${esc(x.sub)}</small>` : ''}</article>`).join('')}</div>`;
  const tile = t => `<article class="pf-tile ${t.tone}${t.strong ? ' strong' : ''}"><div class="pf-tile-h"><span class="pf-ico">${ICON[t.icon] || ''}</span><span>${esc(t.k)}${t.note ? `<em>${esc(t.note)}</em>` : ''}</span></div>
    <div class="pf-tile-b"><div class="pf-big">${esc(t.big)} <span>${esc(t.unit)}</span></div><div class="pf-line">${t.lineHtml || esc(t.line)}</div></div></article>`;

  function chart(c) {
    const vals = window.__vals !== false;
    return `<article class="pf-chart"><h3>${esc(c.title)}</h3><div class="pf-plot">
      ${c.rows.map(r => `<div class="pf-rl">${esc(r.l)}</div><div class="pf-rt"><i class="pf-bar" style="width:${(r.v / c.max * 100).toFixed(2)}%;background:${r.color}"></i>${vals ? `<span class="pf-rv" style="left:calc(${(r.v / c.max * 100).toFixed(2)}% + 8px)">${esc(r.label)}</span>` : ''}</div>`).join('')}
      <div></div><div class="pf-axis">${c.ticks.map(t => `<span style="left:${(t / c.max * 100).toFixed(2)}%">${t}${t ? esc(c.unit) : ''}</span>`).join('')}</div></div></article>`;
  }

  function html(D) {
    const P = (D && D.profitability) || DEFAULT;
    return `<div class="pf">
      <p class="pf-sub">${esc(P.period)}</p>
      <section class="pf-sec"><h2 class="pf-sec-h">${esc(P.revenue.title)}</h2>${kpiRow(P.revenue.kpis)}
        <div class="pf-cap"><span>${esc(P.revenue.caption)}</span></div>
        <div class="pf-tiles">${P.revenue.tiles.map(tile).join('')}</div></section>
      <section class="pf-sec"><h2 class="pf-sec-h">${esc(P.opex.title)}</h2>${kpiRow(P.opex.kpis)}
        <div class="pf-tiles opex">${P.opex.tiles.map(tile).join('')}${chart(P.opex.chart)}</div></section>
      <section class="pf-sec"><h2 class="pf-sec-h">${esc(P.summary.title)}</h2>
        <div class="tscroll"><table class="pf-tbl"><thead><tr>${P.summary.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead>
        <tbody>${P.summary.rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>
    </div>`;
  }
  window.ProfitTab = { html };
})();