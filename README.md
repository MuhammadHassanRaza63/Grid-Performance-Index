# RCTO Central Performance Hub (Django) + Z Chatbot

One project, three modules on one landing page: **RCTO Central** (`/dashboards/`), **Grid Excellence** (`/grid/`) and **Z Chatbot** (`/chat/`), sharing one database, one theme (dark / light) and one navigation.

## Z Chatbot (app `chat_agent`)
Text-to-SQL assistant: a plain-English question is routed to the right tables, turned into a read-only SQL query by Groq (`openai/gpt-oss-120b`), run on the project database and answered with a filterable / exportable table and an executive summary.
```
pip install -r requirements.txt
cp .env.example .env            # put your GROQ_API_KEY in .env
python manage.py runserver      # chatbot at /chat/
```
- The 16 chatbot tables (`chat_agent_*`, `grid_*`) already sit in `db.sqlite3`. To reload them from the Excel files in `chat_agent/data/`: `python manage.py load_chat_data`.
- Database: sqlite by default (same file as the dashboards). To use PostgreSQL instead set `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_HOST` (and `pip install psycopg2-binary`), run `migrate` and `load_chat_data`; the chatbot adapts its SQL dialect automatically.
- Generated SQL is validated (single SELECT/WITH only) and executed on a read-only connection. `POST /chat/api/` takes `{"query": "..."}` and needs the CSRF token (the page sends it).
- Secrets live in `.env` (git-ignored): `GROQ_API_KEY`, optional `GROQ_MODEL`.

Company site for RCTO Central: a landing page plus four dashboards that tie customer complaints to OFC (fiber) cuts, cell availability and load shedding, month by month, for FOPs C1–C6.

## Run
```
pip install -r requirements.txt
python manage.py migrate
python manage.py runserver
```
- `/` landing page (hero, headline numbers, findings, method, sources)
- `/dashboards/` Complaints & Fiber · FOPs C1–C6 · Availability · LS · Fiber · Scorecard (`#complaints`, `#fops`, `#drivers`, `#scorecard`)
- `/admin/` data browser (`createsuperuser` first)

`db.sqlite3` is included, already loaded. For production run `python manage.py collectstatic` and serve `staticfiles/`.

## Monthly update (one step)
Share the Excel files you have: one, two or all of them. Each file updates only the cards and plots it feeds; everything else stays as it is.

| File | What it updates |
|---|---|
| Central-RCTO | complaint cards and plots (Complaints & Fiber, Cross Analysis, 3D map, complaints map) |
| OFC breaks | fiber cut and outage cards and plots (Complaints & Fiber, Cross Analysis, 3D map) |
| Grid Excellence workbook | Grid Performance, Grid Analysis, availability, load shedding, traffic, revenue, scores, LTE |
| CTR Saving Activities | the CTR page |

A complaints or OFC file may hold only the new month or the whole year; the file names do not matter. Files can end in different months: every card shows the month of its own file, and a plot that joins two files uses the months both have.

Use one of these:
- Press **Upload data** on the home page (or open `/update/`) on the PC that holds the project (staff sign-in), choose the files, press **Update the dashboards**.
- Put the files in `monthly_inbox/` , double-click `UPDATE_DASHBOARD.bat` and press 1 (the same as `python manage.py monthly_update`; add `--check` to only check the files).

The update checks the files, makes a backup, merges the new month, rebuilds the dashboards the files feed and checks the result. If anything fails, the previous data is put back. Backups and logs are in `monthly_inbox/backup/`.

### What is compared
The months in the data decide, on every page (`compare()` in `monthly_update/sources.py`, `dashboard/static/site/js/period.js`):

| Last month in the data | Comparison |
|---|---|
| January | nothing before it in 2026: the change is a dash, the year comparison stays |
| February, March | the last two months (there is no 2026 quarter before Q1) |
| Quarter complete (Jun, Sep, Dec) | the quarter before vs this quarter, e.g. Q2 vs Q3 |
| First month of a quarter (Apr, Jul, Oct) | the quarter before vs that month, e.g. Q3 vs Oct |
| Second month of a quarter (May, Aug, Nov) | the last two months, e.g. Oct vs Nov |

