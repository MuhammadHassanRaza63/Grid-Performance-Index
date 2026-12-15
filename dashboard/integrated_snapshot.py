"""Integrated cross-source analytics for CPM, CRR, CRS, TAT, availability, LS and OFC."""
from collections import defaultdict
from django.db.models import Count, Max, Sum
from django.db.models.functions import ExtractYear, ExtractMonth
from .models import CentralCase, SiteAvailability, OfcBreak, Snapshot

KEY = "integrated"
MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct"]
SUBS = ["Central I", "Central II", "Central III", "Central IV", "Central V", "Central VI"]
DATASETS = ["CPM", "CRR", "CRS", "TAT"]
TEAMS = [1, 2, 3, 4, 5, 6]


def _sub(value):
    s = str(value or "").strip()
    if s in SUBS:
        return s
    import re
    m = re.search(r"Central\s*[- ]\s*(\d+)", s, re.I)
    if m and 1 <= int(m.group(1)) <= 6:
        return SUBS[int(m.group(1)) - 1]
    return None


def _pearson(a, b):
    pairs = [(float(x), float(y)) for x, y in zip(a, b) if x is not None and y is not None]
    if len(pairs) < 3:
        return None
    xs, ys = zip(*pairs)
    mx, my = sum(xs) / len(xs), sum(ys) / len(ys)
    dx, dy = [x - mx for x in xs], [y - my for y in ys]
    den = (sum(x*x for x in dx) * sum(y*y for y in dy)) ** 0.5
    return round(sum(x*y for x, y in zip(dx, dy)) / den, 3) if den else None


def _mom(current, previous):
    return round((current - previous) * 100 / previous, 1) if current is not None and previous else None


