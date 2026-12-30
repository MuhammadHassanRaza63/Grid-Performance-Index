/* Traffic & Revenue as a Cross Analysis tab. */
(function () {
  const HTML = `<div class="kpis kpi-ref-grid" id="tr-kpis"></div>
  <section class="grid">
    <article class="card c4"><div class="head"><div><h2>Movement</h2></div></div><div id="tr-movement-chart" class="chart"></div></article>
    <article class="card c4"><div class="head"><div><h2>Traffic-drop outcome</h2></div></div><div id="tr-outcome-chart" class="chart"></div><div id="tr-outcome-legend" class="tr-inline-legend"></div></article>
    <article class="card c4"><div class="head"><div><h2>Revenue held / up</h2></div></div><div id="tr-held-chart" class="chart"></div></article>
    <article class="card c6"><div class="head"><div><h2>Revenue impact by sub-region</h2></div></div><div id="tr-region-impact-chart" class="chart"></div></article>
    <article class="card c6"><div class="head"><div><h2>Traffic-drop sites by sub-region</h2></div></div><div id="tr-split-chart" class="chart"></div></article>
    <article class="card c8"><div class="head"><div><h2>Monthly trend (Q1 = 100)</h2></div><div class="tr-seg"><button type="button" class="tr-toggle active" data-trend="traffic">Traffic</button><button type="button" class="tr-toggle" data-trend="revenue">Revenue</button></div></div><div id="tr-trend-chart" class="chart"></div></article>
    <article class="card c4"><div class="head"><div><h2>Traffic × revenue</h2></div></div><div class="tr-scroll"><table class="tr-matrix" id="tr-matrix"><thead><tr><th>Traffic</th><th>Rev ↑</th><th>Rev →</th><th>Rev ↓</th></tr></thead><tbody></tbody></table></div></article>
    <article class="card c12"><div class="head"><div><h2>Sub-region performance</h2></div></div><div class="tr-scroll"><table class="tr-region-table" id="tr-region-table"><thead><tr><th>Sub-region</th><th>Both ↓</th><th>Δ Revenue</th><th>Both ↑</th><th>Δ Revenue</th><th>Flat</th><th>Net Δ Revenue</th><th>Net Δ GB/day</th><th>Traffic ↓</th><th>Rev ↑</th><th>Rev →</th><th>Rev ↓</th><th>Held / up</th></tr></thead><tbody></tbody></table></div></article>
    <article class="card c12"><div class="head"><div><h2>Key takeaways</h2></div></div><ul id="tr-insight-list" class="tr-takeaways"></ul></article>
  </section>
  <section class="ceo-section" id="ceo-overview">
    <div class="tr-section-head"><h2>CEO overview <span class="ceo-month" id="ceo-month">Nov-26</span></h2><div class="ceo-controls"><button type="button" class="tr-toggle active" id="ceo-legends-btn" aria-pressed="true">Legends</button><button type="button" class="tr-toggle active" id="ceo-values-btn" aria-pressed="true">Values</button></div></div>
    <div class="grid">
      <article class="card c6"><div class="head"><div><h2>Revenue vs availability</h2></div></div><div class="ceo-legend" id="ceo-l1"></div><div id="ceo-c1" class="ceo-chart"></div></article>
      <article class="card c6"><div class="head"><div><h2>Load shedding &amp; fuel</h2></div></div><div class="ceo-legend" id="ceo-l2"></div><div id="ceo-c2" class="ceo-chart"></div></article>
      <article class="card c6"><div class="head"><div><h2>Top 10 grids by revenue</h2></div></div><div class="ceo-legend" id="ceo-l3"></div><div id="ceo-c3" class="ceo-chart"></div></article>
      <article class="card c6"><div class="head"><div><h2>Data vs revenue by grid</h2></div><div class="ceo-modes"><button type="button" class="tr-toggle active" data-ceo-mode="avail">Avail %</button><button type="button" class="tr-toggle" data-ceo-mode="region">Sub-region</button></div></div><div class="ceo-legend" id="ceo-l4"></div><div id="ceo-c4" class="ceo-chart"></div></article>
    </div>
  </section>
  <p class="xnote" id="tr-foot"></p>`;
  function loadApex() {
    if (window.ApexCharts) return Promise.resolve();
    return new Promise(res => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/apexcharts';
      s.onload = res; s.onerror = res;
      document.head.appendChild(s);
    });
  }
  window.TrevTab = {
    html: () => HTML,
    init: () => loadApex().then(() => {
      if (!document.getElementById('tr-kpis')) return;   // user already left this tab
      if (window.TrafficRevenue) TrafficRevenue.init();
      if (window.CeoOverview) CeoOverview.init();
    })
  };
})();