Quarter values are monthly averages. A series with a missing month gets a dash, not a wrong average. Grid scores are the exception: the Grid workbook holds them for its own month and the month before only.

### Test with an older month
Share a file that ends in an older month (from January; the Grid workbook from February). Example: an OFC file up to August moves only the fiber cut cards and plots to August; complaints and the Grid pages stay on their month. The newest data is kept. Back to the newest data: the button on `/update/`, or `python manage.py monthly_update --back`.

The check names every problem before anything changes: a file or a column that is missing, months without rows, no 2025 rows, fewer fiber cuts than the file in use, a skipped month.

### After a change in the code
`python manage.py monthly_update --rebuild` checks the project, builds every dashboard again from the files in use, checks the result and collects the static files; on a failure the previous data is put back. Only one part: `--rebuild ofc` (or `complaints`, `grid`, `ctr`). `UPDATE_DASHBOARD.bat` has a menu for all of this. Do not change code while an update runs.

For the live site: `python manage.py monthly_update --live` loads the live database (`DEPLOY_DATABASE_URL` in `.env`), then commit and push the changed JSON / JS files.

Limits:
- The dashboards compare 2025 with 2026. Files for 2027 are refused until the code supports a new year.
- The chatbot tables are not part of this update: use `load_chat_data`.
- `/dashboards/integrated/` and `/cross/traffic-revenue/` stay on October 2026.
- The month of each file and the names of the files in use are in `monthly_update/sources.json`.

## Load / refresh data
```
python manage.py load_data --complaints <consolidated.xlsx> --ofc2026 <2026_OFC.xlsx> \
       --ofc2025 <2025_OFC.xlsx> --availability <Network_Availability_with_LS.xlsx>
python manage.py check_dashboard <RCTO_Central_dashboards.html>
```
`load_data` reloads the tables and recomputes the snapshot every number on the site is read from. `check_dashboard` compares the computed data with the reference HTML value by value (the extra Scorecard block exists only here and is not compared).

## Definitions
- Complaints: tab `CPM - NOMC-E2E-REGIONS`, by `Month#`; FOPs team = `Routing Team` (C1–C6); region = `Sub Region`.
- OFC cuts: rows flagged OFC, by month of `Date`; a site is "on a cut section" if its id appears in the sections text.
- Availability / load shedding: plain mean over sites per month; correlations are Pearson r on monthly values.
- Cuts target 590/month: Grid Performance Excellence report.
- Scorecard conventions (added here, not in the reference): r wording thresholds 0.3 / 0.5; minimum 30 sites per bucket cell, 10 per attribute group; restoration time = median `Duration`; "DG Khan" is merged with "Dera Ghazi Khan" in city movers only.

## 2025 vs 2026
The OFC break logs and the availability / load-shedding file cover 2025 and 2026, so those figures are compared with the same months of 2025 (landing stats, scorecard table, fiber restoration, year-on-year charts). The complaints file covers 2026 only, so complaint figures are not compared with 2025. To add them, load a 2025 complaints file and the comparison can be extended.

## Target line
`CUTS_TARGET` in `config/settings.py` (590, from the Grid Performance Excellence report) draws the target line on the complaints dashboard and scorecard. Set it to `None` to hide every target everywhere. The landing page shows no target.

## Design
Glass design system with a **dark / light theme switch** (button in the landing nav, footer and dashboards bar; choice is remembered in the browser, default dark).
- Every colour is a token at the top of `dashboard/static/site/css/site.css` (`:root` = dark, `:root[data-theme="light"]` = light). Charts and cards read the same tokens.
- Artwork: `site/img/bg-page.svg` (dark canvas), `bg-hero.svg` / `bg-hero-light.svg` (hero scene per theme), `card-complaints|fops|drivers|scorecard.svg` (dashboard cards), logo files.
- Real photos: put `hero.jpg` and/or `card-complaints.jpg`, `card-fops.jpg`, `card-drivers.jpg`, `card-scorecard.jpg` (.webp/.png also work) in `dashboard/static/site/photos/`; they replace the illustrations automatically.
- Official logo: put `company-logo.svg` or `.png` in `dashboard/static/site/brand/`, it replaces the wordmark in the footer.
- No CDN (D3 is vendored). Font: Calibri (Carlito fallback).

