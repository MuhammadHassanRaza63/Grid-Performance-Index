/* Traffic & Revenue as a Cross Analysis tab. The markup is the former stand-alone page's body;
   traffic_revenue.js and ceo_overview.js (unchanged logic) draw into it once it is on screen. */
(function () {
  const HTML = `<div class="tr-main"><div class="tr-kpis" id="tr-kpis"><div class="tr-kpi skeleton"><span>Loading source data</span><b>—</b></div><div class="tr-kpi skeleton"><span>Loading source data</span><b>—</b></div><div class="tr-kpi skeleton"><span>Loading source data</span><b>—</b></div><div class="tr-kpi skeleton"><span>Loading source data</span><b>—</b></div><div class="tr-kpi skeleton"><span>Loading source data</span><b>—</b></div><div class="tr-kpi skeleton"><span>Loading source data</span><b>—</b></div></div>
  <div class="tr-section-head">
    
    <div class="tr-legend"><span><i class="pos"></i>Positive</span><span><i class="neg"></i>Negative</span><span><i class="flat"></i>Within band</span></div>
  </div>

  <section class="tr-chart-grid">
    <article class="tr-panel">
      <div class="tr-panel-head"><div><h3>Traffic &amp; revenue movement</h3><p>Aligned site groups · sites and share of analysed base</p></div><span class="tr-panel-index">01</span></div>
      <div id="tr-movement-chart" class="tr-chart"></div>
    </article>
    <article class="tr-panel">
      <div class="tr-panel-head"><div><h3>Revenue outcome at traffic-drop sites</h3><p>3,941 sites with traffic decline beyond 50 GB/day</p></div><span class="tr-panel-index">02</span></div>
      <div id="tr-outcome-chart" class="tr-chart"></div>
      <div id="tr-outcome-legend" class="tr-inline-legend"></div>
    </article>
    <article class="tr-panel">
      <div class="tr-panel-head"><div><h3>Regional revenue impact</h3><p>Both-down vs both-up revenue change · Rs million/month</p></div><span class="tr-panel-index">03</span></div>
      <div id="tr-region-impact-chart" class="tr-chart"></div>
    </article>
    <article class="tr-panel">
      <div class="tr-panel-head"><div><h3>Revenue held or improved</h3><p>Share of traffic-decline sites by sub-region</p></div><span class="tr-panel-index">04</span></div>
      <div id="tr-held-chart" class="tr-chart"></div>
    </article>
    <article class="tr-panel tr-panel-wide">
      <div class="tr-panel-head"><div><h3>Indexed movement trend</h3><p>Q1-26 average = 100 · monthly site totals indexed within each movement group</p></div><span class="tr-panel-index">05</span></div>
      <div class="tr-trend-controls">
        <button type="button" class="tr-toggle active" data-trend="traffic">Traffic · GB/day index</button>
        <button type="button" class="tr-toggle" data-trend="revenue">Revenue · Rs/month index</button>
      </div>
      <div id="tr-trend-chart" class="tr-chart tr-chart-tall"></div>
    </article>
  </section>

  <section class="tr-section">
    <div class="tr-section-head">
      <div><h2>Traffic × revenue matrix</h2><p>All nine combinations · site count and net revenue movement</p></div>
      <span class="tr-source-tag">PPT slide 2 logic</span>
    </div>
    <div class="tr-table-wrap">
      <table class="tr-matrix" id="tr-matrix">
        <thead><tr><th>Traffic movement</th><th>Revenue ↑</th><th>Revenue →</th><th>Revenue ↓</th></tr></thead>
        <tbody></tbody>
      </table>
    </div>
  </section>

  <section class="tr-section">
    <div class="tr-section-head">
      <div><h2>Sub-region performance</h2><p>Aligned movement, traffic-decline revenue outcome, and commercial impact</p></div>
      <span class="tr-source-tag">Central · 6 sub-regions</span>
    </div>
    <div class="tr-table-wrap">
      <table class="tr-region-table" id="tr-region-table">
        <thead>
          <tr>
            <th>Sub-region</th><th>Both ↓ sites</th><th>Both ↓ Δ Rev</th><th>Both ↑ sites</th><th>Both ↑ Δ Rev</th><th>Both flat</th><th>Aligned net Δ Rev</th><th>Aligned net Δ Data</th><th>Traffic ↓ sites</th><th>Rev ↑</th><th>Rev flat</th><th>Rev ↓</th><th>Held / up</th>
          </tr>
        </thead><tbody></tbody>
      </table>
    </div>
  </section>

  <section class="tr-section ceo-section" id="ceo-overview">
    <div class="tr-section-head">
      <div>
        <h2>CEO Executive Performance Overview <span class="ceo-month" id="ceo-month">Oct-26</span></h2>
        <p>Zong 5G Central · revenue, cell availability, load shedding, fuel and grid traffic · click any legend item to hide / show it</p>
      </div>
      <div class="ceo-controls">
        <button type="button" class="tr-toggle active" id="ceo-legends-btn" aria-pressed="true">Legends</button>
        <button type="button" class="tr-toggle active" id="ceo-values-btn" aria-pressed="true">Values</button>
      </div>
    </div>
    <div class="tr-chart-grid ceo-grid">
      <article class="tr-panel">
        <div class="tr-panel-head"><div><h3>Sub-region revenue vs cell availability</h3><p>Columns = revenue (PKR M, left axis) · line = average cell availability (%, right axis)</p></div><span class="tr-panel-index">06</span></div>
        <div class="ceo-legend" id="ceo-l1"></div>
        <div id="ceo-c1" class="ceo-chart"></div>
      </article>
      <article class="tr-panel">
        <div class="tr-panel-head"><div><h3>Load shedding &amp; fuel usage by sub-region</h3><p>Columns = average load shedding (%, left axis) · line = fuel used (K litres, right axis)</p></div><span class="tr-panel-index">07</span></div>
        <div class="ceo-legend" id="ceo-l2"></div>
        <div id="ceo-c2" class="ceo-chart"></div>
      </article>
      <article class="tr-panel">
        <div class="tr-panel-head"><div><h3>Top 10 grids by revenue</h3><p>PKR millions · bar colour = sub-region · hiding a sub-region re-ranks the top 10 of the rest</p></div><span class="tr-panel-index">08</span></div>
        <div class="ceo-legend" id="ceo-l3"></div>
        <div id="ceo-c3" class="ceo-chart"></div>
      </article>
      <article class="tr-panel">
        <div class="tr-panel-head">
          <div><h3>Data volume vs revenue by grid</h3><p>Each dot = one grid · x = data traffic (TB), y = revenue (PKR B) · top 5 grids labelled</p></div>
          <div class="ceo-modes"><button type="button" class="tr-toggle active" data-ceo-mode="avail">Avail %</button><button type="button" class="tr-toggle" data-ceo-mode="region">Sub-region</button></div>
        </div>
        <div class="ceo-legend" id="ceo-l4"></div>
        <div id="ceo-c4" class="ceo-chart"></div>
      </article>
    </div>
  </section>

  <section class="tr-insights" id="tr-insights">
    <div><span class="tr-insight-label">BUSINESS READOUT</span><h2>What the movement says</h2></div>
    <ul id="tr-insight-list"></ul>
  </section>

  <footer class="tr-foot" id="tr-foot">
    Source: Network KPI Reports – Grid Excellence · Tracker sheet. Thresholds: ±50 GB/day and ±Rs 50K/month.
  </footer>
</div>`;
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