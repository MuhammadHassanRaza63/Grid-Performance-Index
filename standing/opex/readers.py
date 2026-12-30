"""Read aggregate Fuel & CP summary and trend sheets from the source workbook."""
from datetime import date
from decimal import Decimal, InvalidOperation
from pathlib import Path

from standing.ingestion.readers import read_workbook, to_date

from .models import ACCESS, COMBINED, CORE

AREA_ORDER = (
    "Central-1", "Central-2", "Central-3", "Central-4", "Central-5", "Central-6",
    "Central-A", "Central-B", "Central", "North", "North-1", "North-2", "North-3", "North-4",
    "South", "South-1", "South-2", "South-3", "South-4", "NWD",
)
AREA_BY_KEY = {area.casefold(): area for area in AREA_ORDER}
SEGMENTS = {
    "access only": ACCESS,
    "core only": CORE,
    "access + core": COMBINED,
    "fuel cost access only": ACCESS,
    "fuel cost core only": CORE,
    "fuel cost access + core": COMBINED,
}
TREND_SHEETS = (
    ("Auto Ltrs, Units only", "Fuel Ltrs/site", "Units KWh/site", "fuel_ltrs_site", "cp_units_kwh_site"),
    ("Auto PKR Ltrs, PKR Units", "Fuel PKR/site", "Units PKR/site", "fuel_pkr_site", "cp_units_pkr_site"),
)
SUMMARY_METRICS = {
    "fuel ltrs/dg site/mon": "fuel_ltrs_site",
    "units kwh/site/mon": "cp_units_kwh_site",
    "fuel pkr/dg site/mon": "fuel_pkr_site",
    "units pkr/site/mon": "cp_units_pkr_site",
}


def _text(value):
    return str(value).strip() if value is not None else ""


def _decimal(value, context):
    if value is None or value == "":
        return None
    if isinstance(value, bool):
        raise ValueError(f"{context}: boolean is not a numeric workbook value")
    try:
        number = Decimal(str(value).replace(",", "").strip())
    except (InvalidOperation, ValueError):
        raise ValueError(f"{context}: expected a number, got {value!r}") from None
    if not number.is_finite():
        raise ValueError(f"{context}: expected a finite number, got {value!r}")
    return number


def _month(value, context):
    parsed = to_date(value)
    if not parsed:
        raise ValueError(f"{context}: invalid month header {value!r}")
    return date(parsed.year, parsed.month, 1)


def _padded(row, length):
    return list(row[:length]) + [None] * max(0, length - len(row))


def _parse_trend_sheet(rows, sheet_name, first_title, second_title, first_metric, second_metric):
    if len(rows) < 2:
        raise ValueError(f"{sheet_name}: missing monthly header row")
    header = _padded(rows[1], 55)
    first_months = [_month(header[i], f"{sheet_name} column {i + 1}") for i in range(4, 27)]
    second_months = [_month(header[i], f"{sheet_name} column {i + 1}") for i in range(32, 55)]
    if first_months != second_months:
        raise ValueError(f"{sheet_name}: the two monthly metric blocks use different month headers")
    if _text(header[1]).casefold() != "pre jan-nov" or _text(header[2]).casefold() != "post jan-nov":
        raise ValueError(f"{sheet_name}: expected Pre Jan-Nov and Post Jan-Nov comparison columns")
    if _text(header[28]).casefold() != second_title.casefold():
        raise ValueError(f"{sheet_name}: expected {second_title!r} in the CP metric block")

    values = {}
    comparisons = {}
    segment = None
    reading_metric = False
    for raw_row in rows:
        row = _padded(raw_row, 55)
        label = _text(row[0])
        normalized = label.casefold()
        if normalized in SEGMENTS:
            segment = SEGMENTS[normalized]
            reading_metric = False
            continue
        if normalized == first_title.casefold():
            reading_metric = True
            continue
        if not label:
            continue
        area = AREA_BY_KEY.get(normalized)
        if area and segment and reading_metric:
            key = (area, segment)
            if key in values:
                raise ValueError(f"{sheet_name}: duplicate {area} / {segment} row")
            values[key] = {
                first_metric: [_decimal(row[i], f"{sheet_name} {area} {first_metric} {first_months[j]}") for j, i in enumerate(range(4, 27))],
                second_metric: [_decimal(row[i], f"{sheet_name} {area} {second_metric} {second_months[j]}") for j, i in enumerate(range(32, 55))],
            }
            comparisons[key] = {
                first_metric + "_pre": _decimal(row[1], f"{sheet_name} {area} {first_metric} pre"),
                first_metric + "_post": _decimal(row[2], f"{sheet_name} {area} {first_metric} post"),
                first_metric + "_delta_pct": _decimal(row[3], f"{sheet_name} {area} {first_metric} delta"),
                second_metric + "_pre": _decimal(row[29], f"{sheet_name} {area} {second_metric} pre"),
                second_metric + "_post": _decimal(row[30], f"{sheet_name} {area} {second_metric} post"),
                second_metric + "_delta_pct": _decimal(row[31], f"{sheet_name} {area} {second_metric} delta"),
            }
        elif not area:
            reading_metric = False

    expected_segments = {ACCESS, CORE, COMBINED}
    expected_keys = {
        (area, segment)
        for area in AREA_ORDER if area != "NWD"
        for segment in expected_segments
    }
    if set(values) != expected_keys:
        missing = sorted(f"{area}/{segment}" for area, segment in expected_keys - set(values))
        extra = sorted(f"{area}/{segment}" for area, segment in set(values) - expected_keys)
        details = []
        if missing:
            details.append("missing " + ", ".join(missing))
        if extra:
            details.append("unexpected " + ", ".join(extra))
        raise ValueError(f"{sheet_name}: incomplete aggregate area rows ({'; '.join(details)})")
    return first_months, values, comparisons