def compute_payload():
    qs = CentralCase.objects.filter(accept_time__year=2026)
    if not qs.exists():
        raise ValueError("No 2026 CentralCase rows found. Run: python manage.py load_integrated")

    monthly = {d: [None] * 10 for d in DATASETS}
    sub_monthly = {d: {s: [0] * 10 for s in SUBS} for d in DATASETS}
    team_monthly = {d: {f"C{t}": [0] * 10 for t in TEAMS} for d in DATASETS}
    cat_monthly = {d: defaultdict(lambda: [0, 0, 0, 0]) for d in DATASETS}
    totals = {d: 0 for d in DATASETS}

    # Database-side aggregation keeps the page payload small even for million-row workbooks.
    base = qs.annotate(y=ExtractYear("accept_time"), m=ExtractMonth("accept_time"))
    for r in base.values("dataset", "m").annotate(n=Count("id")):
        d, m = r["dataset"], r["m"]
        if d in monthly and 1 <= m <= 10:
            monthly[d][m - 1] = int(r["n"])
            totals[d] += int(r["n"])
    # If a dataset has no rows for a month (notably L-3 TAT in Oct 2026),
    # keep that month unavailable rather than converting it to a zero count.
    for r in base.values("dataset", "sub_region", "m").annotate(n=Count("id")):
        d, s, m = r["dataset"], _sub(r["sub_region"]), r["m"]
        if d in DATASETS and s and 1 <= m <= 10:
            sub_monthly[d][s][m - 1] = int(r["n"])
    for r in base.values("dataset", "team", "m").annotate(n=Count("id")):
        d, t, m = r["dataset"], r["team"], r["m"]
        if d in DATASETS and t in TEAMS and 1 <= m <= 10:
            team_monthly[d][f"C{t}"][m - 1] = int(r["n"])
    for d in DATASETS:
        for i in range(10):
            if monthly[d][i] is None:
                for sub in SUBS:
                    sub_monthly[d][sub][i] = None
                for team in TEAMS:
                    team_monthly[d][f"C{team}"][i] = None

    # Q3 (Jul-Sep) category bars with October as a separate line series.
    for r in base.filter(m__in=[7, 8, 9, 10]).values("dataset", "main_tagging", "m").annotate(n=Count("id")):
        d, cat, m = r["dataset"], (r["main_tagging"] or "Not tagged").strip(), r["m"]
        if d in DATASETS:
            cat_monthly[d][cat][m - 7] = int(r["n"])

    # Availability and load-shedding: 2026 Jan-Oct occupy array positions 12..21.
    avail_month = [None] * 10
    ls_month = [None] * 10
    avail_sub = {s: [None] * 10 for s in SUBS}
    ls_sub = {s: [None] * 10 for s in SUBS}
    accum = [[0.0, 0] for _ in range(10)]
    ls_accum = [[0.0, 0] for _ in range(10)]
    sub_accum = {s: [[0.0, 0] for _ in range(10)] for s in SUBS}
    sub_ls_accum = {s: [[0.0, 0] for _ in range(10)] for s in SUBS}
    # Grid-level monthly network averages and site mapping support the H1/Q3/Oct comparison.
    grid_av_accum = defaultdict(lambda: [[0.0, 0] for _ in range(10)])
    grid_ls_accum = defaultdict(lambda: [[0.0, 0] for _ in range(10)])
    site_grid = {}
    for row in SiteAvailability.objects.values("site_id", "grid", "sub_region", "avail", "ls").iterator(chunk_size=2000):
        s = _sub(row["sub_region"])
        grid = str(row["grid"] or "").strip()
        if grid:
            site_grid[int(row["site_id"])] = grid
        avs, lss = row["avail"] or [], row["ls"] or []
        for i in range(10):
            ai, li = i + 12, i + 12
            av = avs[ai] if len(avs) > ai else None
            ls = lss[li] if len(lss) > li else None
            try:
                if av is not None:
                    v = float(av); accum[i][0] += v; accum[i][1] += 1
                    if s: sub_accum[s][i][0] += v; sub_accum[s][i][1] += 1
                    if grid:
                        grid_av_accum[grid][i][0] += v; grid_av_accum[grid][i][1] += 1
            except (TypeError, ValueError):
                pass
            try:
                if ls is not None:
                    v = float(ls); ls_accum[i][0] += v; ls_accum[i][1] += 1
                    if s: sub_ls_accum[s][i][0] += v; sub_ls_accum[s][i][1] += 1
                    if grid:
                        grid_ls_accum[grid][i][0] += v; grid_ls_accum[grid][i][1] += 1
            except (TypeError, ValueError):
                pass
    for i in range(10):
        avail_month[i] = round(accum[i][0] / accum[i][1], 3) if accum[i][1] else None
        ls_month[i] = round(ls_accum[i][0] / ls_accum[i][1], 3) if ls_accum[i][1] else None
        for s in SUBS:
            a, n = sub_accum[s][i]; l, ln = sub_ls_accum[s][i]
            avail_sub[s][i] = round(a / n, 3) if n else None
            ls_sub[s][i] = round(l / ln, 3) if ln else None

    # OFC counts and duration by month/subregion (2026).
    # the OFC log runs to Nov (complaints to Oct): OFC series are 11 months, correlations use Jan-Oct
    ofc_month = [0] * 11
    ofc_duration = [0.0] * 11
    ofc_sub = {s: [0] * 10 for s in SUBS}
    # cuts by the month of their Date (Nov-26: 510); outage minutes by the register's own 'Month' column, the last month (Nov-26) by Date: 149,227 min
    from django.db.models.functions import Coalesce
    ofc_base = OfcBreak.objects.filter(year=2026, ofc_flag__iexact="OFC")
    ofc_qs = ofc_base.annotate(rm=ExtractMonth("date"))
    for r in ofc_qs.values("rm").annotate(n=Count("id")):
        m = r["rm"]
        if m and 1 <= m <= 11:
            ofc_month[m - 1] = int(r["n"])
    for r in ofc_base.annotate(rm=Coalesce("report_month", ExtractMonth("date"))).values("rm").annotate(duration=Sum("duration_min")):
        m = r["rm"]
        if m and 1 <= m <= 11 and r["duration"] is not None:
            ofc_duration[m - 1] = round(float(r["duration"]), 1)
    # the last month of the log (Nov-26) counts the cuts dated in it, like the OFC cuts card: 149,227 min (cut off, not rounded)
    last = ofc_base.aggregate(x=Max("report_month"))["x"]
    if last and 1 <= last <= 11:
        dsum = ofc_base.filter(date__month=last).aggregate(x=Sum("duration_min"))["x"]
        if dsum is not None:
            ofc_duration[last - 1] = float(int(dsum))
    for r in ofc_qs.values("sub_region", "rm").annotate(n=Count("id")):
        s, m = _sub(r["sub_region"]), r["rm"]
        if s and m and 1 <= m <= 10: ofc_sub[s][m - 1] = int(r["n"])

    # Subregion-level CPM MoM and the cross-dataset team distribution.
    sub_payload = {}
    for s in SUBS:
        cp = sub_monthly["CPM"][s]
        sub_payload[s] = {
            "complaints": cp, "availability": avail_sub[s], "ls": ls_sub[s],
            "mom_oct": _mom(cp[9], cp[8]), "ofc": ofc_sub[s],
            "datasets": {d: sub_monthly[d][s] for d in DATASETS},
        }

    team_totals = {d: [sum(v for v in team_monthly[d][f"C{t}"] if v is not None) for t in TEAMS] for d in DATASETS}
    team_corr = {}
    for a in DATASETS:
        team_corr[a] = {b: _pearson(team_totals[a], team_totals[b]) for b in DATASETS}

    q3_oct = {}
    for d in DATASETS:
        cats = cat_monthly[d]
        ordered = sorted(cats, key=lambda c: sum(cats[c]), reverse=True)[:10]
        q3_oct[d] = {
            "categories": ordered,
            "jul": [cats[c][0] for c in ordered],
            "aug": [cats[c][1] for c in ordered],
            "sep": [cats[c][2] for c in ordered],
            "oct": [cats[c][3] if monthly[d][9] is not None else None for c in ordered],
        }

    series = {d: monthly[d] for d in DATASETS}
    series.update({"Availability %": avail_month, "Load shedding (h)": ls_month,
                   "OFC events": ofc_month[:10], "OFC duration (min)": ofc_duration[:10]})
    corr = {a: {b: _pearson(series[a], series[b]) for b in series} for a in series}

    # H1 / Q3 / October comparison. Complaint and team figures are monthly averages,
    # not raw period totals, so periods of different lengths remain comparable.
    PERIODS = [("H1", "H1 · Jan–Jun", list(range(0, 6))),
               ("Q3", "Q3 · Jul–Sep", list(range(6, 9))),
               ("Oct", "October", [9])]
    def _period_avg(values, indexes):
        valid = [float(values[i]) for i in indexes if i < len(values) and values[i] is not None]
        return round(sum(valid) / len(valid), 2) if valid else None

    period_datasets = {d: [_period_avg(monthly[d], ix) for _, _, ix in PERIODS] for d in DATASETS}
    period_teams = {d: {f"C{t}": [_period_avg(team_monthly[d][f"C{t}"], ix) for _, _, ix in PERIODS]
                        for t in TEAMS} for d in DATASETS}

    grid_complaints_monthly = defaultdict(lambda: [0] * 10)
    for r in base.values("site_id", "dataset", "m").annotate(n=Count("id")):
        if r["dataset"] == "CPM" and r["site_id"] in site_grid and 1 <= r["m"] <= 10:
            grid_complaints_monthly[site_grid[r["site_id"]]][r["m"] - 1] += int(r["n"])
    grid_names = sorted(set(grid_complaints_monthly) | set(grid_av_accum) | set(grid_ls_accum))
    grid_names = sorted(grid_names, key=lambda g: sum(grid_complaints_monthly[g]), reverse=True)[:12]
    grid_payload = {"labels": grid_names, "complaints": {}, "availability": {}, "ls": {}}
    for grid in grid_names:
        grid_payload["complaints"][grid] = [_period_avg(grid_complaints_monthly[grid], ix) for _, _, ix in PERIODS]
        grid_payload["availability"][grid] = []
        grid_payload["ls"][grid] = []
        for _, _, ix in PERIODS:
            av_total = sum(grid_av_accum[grid][i][0] for i in ix)
            av_count = sum(grid_av_accum[grid][i][1] for i in ix)
            ls_total = sum(grid_ls_accum[grid][i][0] for i in ix)
            ls_count = sum(grid_ls_accum[grid][i][1] for i in ix)
            grid_payload["availability"][grid].append(round(av_total / av_count, 3) if av_count else None)
            grid_payload["ls"][grid].append(round(ls_total / ls_count, 3) if ls_count else None)

    period_comparison = {
        "periods": [{"key": k, "label": label, "months": len(ix)} for k, label, ix in PERIODS],
        "datasets": period_datasets,
        "teams": period_teams,
        "grids": grid_payload,
        "network": {
            "availability": [_period_avg(avail_month, ix) for _, _, ix in PERIODS],
            "ls": [_period_avg(ls_month, ix) for _, _, ix in PERIODS],
            "cpm_per_month": period_datasets["CPM"],
        },
    }

    return {
        "meta": {"months": MONTHS, "subregions": SUBS, "teams": [f"C{t}" for t in TEAMS],
                 "datasets": DATASETS, "availability_unit": "%", "ls_unit": "hours",
                 "period": "Jan-Oct 2026", "q3": "Jul-Sep 2026", "october": "Oct 2026",
                 "available_months": {d: [MONTHS[i] for i, v in enumerate(monthly[d]) if v is not None] for d in DATASETS}},
        "kpis": {"CPM": totals["CPM"], "CRR": totals["CRR"], "CRS": totals["CRS"], "TAT": totals["TAT"],
                 "availability": avail_month[9], "ls": ls_month[9], "ofc": sum(ofc_month),
                 "sites": SiteAvailability.objects.count()},
        "monthly": monthly, "subregions": sub_payload,
        "teams": {"monthly": team_monthly, "totals": team_totals, "correlation": team_corr},
        "q3_oct": q3_oct, "correlation": corr,
        "period_comparison": period_comparison,
        "network": {"availability": avail_month + [None], "ls": ls_month + [None], "ofc": ofc_month,
                    "ofc_duration": ofc_duration, "months": MONTHS + ["Nov"]},
    }


def refresh():
    payload = compute_payload()
    Snapshot.objects.update_or_create(key=KEY, defaults={"payload": payload})
    return payload
