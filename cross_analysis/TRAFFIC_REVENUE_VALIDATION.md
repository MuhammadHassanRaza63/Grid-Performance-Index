# Traffic & Revenue dashboard — source validation

## Scope

- PowerPoint reference: **slides 1 and 2 only**.
- Source workbook: `Network KPI Reports - Grid Excellence v1.1.xlsb`.
- Source sheet: `Tracker`.
- Comparison: **Oct-26 vs the average of Jan/Feb/Mar-26**.
- Classification bands from the PowerPoint: traffic **±50 GB/day**; revenue **±Rs 50,000/month**.
- Traffic and revenue units are preserved as **GB/day** and **Rs/month**.

## Data processing

The Tracker contains 7,342 unique numeric site IDs. A site is included in the comparison when it has an October 2026 value and at least one available monthly value in each of the two Q1-26 series (traffic and revenue). The Q1 average is the arithmetic mean of available Jan/Feb/Mar observations; missing months are not imputed. The computed Q1 averages were checked against the workbook's `Q1-26 Data avg` and `Q1-26 Revenue avg` fields for all 7,049 included sites and matched exactly.

- Tracker site IDs: **7,342**
- Analysed sites: **7,049**
- Excluded for insufficient comparison values: **293**
- Duplicate site IDs: **0**
- Invalid/missing site IDs: **0**

The missing-reason counts overlap and therefore must not be added: 272 sites have no Q1 traffic observations, 268 have no Q1 revenue observations, 55 have no October traffic value, and 39 have no October revenue value. A site can be missing more than one required field.

For each site:
1. Calculate Q1 traffic and revenue means from available Jan/Feb/Mar observations.
2. Calculate October minus Q1 mean for traffic and revenue.
3. Classify each delta as down, flat, or up using the PowerPoint bands. Values exactly on a band boundary are flat.
4. Aggregate site counts and delta sums by movement group and sub-region.

## Slide 1 comparison

| Metric | PowerPoint slide 1 | Recalculated from Tracker | Result |
|---|---:|---:|---|
| Analysed sites | 7,049 | 7,049 | Match |
| Both traffic ↓ and revenue ↓ | 1,577 (22%) | 1,577 (22.4%) | Match |
| Both-down traffic change | −343.3K GB/day (−18.9%) | −343.3K GB/day (−18.9%) | Match |
| Both-down revenue change | −Rs 267.6M/month (−16.2%) | −Rs 267.6M/month (−16.2%) | Match |
| Both traffic ↑ and revenue ↑ | 811 (12%) | 811 (11.5%) | Match |
| Both-up traffic change | +129.5K GB/day (+16.1%) | +129.5K GB/day (+16.1%) | Match |
| Both-up revenue change | +Rs 146.8M/month (+21.6%) | +Rs 146.8M/month (+21.6%) | Match |
| Both within bands | 1,156 (16%) | 1,156 (16.4%) | Match |
| Flat-group traffic change | −15.8K GB/day (−1.8%) | −15.8K GB/day (−1.8%) | Match |
| Flat-group revenue change | +Rs 12.0M/month (+1.6%) | +Rs 12.0M/month (+1.6%) | Match |
| Aligned sites | 3,544 | 3,544 (50.3%) | Match |

The regional figures also reproduce the slide 1 table to its displayed precision:

| Sub-region | Both ↓ sites | Both ↓ Δ Rev | Both ↑ sites | Both ↑ Δ Rev | Flat sites | Aligned net Δ Rev | Aligned net Δ Data |
|---|---:|---:|---:|---:|---:|---:|---:|
| Central-1 | 203 | −Rs 35.9M | 138 | +Rs 29.6M | 277 | −Rs 3.9M | −17.8K |
| Central-2 | 377 | −Rs 50.4M | 166 | +Rs 28.8M | 220 | −Rs 19.5M | −66.8K |
| Central-3 | 315 | −Rs 58.4M | 219 | +Rs 35.7M | 240 | −Rs 20.4M | −38.5K |
| Central-4 | 120 | −Rs 16.3M | 75 | +Rs 13.3M | 135 | −Rs 0.8M | −16.7K |
| Central-5 | 445 | −Rs 88.9M | 111 | +Rs 19.3M | 199 | −Rs 67.8M | −85.3K |
| Central-6 | 117 | −Rs 17.6M | 102 | +Rs 20.0M | 85 | +Rs 3.6M | −4.5K |

