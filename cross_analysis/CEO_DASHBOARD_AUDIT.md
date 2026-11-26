# CEO Dashboard Audit & Regeneration Note

**Reporting window:** January–October 2025 vs January–October 2026  
**Sources:** Network Availability & LS workbook, OFC Breaks Detail workbook, Central RCTO workbook, and existing Grid Excellence workbook/cross-analysis module.

## Executive assessment

The dashboard needs to evolve from KPI reporting into a decision and accountability system. A slight availability improvement does not mean the network is healthy when the LS metric and fiber event volume are deteriorating.

| KPI | Jan-Oct 2025 | Jan-Oct 2026 | Readout |
|---|---:|---:|---|
| Cell availability (average of monthly site means) | 98.228% | 98.368% | +0.140 percentage points |
| LS metric (average of monthly site means) | 3.207 | 3.713 | +0.506; deterioration if lower is better |
| OFC register events, all classifications | 5,078 | 6,690 | +31.7% |
| OFC-classified events | 4,469 | 5,484 | +22.7% |
| CRR complaint tickets | — | 6,952 | Jan-Oct 2026 |

## Top and bottom signals

- Highest availability: Central-4 (98.839%).
- Lowest availability: Central-5 (97.922%).
- Largest availability decline: Central-1 (-0.109 pp).
- Highest LS metric: Central-6 (5.509); its YoY change is +0.981.
- Highest routed complaint volume: FOPs C1 (1,702); next FOPs C5 (1,648).
- Highest complaint rate per 1,000 sites: FOPs C1 (1390.5); lowest: FOPs C4 (527.3).
- Highest OFC register event concentration: Central-1 (3,468), then Central-5 (1,532). This is geographic grouping, not proof of FOPs ownership.

## Audit: what is missing and who must provide it

| Missing control/data | Why it matters | Accountable data owner to nominate |
|---|---|---|
| Monthly frozen snapshots for down cells, zero traffic, 3 Basics | Cannot prove Q3-to-October persistence or time-to-resolution | Grid / Central FOPS reporting owner |
| Site ID and cell ID on every complaint | Enables complaint-to-availability/LS/OFC correlation | RCTO / Customer Care data owner |
| OFC RCA, delay reason, restoration timestamp, vendor SLA | Enables vendor ranking and root-cause attribution | OFC / Transmission / Vendor management |
| Incident ID linking OFC, outage, site and complaint | Prevents unrelated events being correlated | NOC / FOPS / Transmission data owners |
| Action owner, due date, closure evidence, overdue flag | Enables management accountability | Each operational team lead |
| Traffic, revenue and affected-customer impact per incident | Converts network issue counts into business impact | Commercial / BI / Network Performance |
| Standard definitions and units for LS, duration, outage minutes | Prevents misleading comparisons | KPI governance / data steward |

## Data integrity rules applied

1. CRR E2E is used as the canonical complaint view. CRR NOMC overlaps on ticket IDs and must not be added to E2E totals.
2. CRS service requests are kept separate from CRR complaint totals.
3. Complaints are mapped to teams using the recorded Routing Team. OFC is grouped by Sub-Region; the geography-to-team comparison is contextual only.
4. Availability and LS comparisons use Jan-Oct monthly means for both years. Site populations vary month to month; this is not a fixed-cohort comparison.
5. OFC event counts include OFC, Non-OFC and unknown classification unless a chart explicitly says OFC-classified.
6. Missing identifiers and RCA fields are surfaced as data-quality warnings, not silently imputed.

## Recommended management actions

- **Central-1:** Validate the unusually high OFC register volume and complaint burden; split by vendor, OFC/non-OFC, event severity, section, and restoration duration before assigning responsibility.
- **Central-5:** Prioritize availability and repeat-complaint root-cause review; identify the specific sites/cells behind the lowest availability.
- **Central-6:** Launch an LS and power resilience review; compare DG operational status, backup profile, and monthly LS at site level.
- **FOPs C1/C5:** Review routed complaint mix, repeat sites, re-opened tickets, and resolution quality; volume alone is not a performance verdict.
- **Central-4 / FOPs C4:** Capture practices from the strongest signals and test whether they are transferable.

## Limitations

- OFC event records do not prove incident ownership or root cause where fields are missing.
- The complaint workbook contains overlapping reporting tabs; duplicate tabs are not independent populations.
- Current snapshots do not establish historical issue persistence without monthly frozen snapshots.
- Revenue, traffic, and outage impact are not consistently joined at incident level.
- A team score should not be published until workload, site population, severity, ticket mix, and data completeness are normalized.
