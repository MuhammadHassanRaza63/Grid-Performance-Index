# Dashboard app: fixes (plots visible + every page on its own URL)

## Why plots were not visible
1. `templates/site/dashboards.html` was the **Grid Excellence** page (needs `grid_report/...` files and its own data), so the RCTO
   dashboards got no `DATA` and drew nothing. Rebuilt it for this app (D3 + ApexCharts, `kpi.js`, `app.js`, `scorecard.js`, `quality.js`, `boot.js`).
2. `urls.py` / `views.py` did not have the routes the templates link to (`dashboard_page`, `central_page`, `integrated`) -> NoReverseMatch -> blank/500.
3. ECharts / ApexCharts only came from a CDN. Local copies are now in `static/dashboard/js/` and loaded from there (works offline).
4. `central.html` was missing `kpi.js` ("KPI is not defined").
5. L-3 TAT sheet: column `Routing Team` is empty in the workbook -> TAT dashboards crashed. Now falls back to the `Team` column.
6. Cities with no routing team (CRR/CRS/TAT sheets) crashed `metrics.compute` -> skipped.

## One page = one URL
| URL | Page |
|---|---|
| `/` | landing (module cards) |
| `/dashboards/` | redirects straight to `/dashboards/complaints/` (no chooser page); other dashboards are one click away in the top tab bar |
| `/dashboards/complaints/ fops/ drivers/ scorecard/ crr/ crs/ tat/` | RCTO dashboards |
| `/dashboards/analysis/` | Critical Analysis |
| `/dashboards/integrated/` | Integrated BI |
| `/complaints/` -> `/complaints/cpm/ crr/ crs/ tat/ compare/` | complaint hub |

Top tabs are real links; the active tab is highlighted. Links to other apps (`grid_report`, `chat_agent`, `cross_analysis`) are
shown only if those apps are installed (`{% optional_url %}` in `templatetags/dash_tags.py`), so they can never break these pages.

## Run
    python manage.py migrate
    python manage.py load_integrated      # ~75 s, loads the 3 xlsx files in dashboard/data/integrated_sources/
    python manage.py runserver
(add `'dashboard'` to INSTALLED_APPS, `path('', include('dashboard.urls'))`, and `CUTS_TARGET = None`, `CUTS_TARGET_SOURCE = ''` to settings if missing)

## Landing page update
- Hero background (`static/site/img/hero-telecom.svg` + `hero-telecom-light.svg`): replaced the tower artwork with a global network visual (dotted globe, connection arcs, fibre light streaks). Dark and light themes both updated.
- Hero flow pills: added `05 Operational Efficiency KPIs` after Customer Complaints (`templates/site/portal.html`).
- Module cards order is now: Grid Excellence → Customer Complaints → Cross (Critical) Analysis → Z Chatbot (`landing.py`, `portal()`).
- "Built around the network" tiles order: Cell availability → Power and load shedding → Fiber cuts → Customer complaints.
- Hero can now use a real photo: put `hero-bg.jpg` (and optionally `hero-bg-light.jpg`) in `static/site/photos/`; it replaces the illustration in both themes automatically.
- Landing title changed from "Central RCTO" to "Network Performance Excellence" (two lines, `templates/site/portal.html`); globe artwork shifted right so it does not overlap the title.
- (superseded by the next item) Hero background was the supplied "Futuristic 5G City Network at Night" photo (`static/site/photos/hero-bg.png`, byte-identical to the upload). No veil, fade or filter is applied in either theme; hero text uses light colours so it stays readable on the photo. Delete the file to go back to the globe illustration.
- Hero photo recoloured to match the site palette: `hero-bg.jpg` (dark theme, emerald/lime green) and `hero-bg-light.jpg` (light theme, soft mint). Both are the supplied image with the blue shifted to green; the red tower and pink road lights stay. Normal theme text colours and a light left-hand veil keep the title readable.
- Hero polish: light-theme photo made richer (less washed out); the five flow cards are now solid, larger and high-contrast in both themes (dark glass + lime border in dark, white + green border in light); light-theme left veil strengthened for title readability; cards wrap on screens under 1100px.

## 2026-11-24 · KPI cards update
- "pp" replaced by "%" on every KPI card / delta (kpi.js, app.js, scorecard.js, central.js, quality.js, landing.py).
- "r" label removed from the story chips, sub-region mini cards, tooltips and badges (values kept).
- Complaints, OFC cuts, load shedding and outage cards: a fall (negative) now shows a green sign; a rise is red.
- Availability & LS page: last card "Complaints at sites under 95% availability" replaced by "Customer Complaints" (total, monthly line, MoM).
