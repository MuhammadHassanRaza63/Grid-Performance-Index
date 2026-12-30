"""Traffic & Revenue analytics built from the Grid Excellence .xlsb Tracker sheet.

Source basis: site-level monthly Data (GB/day) and Revenue (Rs/month) series.
Classification: Nov-26 minus the mean of available Jan/Feb/Mar-26 observations.
Thresholds are the bands stated on PPT slides 1-2: +/-50 GB/day and +/-Rs 50,000/month.
"""
from __future__ import annotations

import datetime as dt
import json
import math
from collections import Counter, defaultdict
from pathlib import Path

MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov"]
TRAFFIC_BAND_GB_DAY = 50.0
REVENUE_BAND_RS_MONTH = 50_000.0
EXCEL_EPOCH = dt.datetime(1899, 12, 30)


def _number(value):
    if isinstance(value, (int, float)) and math.isfinite(float(value)):
        return float(value)
    return None


def _month_key(value):
    number = _number(value)
    if number is None or not 40000 < number < 60000:
        return None
    date = EXCEL_EPOCH + dt.timedelta(days=number)
    return (date.year, date.month)


def _rows(workbook, sheet_name):
    with workbook.get_sheet(sheet_name) as sheet:
        return [[cell.v for cell in row] for row in sheet.rows()]


def _find_month_block(headers, anchor):
    """Return date-header indexes immediately preceding a YTD/Q1 anchor."""
    try:
        anchor_index = headers.index(anchor)
    except ValueError as exc:
        raise ValueError(f"Tracker header not found: {anchor}") from exc
    indexes = list(range(anchor_index - 25, anchor_index))
    if indexes[0] < 0 or any(_month_key(headers[i]) is None for i in indexes):
        raise ValueError(f"Expected 25 monthly date columns before {anchor}")
    return {_month_key(headers[i]): i for i in indexes}


def _mean_present(row, indexes):
    values = [_number(row[i] if i < len(row) else None) for i in indexes]
    values = [value for value in values if value is not None]
    return sum(values) / len(values) if values else None


def _sum(items, key):
    return sum(item[key] for item in items)


def _impact(items, key):
    return round(_sum(items, key), 2)


def _classify(delta, band):
    if delta < -band:
        return "down"
    if delta > band:
        return "up"
    return "flat"