def _parse_nwd_summary(rows):
    if len(rows) < 5:
        raise ValueError("NWD OPEX Summary: missing summary table")
    header = _padded(rows[3], 15)
    areas = [AREA_BY_KEY.get(_text(header[i]).casefold()) for i in range(3, 15)]
    if not any(area == "NWD" for area in areas):
        raise ValueError("NWD OPEX Summary: area header does not include NWD")

    snapshots = {}
    for raw_row in rows[4:]:
        row = _padded(raw_row, 15)
        metric = SUMMARY_METRICS.get(_text(row[1]).casefold())
        segment_label = _text(row[2]).casefold()
        segment = ACCESS if segment_label == "access" else COMBINED if segment_label in {"with core", "withcore"} else None
        if not metric or not segment:
            continue
        for index, area in enumerate(areas, 3):
            if area:
                snapshots.setdefault((area, segment), {})[metric] = _decimal(
                    row[index], f"NWD OPEX Summary {area} {segment} {metric}"
                )
    if not snapshots:
        raise ValueError("NWD OPEX Summary: no recognized aggregate metric rows")
    return snapshots


def read_fuel_cp(path):
    """Return parsed aggregate records only; the workbook's Detailed sheet is never read."""
    path = Path(path)
    sheet_names = [name for name, *_ in TREND_SHEETS] + ["NWD OPEX Summary"]
    sheets = read_workbook(path, sheets=sheet_names)
    missing = set(sheet_names) - set(sheets)
    if missing:
        raise ValueError(f"{path.name}: missing workbook sheet(s): {', '.join(sorted(missing))}")

    month_values = {}
    comparisons = {}
    months = None
    for sheet_name, first_title, second_title, first_metric, second_metric in TREND_SHEETS:
        sheet_months, values, sheet_comparisons = _parse_trend_sheet(
            sheets[sheet_name], sheet_name, first_title, second_title, first_metric, second_metric
        )
        if months is not None and months != sheet_months:
            raise ValueError(f"{sheet_name}: month range does not match the other trend sheet")
        months = sheet_months
        for key, metrics in values.items():
            month_values.setdefault(key, {}).update(metrics)
        for key, metrics in sheet_comparisons.items():
            comparisons.setdefault(key, {}).update(metrics)

    snapshots = _parse_nwd_summary(sheets["NWD OPEX Summary"])
    period = max(months)
    monthly = []
    for (area, segment), metrics in month_values.items():
        for index, month in enumerate(months):
            monthly.append({
                "month": month,
                "area": area,
                "segment": segment,
                **{field: values[index] for field, values in metrics.items()},
            })

    summary_keys = set(comparisons) | set(snapshots)
    summary = []
    for area, segment in sorted(summary_keys, key=lambda key: (AREA_ORDER.index(key[0]), key[1])):
        summary.append({
            "period": period,
            "area": area,
            "segment": segment,
            **snapshots.get((area, segment), {}),
            **comparisons.get((area, segment), {}),
        })

    if not monthly or not summary:
        raise ValueError(f"{path.name}: no aggregate monthly or summary data was parsed")
    return {"period": period, "monthly": monthly, "summary": summary}
