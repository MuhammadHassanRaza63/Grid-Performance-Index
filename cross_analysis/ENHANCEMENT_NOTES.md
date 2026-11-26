# Cross Analysis enhancement notes

## What changed
- Added Availability & LS page: MTD/YTD cell availability, YTD 2025 vs YTD 2026 load shedding, Voice/Data/Revenue year-on-year comparison by Central grid.
- Added 3 Basics & Cell Issue page: 3 Basics issue mix by Central team, Down Cells and Zero Traffic grid comparison, plus detailed registers.
- Preserved existing complaints, OFC cuts, repeat/chronic, grid ranking and FOPs pages.
- Added glossy chart cards and hover treatment; chart legends are clickable and toggle series visibility using the existing D3 chart framework.

## Source and scope
- Workbook snapshot is October 2026.
- Workbook-derived performance metrics are taken from `Grid Performance Dash`.
- 3 Basics team issue counts are taken from `3 Basics Graph`.
- Down-cell and zero-traffic detail is taken from their respective workbook sheets.
- Existing complaints/OFC repeat analysis is retained from the supplied `cross_analysis/data/cross.json` and its analysis logic.

## Important interpretation limits
- The workbook provides YTD 2025 vs YTD 2026 comparisons for LS, Voice, Data and Revenue, but the supplied workbook does not provide a comparable 2025 customer-complaint history. Complaint repeat analysis therefore remains Jan-Oct 2026 (H1/Q3/October).
- The workbook's `Down Cells` headings appear inconsistent with their row values: the `Down Technology` field contains numeric duration-like values, while `Fault Duration` contains categorical values such as 2G/3G. The dashboard maps these by observed value type (numeric duration in hours, categorical technology) and retains this caveat rather than silently trusting the swapped labels.
- Down Cells and Zero Traffic are point-in-time workbook registers, not a historical monthly event log. The dashboard does not claim that a listed issue persisted from Q3 into October unless the source itself has a repeat indicator.
- Zero Traffic `Repetitive W43` and Down Cells status/RCA are displayed as provided; blank RCA/action fields are not inferred.
- The Grid Performance Dash sheet supplies aggregate Central and Central-1 to Central-6 values; grid comparisons use those six grid rows.
- Charts use the existing D3 chart framework already loaded by the application. No unverified ApexCharts/Apache ECharts CDN dependency was introduced.

## Deploy
Replace the existing `cross_analysis` app folder with the folder in this archive, then collect static files and restart/reload the Django application as usual.


## CEO intelligence regeneration (2026-11)
- Added a CEO Brief landing page with top/bottom performance, year-over-year comparisons, team/geography scorecard and data-quality audit.
- Added reproducible `executive.py`; the `build_cross_data` management command now regenerates the executive layer from the RCTO, OFC and availability source workbooks.
- Canonical complaint input defaults to `CRR - E2E & REGIONS`. CRR NOMC is overlapping and must not be summed; CRS service requests remain separate.
- Added `CEO_DASHBOARD_AUDIT.md` with management findings, ownership gaps, integrity rules and recommended actions.
- Chart series legends are interactive; clicking a legend item toggles that series.
- Existing D3 chart framework is retained to avoid adding an unverified external chart-library dependency.

## Update (Nov 2026): empty pages + glossy KPI cards
- `cross.json` had no `network` block, so *Availability & LS* and *3 Basics* were empty. New `network.py` reads the Grid Excellence `.xlsb`; `build_cross_data` now has `--kpi` (needs `pip install pyxlsb`). The shipped `cross.json` already contains it.
- KPI cards: glossy/shine style, animated sparklines, hover on the line shows month, value and change vs previous month. Cards with no series (Open KPI issues) show a breakdown on hover.
- Insights cards now use real workbook values (no hard-coded fallbacks). `python manage.py build_cross_data` also needs `--kpi` path or the file in `data_files/`.

## Customer Complaints dashboard — platform visual alignment

- Reworked the Customer Complaints page heading, filter bar, KPI cards, map panel, rankings, and incident register to follow the shared Cross Analysis design system and theme tokens.
- Matched the existing platform typography, card surfaces, borders, spacing, control styles, and responsive breakpoints for both light and dark themes.
- Updated the page asset versions to invalidate stale browser/static caches after deployment.
- Improved the dashboard's missing-data message so a missing or malformed local data asset is identified more clearly.
- The other existing dashboard pages and their calculations were left unchanged.
