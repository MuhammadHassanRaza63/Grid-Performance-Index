# Integrated Business Intelligence

## Added to the existing RCTO Central Django app
- New page: `/dashboards/integrated/` (Integrated BI navigation tab)
- Subregion analysis: selected complaint dataset, monthly complaints, availability %, load-shedding hours, and Sep-to-Oct MoM comparison.
- Routing team analysis: C1-C6 workload for CPM, CRR, CRS and L-3 TAT, plus team-level correlation matrix.
- Q3 vs October: Jul/Aug/Sep columns and October line for the top 10 Main Tagging categories in each dataset.
- Cross-source monthly correlation: CPM, CRR, CRS, TAT against availability, load shedding, OFC event counts and OFC duration.
- Existing dashboard pages, styling and models are retained.

## Load the current source workbooks
The three supplied Excel workbooks are bundled in `dashboard/data/integrated_sources/`. From the Django project root, run:

```bash
python manage.py load_integrated
```

Or provide explicit paths:

```bash
python manage.py load_integrated --complaints "dashboard/data/integrated_sources/Central-RCTO(1).xlsx" --availability "dashboard/data/integrated_sources/Network_Availability_with_LS_Jan25_-_Oct26_LABELED.xlsx" --ofc "dashboard/data/integrated_sources/OFC_Breaks_Detail_2025_2026_Merged.xlsx"
```

The command imports CPM/CRR/CRS/TAT into `CentralCase`, imports 22 months of site availability and LS into `SiteAvailability`, imports OFC events for 2025 and 2026, and refreshes the integrated snapshot.

## Data definitions / limitations
- The analysis period for complaint comparisons is Jan-Oct 2026. The supplied L-3 TAT tab contains records only through 29 Sep 2026; October is explicitly null / unavailable, not zero.
- Q3 means July-September 2026; October is shown as a separate line series.
- Subregion and routing-team charts use source labels mapped to Central I-VI and C1-C6.
- OFC counts include rows explicitly classified as `OFC`; `Non OFC` rows are excluded from OFC event correlations.
- Availability and load-shedding values are site-level monthly averages.
- Correlation is Pearson association over monthly observations; it does not establish causation.
- Missing source values remain missing and are not interpreted as zero.
- L-3 TAT routing-team mapping uses the workbook's `Routing Team` column, not the separate `Team` column.

## Supplied source coverage checked during this update
- CPM: 6,953 rows (Jan 1-Oct 31, 2026)
- CRR: 6,952 rows (Jan 1-Oct 31, 2026)
- CRS: 5,826 rows (Jan 1-Oct 31, 2026)
- L-3 TAT: 4,663 rows (Jan 1-Sep 29, 2026; no October rows)
- Availability / LS: 7,335 site records, 22 months (Jan 2025-Oct 2026)
- OFC source: 2025 and 2026 merged workbook; event records are classified as OFC / Non-OFC / other RCA status.