def build_traffic_revenue(xlsb_path):
    """Build JSON-serializable dashboard data from Tracker, without synthetic values."""
    from pyxlsb import open_workbook

    with open_workbook(str(xlsb_path)) as workbook:
        tracker = _rows(workbook, "Tracker")

    header_row_index = None
    for i, row in enumerate(tracker):
        if "Site" in row and "Sub-Region" in row and "Grid" in row:
            header_row_index = i
            break
    if header_row_index is None:
        raise ValueError("Could not locate Tracker header row (Site / Sub-Region / Grid).")

    headers = tracker[header_row_index]
    header_index = {value: i for i, value in enumerate(headers) if isinstance(value, str)}
    required_headers = [
        "Site", "Sub-Region", "Grid", "YTD-25 Data (Jan-Nov)",
        "YTD-25 Revenue (Jan-Nov)"
    ]
    missing = [name for name in required_headers if name not in header_index]
    if missing:
        raise ValueError(f"Tracker is missing required headers: {missing}")

    traffic_months = _find_month_block(headers, "YTD-25 Data (Jan-Nov)")
    revenue_months = _find_month_block(headers, "YTD-25 Revenue (Jan-Nov)")
    q1_months = [(2026, 1), (2026, 2), (2026, 3)]
    records = []
    excluded = Counter()
    seen_sites = set()
    duplicate_sites = 0
    invalid_site_rows = 0

    for source_row_number, row in enumerate(tracker[header_row_index + 1:], header_row_index + 2):
        site_value = row[header_index["Site"]] if len(row) > header_index["Site"] else None
        site_num = _number(site_value)
        if site_num is None:
            if any(value is not None for value in row):
                invalid_site_rows += 1
            continue
        site_id = int(site_num) if site_num.is_integer() else site_num
        if site_id in seen_sites:
            duplicate_sites += 1
            continue
        seen_sites.add(site_id)

        traffic_q1 = _mean_present(row, [traffic_months[m] for m in q1_months])
        revenue_q1 = _mean_present(row, [revenue_months[m] for m in q1_months])
        traffic_oct = _number(row[traffic_months[(2026, 11)]])
        revenue_oct = _number(row[revenue_months[(2026, 11)]])

        missing_reasons = []
        if traffic_q1 is None:
            missing_reasons.append("no_q1_traffic")
        if revenue_q1 is None:
            missing_reasons.append("no_q1_revenue")
        if traffic_oct is None:
            missing_reasons.append("no_oct_traffic")
        if revenue_oct is None:
            missing_reasons.append("no_oct_revenue")
        if missing_reasons:
            for reason in missing_reasons:
                excluded[reason] += 1
            excluded["excluded_any_required_field"] += 1
            continue

        traffic_delta = traffic_oct - traffic_q1
        revenue_delta = revenue_oct - revenue_q1
        sub_region = row[header_index["Sub-Region"]]
        grid = row[header_index["Grid"]]
        record = {
            "site": site_id,
            "sub_region": str(sub_region).strip() if sub_region else "Unmapped",
            "grid": str(grid).strip() if grid else "Unmapped",
            "traffic_q1": traffic_q1,
            "traffic_oct": traffic_oct,
            "traffic_delta": traffic_delta,
            "revenue_q1": revenue_q1,
            "revenue_oct": revenue_oct,
            "revenue_delta": revenue_delta,
            "traffic_class": _classify(traffic_delta, TRAFFIC_BAND_GB_DAY),
            "revenue_class": _classify(revenue_delta, REVENUE_BAND_RS_MONTH),
            "row": row,
        }
        records.append(record)

    if duplicate_sites:
        # Duplicate handling is explicit and auditable; do not double count.
        duplicate_policy = "first occurrence retained; later duplicate site rows excluded"
    else:
        duplicate_policy = "no duplicate site IDs detected"

    groups = defaultdict(list)
    for record in records:
        groups[(record["traffic_class"], record["revenue_class"])].append(record)

    def group_payload(key):
        group = groups[key]
        q1_traffic = _sum(group, "traffic_q1")
        q1_revenue = _sum(group, "revenue_q1")
        delta_traffic = _sum(group, "traffic_delta")
        delta_revenue = _sum(group, "revenue_delta")
        return {
            "sites": len(group),
            "share_pct": round(len(group) / len(records) * 100, 2) if records else 0,
            "delta_traffic_gb_day": round(delta_traffic, 1),
            "delta_traffic_pct": round(delta_traffic / q1_traffic * 100, 1) if q1_traffic else None,
            "delta_revenue_rs_month": round(delta_revenue, 0),
            "delta_revenue_pct": round(delta_revenue / q1_revenue * 100, 1) if q1_revenue else None,
        }

    both_down = group_payload(("down", "down"))
    both_up = group_payload(("up", "up"))
    both_flat = group_payload(("flat", "flat"))
    traffic_down = [r for r in records if r["traffic_class"] == "down"]
    traffic_down_up = groups[("down", "up")]
    traffic_down_flat = groups[("down", "flat")]
    traffic_down_down = groups[("down", "down")]
    traffic_up_not_up = groups[("up", "flat")] + groups[("up", "down")]
    revenue_down_traffic_flat = groups[("flat", "down")]

    # Matrix order matches slide 2: traffic rows ↓ / → / ↑, revenue columns ↑ / → / ↓.
    matrix = []
    for traffic_class, traffic_label in (("down", "Traffic ↓"), ("flat", "Traffic →"), ("up", "Traffic ↑")):
        row_data = {"traffic": traffic_label, "cells": []}
        for revenue_class, revenue_label in (("up", "Revenue ↑"), ("flat", "Revenue →"), ("down", "Revenue ↓")):
            group = groups[(traffic_class, revenue_class)]
            row_data["cells"].append({
                "revenue": revenue_label,
                "sites": len(group),
                "delta_revenue_rs_month": round(_sum(group, "revenue_delta"), 0),
                "delta_traffic_gb_day": round(_sum(group, "traffic_delta"), 1),
            })
        matrix.append(row_data)

    regions = []
    for sub in sorted({r["sub_region"] for r in records}):
        subset = [r for r in records if r["sub_region"] == sub]
        down = [r for r in subset if r["traffic_class"] == "down"]
        down_rev_up = [r for r in down if r["revenue_class"] == "up"]
        down_rev_flat = [r for r in down if r["revenue_class"] == "flat"]
        down_rev_down = [r for r in down if r["revenue_class"] == "down"]
        aligned = [r for r in subset if r["traffic_class"] == r["revenue_class"]]
        up_not_up = [r for r in subset if r["traffic_class"] == "up" and r["revenue_class"] != "up"]
        flat_rev_down = [r for r in subset if r["traffic_class"] == "flat" and r["revenue_class"] == "down"]
        regions.append({
            "sub_region": sub,
            "sites": len(subset),
            "both_down_sites": sum(r["traffic_class"] == "down" and r["revenue_class"] == "down" for r in subset),
            "both_down_delta_revenue_rs_month": round(_sum([r for r in subset if r["traffic_class"] == "down" and r["revenue_class"] == "down"], "revenue_delta"), 0),
            "both_up_sites": sum(r["traffic_class"] == "up" and r["revenue_class"] == "up" for r in subset),
            "both_up_delta_revenue_rs_month": round(_sum([r for r in subset if r["traffic_class"] == "up" and r["revenue_class"] == "up"], "revenue_delta"), 0),
            "both_flat_sites": sum(r["traffic_class"] == "flat" and r["revenue_class"] == "flat" for r in subset),
            "aligned_delta_revenue_rs_month": round(_sum(aligned, "revenue_delta"), 0),
            "aligned_delta_traffic_gb_day": round(_sum(aligned, "traffic_delta"), 1),
            "traffic_down_sites": len(down),
            "traffic_down_revenue_up_sites": len(down_rev_up),
            "traffic_down_revenue_flat_sites": len(down_rev_flat),
            "traffic_down_revenue_down_sites": len(down_rev_down),
            "traffic_down_revenue_held_up_pct": round((len(down_rev_up) + len(down_rev_flat)) / len(down) * 100, 1) if down else None,
            "traffic_down_revenue_up_delta_rs_month": round(_sum(down_rev_up, "revenue_delta"), 0),
            "traffic_up_revenue_not_up_sites": len(up_not_up),
            "revenue_down_traffic_flat_sites": len(flat_rev_down),
        })

    # Time series: Q1-26 average = 100; exact monthly site totals from Tracker.
    both_down_rows = groups[("down", "down")]
    both_up_rows = groups[("up", "up")]
    both_flat_rows = groups[("flat", "flat")]
    traffic_down_up_rows = traffic_down_up
    traffic_down_flat_rows = traffic_down_flat
    traffic_down_down_rows = traffic_down_down

    def monthly_index(group, block):
        result = []
        for month_number in range(1, 12):
            col = block.get((2026, month_number))
            total = sum(_number(r["row"][col]) or 0 for r in group) if col is not None else None
            result.append(total)
        baseline_values = [result[i] for i in range(3) if result[i] is not None]
        baseline = sum(baseline_values) / len(baseline_values) if baseline_values else 0
        return [round(v / baseline * 100, 1) if v is not None and baseline else None for v in result]

    trends = {
        "both_down": {"traffic": monthly_index(both_down_rows, traffic_months), "revenue": monthly_index(both_down_rows, revenue_months)},
        "both_up": {"traffic": monthly_index(both_up_rows, traffic_months), "revenue": monthly_index(both_up_rows, revenue_months)},
        "both_flat": {"traffic": monthly_index(both_flat_rows, traffic_months), "revenue": monthly_index(both_flat_rows, revenue_months)},
        "traffic_down": {"traffic": monthly_index(traffic_down, traffic_months)},
        "traffic_down_revenue_up": {"revenue": monthly_index(traffic_down_up_rows, revenue_months)},
        "traffic_down_revenue_flat": {"revenue": monthly_index(traffic_down_flat_rows, revenue_months)},
        "traffic_down_revenue_down": {"revenue": monthly_index(traffic_down_down_rows, revenue_months)},
    }

    aligned = both_down_rows + both_up_rows + both_flat_rows
    traffic_down_held = traffic_down_up + traffic_down_flat
    revenue_up_without_traffic_growth = groups[("flat", "up")] + groups[("down", "up")]
    revenue_up_without_traffic_growth_delta = _sum(revenue_up_without_traffic_growth, "revenue_delta")
    traffic_up_non_up_delta = _sum(traffic_up_not_up, "traffic_delta")
    traffic_up_non_up_rev_delta = _sum(traffic_up_not_up, "revenue_delta")

    summary = {
        "tracker_sites": len(seen_sites),
        "analysed_sites": len(records),
        "excluded_sites": len(seen_sites) - len(records),
        "aligned_sites": len(aligned),
        "aligned_share_pct": round(len(aligned) / len(records) * 100, 1) if records else None,
        "traffic_down_sites": len(traffic_down),
        "traffic_down_revenue_held_or_up_sites": len(traffic_down_held),
        "traffic_down_revenue_held_or_up_pct": round(len(traffic_down_held) / len(traffic_down) * 100, 1) if traffic_down else None,
        "traffic_down_revenue_up_sites": len(traffic_down_up),
        "traffic_down_revenue_flat_sites": len(traffic_down_flat),
        "traffic_down_revenue_down_sites": len(traffic_down_down),
        "revenue_up_without_traffic_growth_sites": len(revenue_up_without_traffic_growth),
        "revenue_up_without_traffic_growth_delta_rs_month": round(revenue_up_without_traffic_growth_delta, 0),
        "traffic_up_revenue_not_up_sites": len(traffic_up_not_up),
        "traffic_up_revenue_not_up_delta_traffic_gb_day": round(traffic_up_non_up_delta, 1),
        "traffic_up_revenue_not_up_delta_revenue_rs_month": round(traffic_up_non_up_rev_delta, 0),
        "revenue_down_traffic_flat_sites": len(revenue_down_traffic_flat),
    }

    def compact_category(group):
        return {
            "sites": len(group),
            "delta_traffic_gb_day": round(_sum(group, "traffic_delta"), 1),
            "delta_revenue_rs_month": round(_sum(group, "revenue_delta"), 0),
        }

    return {
        "meta": {
            "source_file": Path(xlsb_path).name,
            "source_sheet": "Tracker",
            "comparison": "Nov-26 vs average of available Jan-26, Feb-26, Mar-26 values",
            "traffic_unit": "GB/day",
            "revenue_unit": "Rs/month",
            "traffic_threshold_gb_day": TRAFFIC_BAND_GB_DAY,
            "revenue_threshold_rs_month": REVENUE_BAND_RS_MONTH,
            "missing_value_policy": "Q1 average uses the mean of available Jan/Feb/Mar observations; a site is excluded only when no Q1 value or no November value exists for either metric.",
            "duplicate_policy": duplicate_policy,
            "duplicate_site_rows_excluded": duplicate_sites,
            "invalid_site_rows_skipped": invalid_site_rows,
            "excluded_reasons": dict(excluded),
        },
        "summary": summary,
        "categories": {
            "both_down": both_down,
            "both_up": both_up,
            "both_flat": both_flat,
            "traffic_down_revenue_up": compact_category(traffic_down_up),
            "traffic_down_revenue_flat": compact_category(traffic_down_flat),
            "traffic_down_revenue_down": compact_category(traffic_down_down),
        },
        "matrix": matrix,
        "regions": regions,
        "trends": trends,
        "months": MONTHS,
    }


def save_traffic_revenue(payload, output_path):
    output_path = Path(output_path)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
