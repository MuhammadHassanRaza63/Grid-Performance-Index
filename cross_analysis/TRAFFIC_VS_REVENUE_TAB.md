# Traffic vs Revenue tab (first tab of the Cross Analysis page)

What it shows
- PPT slide 1: aligned movement (both ↓ / both ↑ / flat) cards with Q1 = 100 trends, sub-region mix and sub-region table.
- PPT slide 2: traffic x revenue matrix, revenue outcome at traffic-drop sites, trend, call-outs and sub-region table.
- More comparisons: movement mix by site class and terrain, Central monthly index / availability / load shedding, availability
  and load shedding by movement group, revenue yield (Rs per GB), YoY (Oct-26 vs Oct-25) by sub-region, top-10 cities by both-down revenue loss.
- No correlation coefficients are used anywhere on this tab.

Files added
- `traffic_revenue_compare.py`  builds the `traffic_revenue` block (slide 1-2 numbers reuse `traffic_revenue.build_traffic_revenue`).
- `static/cross_analysis/js/trafrev.js`, `static/cross_analysis/css/trafrev.css`  the tab (D3, same chart helpers as the other tabs).

Files touched (additive only)
- `static/cross_analysis/js/cross.js`  new tab entry, page header and `pages.trafrev` (calls `TrafRev`).
- `templates/cross_analysis/index.html`  loads trafrev.css / trafrev.js; cross.js version bumped.
- `management/commands/build_cross_data.py`  also writes `traffic_revenue` (needs the Grid Excellence .xlsb, same `--kpi` file as before).
- `data/cross.json`  existing content unchanged; one new key `traffic_revenue` appended.

Refresh with new data: `python manage.py build_cross_data` (needs `pip install pyxlsb`, as for the other KPI pages).
Open it at `#trafrev`. The default landing tab is still Insights; to land on this tab instead, change `'#executive'` / `'executive'` in the `render()` function of `cross.js`.