## Grid Excellence module (merged)
The Grid report project is now the `grid_report` app, mounted at `/grid/` and linked from the landing page ("Modules" section).
- `/grid/` module landing · `/grid/report/` Grid dashboard · `/grid/analysis/` Analysis lab · `/grid/data.json`
- Data: `grid_report/data/report.json` (rebuild with `python manage.py import_workbook <Network_KPI_Report.xlsb>`)
- Look: `grid_report/static/grid_report/css/grid-theme.css` maps the Grid tokens to the RCTO theme; dark/light switch is shared (`rcto-theme`).
- Charts use ApexCharts from cdnjs (needs internet), as in the original Grid project.

## Standed Database module (merged)
The `standing-database` project is now the `standing` package (apps `standing.core`, `network`, `kpis`, `ops`, `ingestion`, `opex`, `web`), mounted at `/standing/` and shown as "Standed Database". On the landing page it is the full-width bar at the top of the modules section, above the four network tiles and the four module cards; its numbers (sites, grids, last update) are cached for an hour and refreshed by every import.
- `/standing/` Central Database · `/standing/grids/` · `/standing/sites/` · `/standing/sites/<id>/` · `/standing/api/...`
- Fuel & CP is a Cross Analysis page at `/cross/fuel-cp/`; import its workbook with `python manage.py import_fuel_cp "<NWD Network COST workbook.xlsb>"`.
- Grids are counted only when at least one of their sites is not "Dismantled/Locked" (COA Info): 47, as in Grid Excellence (C1007 and C1009 hold one dismantled site each).
- Admin › User scopes limits a user to sub-regions or grids. Fuel & CP exposes only the aggregate areas covered by a sub-region scope and denies grid-only scopes.
- Data: `python manage.py import_standing "<Network KPIs Report ... .xlsb>"` (Tracker sheet + operational sheets). It is not `import_workbook`: that name is the Grid module's command. For the live site, run it with `DATABASE_URL` set to the live database.
- Fuel & CP aggregates: `python manage.py import_fuel_cp "<NWD Network COST (Fuel+CP) Till Nov'26.xlsb>"`. This imports the summary and monthly trend sheets only; it does not import the per-site `Detailed` sheet.
- Its results are cached in the `django_cache` table (made by its migrations), so an import from a laptop shows on the site straight away.

## Sign-in (whole site)
Every page, the landing page (`/`) included, needs a signed-in user: the site opens on the sign-in page `/login/`, and a signed-out visitor who asks for a module is sent to `/login/?next=<page>` (`config/loginrequired.py`). After sign-in they land on the page they asked for, or on the landing page.
- The sign-in page is `standing/web/templates/web/login.html` (tower picture, module list and the username/password form). **Sign out** is in the landing page header (not in the Standed Database sidebar).
- One sign-in page for the whole site: `/login/`; `/logout/` signs out. `/standing/login/` forwards to `/login/`.
- There is no self sign-up: an admin makes accounts in Django admin (`/admin/` › Users) or with `python manage.py createsuperuser`.
- Left open on purpose: `/admin/` (its own staff sign-in), `/static/`, and the ElevenLabs voice webhooks `/chat/voice/query/` and `/chat/voice/health/` (they check `X-Voice-Secret`).

## Same feel in both modules
The RCTO dashboards use the same layout as the Grid module: sticky command bar (brand · tabs · tools, then a controls row), compact 14px type, 1500px canvas, gradient KPI cards, glass cards. Overrides live at the end of `dashboard/static/dashboard/css/dashboard.css`.
Fullscreen works on every page (portal, RCTO, Grid, Analysis) and stays on when moving between them; every page that can be opened inside the fullscreen frame carries `@xframe_options_sameorigin`. New pages need the same decorator and `{% include ".../_fs.html" %}`.

## Deploy on Azure App Service (Linux, Python 3.12)
1. Portal: Create Web App -> Runtime Python 3.12, Linux, plan B1.
2. Configuration > Application settings: `SECRET_KEY` (long random), `DEBUG=False`, `ALLOWED_HOSTS=<app>.azurewebsites.net`,
   `CSRF_TRUSTED_ORIGINS=https://<app>.azurewebsites.net`, `DASHBOARD_USER`, `DASHBOARD_PASSWORD`, `SQLITE_PATH=/home/db.sqlite3`,
   `SCM_DO_BUILD_DURING_DEPLOYMENT=true`. Configuration > Startup command: `bash startup.sh`.
