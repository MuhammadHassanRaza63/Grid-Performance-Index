# Traffic & Revenue dashboard integration

This archive contains the updated `cross_analysis` Django app package plus the supplied Grid Excellence `.xlsb` source workbook.

## New endpoints

- Dashboard page: `traffic-revenue/` under the existing `cross_analysis` URL prefix.
- JSON API: `api/traffic-revenue/` under the same prefix.
- The existing `cross_analysis:index`, `cross_analysis:data`, and integrated-data endpoints remain in place.

## Install / run

1. Replace the existing `cross_analysis` app directory with the `cross_analysis` directory in this archive (retain your parent Django project and its other apps).
2. Ensure `pyxlsb` is installed in the Django environment. The existing app's `network.py` already imports `pyxlsb`; this dashboard uses the same dependency.
3. Ensure the existing project includes `cross_analysis.urls` in its root URL configuration and serves the app's static files.
4. Run:

   ```bash
   python manage.py build_traffic_revenue
   python manage.py collectstatic
   python manage.py runserver
   ```

5. Open the existing Cross Analysis URL and choose **Traffic & Revenue**, or append `traffic-revenue/` to the current `cross_analysis` URL prefix.

The view also generates `data/traffic_revenue.json` automatically if it is absent or older than the bundled workbook. For workbook updates, replace `data/Network KPI Reports - Grid Excellence v1.1.xlsb` and rerun `python manage.py build_traffic_revenue`.

## Source and calculation details

See `TRAFFIC_REVENUE_VALIDATION.md` for the exact source fields, thresholds, missing-value handling, validation against PPT slides 1–2, and regional comparisons.

## Important archive limitation

The uploaded ZIP contains only the `cross_analysis` app package. It does not include the parent Django project (`manage.py`, settings, root URL configuration, base/site apps, or other app code). This archive therefore updates the supplied app package; it cannot contain or verify the absent parent project. Merge the updated app folder into the full Django project to run the complete site.


## Customer Complaints dashboard replacement

The **Customer complaints** tab now uses the cards, geographic incident map, district/grid rankings, filters, and site-level register from the supplied `GPI_Spatial_Network_Intelligence_Offline.html`. The existing RCTO header, navigation, and site theme remain unchanged. The former complaints/fiber-cut repeat charts on that tab have been replaced.

New assets:
- `static/cross_analysis/css/spatial_dashboard.css`
- `static/cross_analysis/js/spatial_dashboard.js`
- `static/cross_analysis/js/spatial_dashboard_data.js`

The spatial data is embedded locally from the supplied HTML, so this page does not call an external API or map-tile service. It includes the embedded Tracker site coordinates, CPM complaint aggregates, and 2025–2026 FC events. Filters, map layers, site selection, search, and CSV export run in the browser.