The both-down, both-up, and flat-group monthly indexed trends also reproduce the values shown on slide 1 (Q1-26 average = 100).

## Slide 2 comparison

| Metric | PowerPoint slide 2 | Recalculated from Tracker | Result |
|---|---:|---:|---|
| Traffic-decline sites | 3,941 | 3,941 | Match |
| Traffic ↓, revenue ↑ | 401; +Rs 65.0M/month | 401; +Rs 65.0M/month | Match |
| Traffic ↓, revenue flat | 1,963; −Rs 13.5M/month | 1,963; −Rs 13.5M/month | Match |
| Traffic ↓, revenue ↓ | 1,577; −Rs 267.6M/month | 1,577; −Rs 267.6M/month | Match |
| Revenue held/up at traffic-drop sites | 60% | 60.0% (2,364 / 3,941) | Match |
| Revenue up without traffic growth | 1,273; +Rs 171.6M/month | 1,273; +Rs 171.6M/month | Match |
| Traffic ↑ but revenue not ↑ | 153; +17.0K GB/day; −Rs 6.5M/month | 153; +17.0K GB/day; −Rs 6.5M/month | Match |
| Revenue ↓ while traffic flat | 116 | 116 | Match |

All nine traffic/revenue matrix cell counts and revenue deltas reproduce the slide 2 matrix. The traffic-drop and three revenue-outcome indexed trends also reproduce the slide 2 values to the displayed precision.

The slide 2 sub-region comparison also reproduces the reference:

| Sub-region | Traffic ↓ sites | Revenue ↑ | Revenue flat | Revenue ↓ | Held / up | Δ Rev (traffic ↓, rev ↑) | Traffic ↑, revenue not ↑ | Revenue ↓, traffic flat |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Central-1 | 500 | 57 | 240 | 203 | 59% | +Rs 13.1M | 14 | 39 |
| Central-2 | 871 | 78 | 416 | 377 | 57% | +Rs 10.2M | 27 | 16 |
| Central-3 | 946 | 102 | 529 | 315 | 67% | +Rs 8.9M | 75 | 24 |
| Central-4 | 457 | 79 | 258 | 120 | 74% | +Rs 8.1M | 12 | 9 |
| Central-5 | 842 | 37 | 360 | 445 | 47% | +Rs 6.1M | 12 | 17 |
| Central-6 | 325 | 48 | 160 | 117 | 64% | +Rs 18.6M | 13 | 11 |


## Discrepancies / limitations

- No metric discrepancy was found between the site-level Tracker calculations and PowerPoint slides 1–2 at the precision shown in the slides.
- The source Tracker has 7,342 site IDs, but 293 do not have sufficient Jan–Mar/October traffic and revenue observations to classify. The PowerPoint denominator of 7,049 is reproduced exactly.
- The workbook's Tracker is the source for the dashboard; the additional operational worksheets are not used to manufacture or substitute traffic/revenue values.
- The source archive provided for the existing application contains the `cross_analysis` Django app package only; it does **not** contain `manage.py`, project settings, root URL configuration, or the other Django apps/templates referenced by this package. Consequently, the app-level code and data can be validated here, but a complete server/browser regression run of the parent Django site cannot be performed from this archive alone.

## Refresh

Place the updated workbook at the configured source path and run:

```bash
python manage.py build_traffic_revenue
```

The dashboard API also rebuilds its JSON cache automatically when the source workbook is newer than the generated JSON.