3. Overview > Download publish profile. In GitHub repo > Settings > Secrets > Actions add `AZURE_WEBAPP_PUBLISH_PROFILE` (file content) and `AZURE_WEBAPP_NAME`.
4. Push to `main`; the workflow in `.github/workflows/azure.yml` deploys. Copy `db.sqlite3` once to `/home/db.sqlite3` (Kudu / SSH) so data survives redeploys.

## Chart download
`site/js/chart-export.js` adds a small download button to every chart card (RCTO and Grid). Menu: PNG (4x, high quality) or SVG (vector). Include it on a new page with `<script src="{% static 'site/js/chart-export.js' %}"></script>`.

## Deploy on Vercel
The site runs as one Python function (`config/wsgi.py`); `/static/` is served by Vercel's CDN from `staticfiles/`. Config: `vercel.json`, `.vercelignore`, `.python-version` (3.12).

1. **Database (cloud Postgres).** Vercel cannot use the local Postgres or `db.sqlite3`. Create a free Postgres on **Neon** (Vercel > Storage > Neon, or neon.tech) and copy its connection string.
   Copy the local data once (from a terminal on this PC, with the Neon string in quotes):
   ```
   pg_dump -Fc -d ZeeDashboard -U postgres -h localhost -f zee.dump
   pg_restore --no-owner --no-acl -d "postgres://USER:PASS@HOST/DB?sslmode=require" zee.dump
   ```
2. **Static files.** Before every deploy: `python manage.py collectstatic --noinput`, then commit `staticfiles/`.
3. **Vercel project.** Push this repo to GitHub and import it in Vercel (Framework preset: Other), or run `vercel` from this folder.
   Environment variables (Settings > Environment Variables):

   | Name | Value |
   |---|---|
   | `SECRET_KEY` | long random string (`python -c "import secrets;print(secrets.token_urlsafe(50))"`) |
   | `DATABASE_URL` | the Neon connection string (`...?sslmode=require`) |
   | `DASHBOARD_USER`, `DASHBOARD_PASSWORD` | login for the whole site (company data) |
   | `GROQ_API_KEY` | chatbot |
   | `ALLOWED_HOSTS` | only for a custom domain, e.g. `rcto.example.com` (`*.vercel.app` hosts are added automatically) |
   | `CSRF_TRUSTED_ORIGINS` | only for a custom domain, e.g. `https://rcto.example.com` |
   | `ELEVENLABS_API_KEY`, `VOICE_WEBHOOK_SECRET`, `ELEVENLABS_AGENT_ID` | only if the voice agent is used |

   `DEBUG` stays unset (off).
4. **Monthly data refresh** (on this PC, Excel files in `chat_agent/data/`):
   ```
   python manage.py build_cross_data --map     # Cross Analysis + 3D map data
   python manage.py collectstatic --noinput
   git add -A && git commit -m "Data Nov-26" && git push   # Vercel redeploys
   ```
   Data that lives in the database (RCTO dashboards, chatbot) is loaded into Neon with the same `load_data` / `load_central` / `load_chat_data` commands, run locally with `DATABASE_URL` set to Neon.

Limits to know: a Vercel function bundle must stay under Vercel's Python size limit (pandas + numpy + langchain take most of it; raw Excel/CSV and the 100 MB Grid exports are excluded); a request has a time limit (long chatbot questions can hit it on the free plan); files under `/static/` are public, as on Azure.

## Critical Alarms (weekly Huawei files)

Cross Analysis, tab **Critical Alarms**: alarms, packet loss and TNL drops of Central-1, 4 and 6. Share the two weekly files on the upload page
(`..Critical Alarms_Week_NN_YYYY.xlsx` and `..Transmission Issues_Week_NN_YYYY.xlsx`, one or both). The week comes from the file name and only this
page changes. By hand: `python -m cross_analysis.tools.build_alarms`. The totals of earlier weeks are kept in `cross_analysis/data/alarms.json`.
