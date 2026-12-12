"""Accuracy layer for the Z Chatbot (text chat and voice agent).

Three parts, all deterministic:
  1. TABLE_NOTES   - business rules per table, the same definitions the dashboards use (given to the LLM with the schema).
  2. harden_sql()  - rewrites the LLM's SQL before it runs: exact sub-region values per table, NULLS LAST, safe LIMITs.
  3. grounded_summary() - the text under the result table, built only from the returned rows (no LLM, no invented numbers).
"""
import re
from decimal import Decimal

# ---------------------------------------------------------------------------------------------------------------- 1
TABLE_NOTES = {
    "tracker": """TABLE "tracker" = Grid Excellence Tracker sheet, ONE ROW PER SITE (7,395 sites). Same source as the Grid dashboards.
  - Every column is TEXT. Cast numbers with NULLIF(TRIM("col"),'')::numeric . Empty cells are NULL and are skipped by AVG.
  - Monthly KPI columns (months Nov-24 .. Nov-26; <mon> = jan,feb,mar,apr,may,jun,jul,aug,sep,oct,nov,dec ; <yy> = 24,25,26):
      availability %        "cella_<mon>_<yy>"            values 0-100 (97% means 97, never 0.97)
      load shedding hrs/day "<mon>_<yy>_ls"               EXCEPT June/July: "june_25_ls","july_25_ls","june_26_ls","jul_26_ls"
      voice Erl/site/day    "avg_voice_erl_<mon>_<yy>"
      data GB/site/day      "avg_data_gb_<mon>_<yy>"
      revenue PKR/site/month"rev_normalized_30_<mon>_<yy>"
      fuel litres           "fuel_ltrs_<mon>_<yy>"
      power units kWh       "units_kwh_<mon>_<yy>"      (units run Oct-24 .. Oct-26: no Nov-26 units yet)
    Jan-Nov averages per site: "ytd_25_cell_avl_jan_nov","ytd_26_cell_avl_jan_nov","ytd_25_ls_jan_nov","ytd_26_ls_jan_nov",
      "ytd_25_voice_jan_nov","ytd_26_voice_jan_nov","ytd_25_data_jan_nov","ytd_26_data_jan_nov","ytd_25_rev_jan_nov","ytd_26_rev_jan_nov",
      "ytd_25_fuel_jan_nov","ytd_26_fuel_jan_nov"; units Jan-Oct: "ytd_25_units_jan_oct","ytd_26_units_jan_oct".
    Complaints per site: "oct_26_complaints_cpm","nov_26_complaints_cpm".
  - A KPI for Central / network / overall / all sites = AVG of the column over ALL rows (no WHERE). Per sub-region / grid / class = AVG with GROUP BY.
    Never return one row per site unless the user asks about sites.
  - If the user gives no month, use the latest month Nov-26 (Oct-26 for units) and put the month in the column alias (e.g. "avg_revenue_nov_26").
  - Growth / change % between two periods = (AVG(new) - AVG(old)) / AVG(old) * 100 for the group, and show both averages.
  - A multi-month average (Q3 = Jul, Aug, Sep; Q4 = Oct, Nov; Jan-Nov) = the average of the monthly averages, e.g. Q3 revenue =
    (AVG(NULLIF(TRIM("rev_normalized_30_jul_26"),'')::numeric) + AVG(NULLIF(TRIM("rev_normalized_30_aug_26"),'')::numeric)
     + AVG(NULLIF(TRIM("rev_normalized_30_sep_26"),'')::numeric)) / 3.  Never add the three columns per site and divide by 3 (a site with one empty month drops out).
  - "sub_region" values: 'Central-1' .. 'Central-6'.  "grid" values like 'C3007'. When ranking grids use HAVING COUNT(*) >= 5.
  - "classification" values: 'P+' (= Platinum Plus / Platinum +), 'Platinum', 'Gold', 'Silver', 'Bronze', 'Strategic', 'LRS'.
    "Platinum" alone means only 'Platinum'. "city" values are proper names, compare with LOWER(TRIM("city")) = 'lahore'.""",

    "chat_agent_ofcbreak": """TABLE "chat_agent_ofcbreak" = fiber break log 2025-2026, ONE ROW PER BREAK (all fault types). Same source as the RCTO fiber dashboards.
  - "FC" / "fiber cuts" / "OFC" / "OFC cuts" ALWAYS mean only OFC rows: WHERE UPPER(TRIM("ofc_non_ofc")) = 'OFC'.
    Never count all rows for a fiber-cut question (the table also has 'Non OFC' and 'RCA Not Mentioned' rows).
    Only when the user asks for "all breaks / all faults / all types" leave this filter out.
  - Non-OFC = UPPER(REPLACE(TRIM("ofc_non_ofc"),'-',' ')) = 'NON OFC'. 'RCA Not Mentioned' is neither. For a split by type GROUP BY that same
    normalised expression.
  - "year" is an integer (2025, 2026). EVERY query on this table MUST filter "year": the user's year, else "year" = 2026
    (2025 and 2026 together only when the user asks for both / YoY). The "year" filter is for THIS table only. "Jan to Oct" = "year" = 2026 AND "month" IN ('January'..'October'). "month" holds full month names ('January' .. 'December');
    "date" is the break date (timestamp). Oct-26 = "year" = 2026 AND "month" = 'October'. Q3 = 'July','August','September'.
    This table runs to Nov-26 ("month" = 'November'): its latest month is Nov-26, "Jan to Nov" = 'January'..'November';
    Q3 vs Oct vs Nov = three columns (Q3 monthly average, October, November).
  - "sub_region" = 'Central-1'..'Central-6'. "network_type_lh_metro_ftts" = 'FTTS','Metro','LH'. "ring_spur_ftts" = 'Ring','Spur','FTTS'.
    "ofc_vendor" = vendor, "ofc_sections" = cut section text, "rca" = root cause text, "delay_reason" = why restore was late.
  - "duration" = minutes from break to restoration (use it for restore / outage time; "outage_minutes" is empty).
    "Outage" / "outage minutes" of fiber cuts = SUM("duration") over the OFC rows (outage hours = SUM("duration")/60).
    MTTR (hours) = AVG("duration")/60. Repeated cuts on a section = COUNT(*) GROUP BY "ofc_sections" HAVING COUNT(*) >= 2.""",

    "chat_agent_rctocomplaint": """TABLE "chat_agent_rctocomplaint" = CPM customer complaints (tab 'CPM - NOMC-E2E-REGIONS'), one row per complaint, Jan-Oct 2026.
  - CPM complaints = COUNT(*). "Sub Region" values are ROMAN: 'Central I','Central II','Central III','Central IV','Central V','Central VI'
    (Central-1 = 'Central I', Central-2 = 'Central II', ... Central-6 = 'Central VI'). Filter with TRIM("Sub Region") = 'Central II' (never LIKE).
  - Month filter: "Source Month" holds full month names ('January' .. 'October').
  - This table has NO "year" column: every row is 2026. Never filter or select "year" on it.""",

    "rcto_crr_e2e_regions": """TABLE "rcto_crr_e2e_regions" = CRR (E2E & Regions). "Sub Region" is ROMAN ('Central I'..'Central VI', Central-2 = 'Central II').
  - CRR % = 100.0 * SUM(CASE WHEN "CRR Indicator (-/1/0)"='1' THEN 1 ELSE 0 END) / NULLIF(SUM(CASE WHEN "CRR Indicator (-/1/0)" IN ('0','1') THEN 1 ELSE 0 END),0)
    ('-' rows are left out). Month filter on "Source Month" (full month names).""",

    "rcto_crr_nomc": """TABLE "rcto_crr_nomc" = CRR (NOMC). "Sub Region" is ROMAN ('Central I'..'Central VI').
  - CRR % = 100.0 * SUM("CRR Indicator (-/1/0)"='1') / SUM("CRR Indicator (-/1/0)" IN ('0','1')), written with CASE WHEN as above.""",

    "rcto_crs_e2e_regions": """TABLE "rcto_crs_e2e_regions" = CRS (E2E & Regions). "Sub Region" is ROMAN ('Central I'..'Central VI').
  - "Satisfaction" values: 'Satisfied','Not Satisfied','No Response'.
  - Satisfied % = 100.0 * Satisfied / NULLIF(Satisfied + Not Satisfied, 0)  (No Response is left out).""",

    "rcto_crs_nomc": """TABLE "rcto_crs_nomc" = CRS (NOMC); the CRS dashboard uses this table. "Sub Region" is ROMAN ('Central I'..'Central VI').
  - "Satisfaction" values: 'Satisfied','Not Satisfied','No Response','-' ('-' = IVR not played).
  - Satisfied % = 100.0 * Satisfied / NULLIF(Satisfied + Not Satisfied, 0).  IVR played = Satisfaction IN ('Satisfied','Not Satisfied','No Response').""",

    "rcto_l3_tat": """TABLE "rcto_l3_tat" = L-3 TAT complaints. "Sub Region" is ROMAN ('Central I'..'Central VI').
  - "TAT Status" values: 'Within TAT','Pending Within TAT','TAT Over'.
  - Within TAT % = 100.0 * SUM("TAT Status" IN ('Within TAT','Pending Within TAT')) / COUNT(*), written with CASE WHEN.""",

    "not_operational_dg": """TABLE "not_operational_dg" = list of DGs that are NOT operational, one row per DG.
  - Count of not-operational DGs = COUNT(*) (every row is one). Do NOT filter on "operational_status" (some values are cut short, e.g. 'Not Opera').
  - "subregion" = 'Central-1'..'Central-6'.""",

    "grid_scoring_pre_vs_post": """TABLE "grid_scoring_pre_vs_post" = Grid score (GPI), ONE ROW PER GRID (47 grids). Same numbers as the Grid dashboard.
  - Columns: "region" = sub-region ('Central-1' .. 'Central-6'), "grid" = grid name ('C1002'), "oct_score" = Oct-26 score %, "nov_score" = Nov-26 score %
    (latest), "score_change" = Nov minus Oct, "now_score" = Nov score band text ('105-120%','100-105%','95-100%','<95%'),
    "score_status" = Oct vs Nov against the 100% target. Score is out of 120; the target is 100%.
    There is NO "sub_region", "q3_avg_score" or monthly Jul-Sep column.
  - A score is a percentage: NEVER SUM scores. "Total score", "overall score", "score of a sub-region" all mean the AVERAGE.
    Sub-region score = AVG("nov_score") GROUP BY "region" (same for Oct: AVG("oct_score")). Central / overall score = AVG over ALL rows (no WHERE).
    With a sub-region table also give COUNT(*) AS "grids" and the grids at target: COUNT(*) FILTER (WHERE "nov_score" >= 100) AS "grids_100_plus".
    "Which sub-region is weak / best" -> AVG per "region", ORDER BY it, LIMIT 1. Never answer a sub-region question with one grid's score.
  - "Impact" / "MoM" = Nov score minus Oct score: ROUND((AVG("nov_score") - AVG("oct_score"))::numeric, 2) AS "impact_points"
    (also give "change_pct" = impact / AVG("oct_score") * 100). Grids at target = "nov_score" >= 100.
  - Questions about "score" (grid score, sub-region score, Central score, Oct vs Nov score) use THIS table, never "tracker" revenue.""",

    "chat_agent_networkavailability": """TABLE "chat_agent_networkavailability" = separate availability report (7,335 sites). Use it ONLY when the user names this report;
  for availability / load shedding questions use "tracker" (the dashboards' source).""",
}

COMMON_RULES = """ACCURACY RULES (always):
  - TWO OR MORE TABLES (e.g. OFC cuts + CC complaints + outage, month by month): aggregate EACH table on its own first, then join the
    small results on the label. NEVER join raw rows of two tables (it multiplies the counts). Pattern:
      WITH o AS (SELECT "month" AS m, COUNT(*) AS ofc_cuts, ROUND(SUM("duration")::numeric, 0) AS outage_minutes FROM "chat_agent_ofcbreak"
                 WHERE UPPER(TRIM("ofc_non_ofc")) = 'OFC' AND "year" = 2026 GROUP BY "month"),
           c AS (SELECT TRIM("Source Month") AS m, COUNT(*) AS cc FROM "chat_agent_rctocomplaint" GROUP BY TRIM("Source Month"))
      SELECT o.m AS "month", o.ofc_cuts, o.outage_minutes, c.cc FROM o LEFT JOIN c ON c.m = o.m
      ORDER BY TO_DATE(o.m, 'Month');
    Month names in both tables are full names ('January'..'December'). Sort months in calendar order, not alphabetically.
  - Totals over several tables (e.g. "how many OFC and CC") = one sub-query per table, combined with UNION ALL, each with its own filters.
  - "MoM" / "month on month" / "month by month" with no two months named = a table with ONE ROW PER MONTH (Jan..Nov 2026).
    Only "Sep vs Oct" style questions (two months named) give a two-column comparison.
  - Percentages and ratios: use 100.0 and numeric division, e.g. ROUND((a - b) * 100.0 / NULLIF(b, 0), 2), never integer division.
  - One SQL statement only, no comments, no text before or after it.
  - Use only columns listed in SCHEMA; copy names exactly, in double quotes.
  - Filter text values with exact equality on TRIM(...) using the values listed in SCHEMA / TABLE NOTES; never LIKE '%central-1%'.
  - Put NULLS LAST after every DESC in ORDER BY.
  - "Which X has the highest/lowest ..." -> ORDER BY the measure and LIMIT 1. "top N" -> LIMIT N.
  - Round shown values with ROUND(x::numeric, 2). Percentages are 0-100.
  - Two periods (2025 vs 2026, Q3 vs Oct, Sep vs Oct): return ONE row with one column per period, e.g.
    COUNT(*) FILTER (WHERE "year" = 2025) AS "cuts_2025", COUNT(*) FILTER (WHERE "year" = 2026) AS "cuts_2026", then delta and change_pct.
    Never use LAG / window functions for a two-period comparison.
  - Comparisons (vs / compare / change / growth / difference / MoM / YoY): return both values AND "delta" AND "change_pct",
    "delta" = LATER period minus EARLIER period (Oct - Q3, 2026 - 2025), so a rise is positive;
    each computed from the UNROUNDED aggregates (ROUND only the outer expression), e.g.
    ROUND((AVG(new) - AVG(old))::numeric, 2) AS "delta", ROUND(((AVG(new) - AVG(old)) / NULLIF(AVG(old),0) * 100)::numeric, 2) AS "change_pct"."""


def table_notes(tables):
    notes = [TABLE_NOTES[t] for t in tables if t in TABLE_NOTES]
    return ("TABLE NOTES (authoritative business rules, follow them exactly):\n" + "\n\n".join(notes) + "\n\n" if notes else "") + COMMON_RULES


# ---------------------------------------------------------------------------------------------------------------- 2
ROMAN_TABLES = ("chat_agent_rctocomplaint", "rcto_crr_e2e_regions", "rcto_crr_nomc", "rcto_crs_e2e_regions", "rcto_crs_nomc", "rcto_l3_tat")
_ROMAN = {"1": "I", "2": "II", "3": "III", "4": "IV", "5": "V", "6": "VI"}
_FROM_ROMAN = {v: k for k, v in _ROMAN.items()}
_REG_LIT = re.compile(r"^%?\s*central[\s_-]*(vi|iv|v|i{1,3}|[1-6])\s*%?$", re.I)
_COL = r'(?P<col>(?:\w+\.)?(?:"[^"]+"|[A-Za-z_]\w*))(?:\s*::\s*text)?'
_LHS = (r'(?:(?:LOWER|UPPER)\s*\(\s*TRIM\s*\(\s*' + _COL + r'\s*\)\s*\)'
        r'|TRIM\s*\(\s*' + _COL.replace('?P<col>', '?P<col2>') + r'\s*\)'
        r'|(?:LOWER|UPPER)\s*\(\s*' + _COL.replace('?P<col>', '?P<col3>') + r'\s*\)'
        r'|' + _COL.replace('?P<col>', '?P<col4>') + r')')
_PRED = re.compile(_LHS + r"\s*(?P<op>=|NOT\s+I?LIKE|I?LIKE)\s*'(?P<lit>[^']*)'", re.I)
_ANY_LIT = re.compile(r"'([^']*)'")


def _region_value(num, roman):
    return f"Central {_ROMAN[num]}" if roman else f"Central-{num}"


def _num_of(m):
    k = m.group(1).upper()
    return k if k.isdigit() else _FROM_ROMAN[k]


def _uses_roman(sql, col):
    """'Sub Region' in the RCTO complaint tables is written 'Central I' .. 'Central VI'; everything else 'Central-1' .. 'Central-6'."""
    c = col.split('.')[-1].strip('"')
    return c == "Sub Region" and any(f'"{t}"' in sql or re.search(rf'\b{t}\b', sql) for t in ROMAN_TABLES)


def _fix_regions(sql, dialect='postgresql'):
    def pred(m):
        lit = _REG_LIT.match(m.group("lit").strip())
        if not lit:
            return m.group(0)
        col = m.group("col") or m.group("col2") or m.group("col3") or m.group("col4")
        if not re.search(r"region|fop", col, re.I):
            return m.group(0)
        val = _region_value(_num_of(lit), _uses_roman(sql, col))
        neg = "NOT" in m.group("op").upper()
        cast = f"{col}::text" if dialect == 'postgresql' else f"CAST({col} AS TEXT)"
        return f"UPPER(TRIM({cast})) {'<>' if neg else '='} '{val.upper()}'"
    # bare literals (IN lists, CASE WHEN ...): pick the format of the table in the query
    roman = any(re.search(rf'\b{t}\b', sql) for t in ROMAN_TABLES) and not re.search(r'"(sub_region|subregion|SubRegion|Region)"', sql)

    def lit(m):
        x = _REG_LIT.match(m.group(1).strip())
        if not x or "%" in m.group(1):
            return m.group(0)
        return "'" + _region_value(_num_of(x), roman) + "'"
    sql = _ANY_LIT.sub(lit, sql)          # first plain literals (IN lists, labels), then every column = / LIKE predicate
    return _PRED.sub(pred, sql)


_DESC = re.compile(r"\bDESC\b(?!\s+NULLS)", re.I)


def harden_sql(sql, dialect='postgresql'):
    """Deterministic fixes applied to every LLM-written query before it runs."""
    sql = _fix_regions(sql, dialect)
    sql = _DESC.sub("DESC NULLS LAST", sql)
    return sql


_WORDNUM = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10,
            "fifteen": 15, "twenty": 20, "twenty five": 25, "fifty": 50, "hundred": 100}
_RANK = re.compile(r"\b(highest|lowest|top|bottom|max|maximum|min|minimum|best|worst|most|least|largest|smallest|biggest|"
                   r"zyada|ziada|zyda|kam|sab\s*se|sabse)\b", re.I)


def requested_limit(user_query):
    q = user_query.lower()
    m = re.search(r"\b(?:top|bottom|first|last|limit|show|give\s+me|highest|lowest)\s+(\d+)\b|\b(\d+)\s+(?:rows|sites|records|complaints|cells|dgs|links|alarms|grids|cities|breaks)\b", q)
    if m:
        v = int(m.group(1) or m.group(2))
        if v not in (2024, 2025, 2026, 2027) and 0 < v <= 500:
            return v
    m = re.search(r"\b(?:top|bottom|first|last)\s+(" + "|".join(sorted(_WORDNUM, key=len, reverse=True)) + r")\b", q)
    return _WORDNUM[m.group(1)] if m else None


def adjust_limit(sql, user_query):
    """Keep the LIMIT the question asks for. Never turn 'LIMIT 1' of a 'which ... highest' question into a long list."""
    n = requested_limit(user_query)
    last = list(re.finditer(r"\bLIMIT\s+\d+\b", sql, re.I))
    tail_limit = last[-1] if last and not re.search(r"\)", sql[last[-1].end():]) else None   # top-level LIMIT only
    if n:
        if tail_limit:
            return sql[:tail_limit.start()] + f"LIMIT {n}" + sql[tail_limit.end():]
        return sql.rstrip().rstrip(';') + f" LIMIT {n};"
    ranking = bool(_RANK.search(user_query))
    if tail_limit and not ranking and re.search(r"\bGROUP\s+BY\b|\bUNION\s+ALL\b", sql, re.I):
        return (sql[:tail_limit.start()] + sql[tail_limit.end():]).rstrip().rstrip(';').rstrip() + ';'   # show every group
    return sql


# ---------------------------------------------------------------------------------------------------------------- 3
def _is_num(v):
    return isinstance(v, (int, float, Decimal)) and not isinstance(v, bool)


def _fmt(v, col=""):
    if col and re.search(r'(^|_)(year|yr|week|site_id|site|id)$', str(col).lower()) and isinstance(v, (int, float, Decimal)) and float(v).is_integer():
        return str(int(v))
    if v is None:
        return "–"
    if isinstance(v, Decimal):
        v = float(v)
    if isinstance(v, float):
        return f"{int(v):,}" if v.is_integer() else f"{v:,.2f}"
    if isinstance(v, int):
        return f"{v:,}"
    return str(v)


def _label(c):
    return str(c).replace('_', ' ').strip().title()


_COUNTISH = re.compile(r"count|total|number|num_|_n$|complaints|breaks|cuts|sites|records|cells|alarms|dgs|incidents", re.I)
_NOT_SUM = re.compile(r"avg|average|mean|pct|percent|rate|%|ratio|share|growth|change|delta|diff|avail|ls|cella", re.I)


def grounded_summary(user_query, cols, rows, capped=False):
    """Insights built only from the rows. Every number shown is a value of the result or a sum/difference of its values."""
    if not rows:
        return "No records were found in the database for this filter."
    n = len(rows)
    ncol = len(cols)
    numeric = [j for j in range(ncol) if sum(1 for r in rows if _is_num(r[j])) >= max(1, (n + 1) // 2)]
    out = []
    if n == 1:
        r = rows[0]
        if all(v is None for v in r):
            return "No value is available for this filter (all cells are empty)."
        for j, c in enumerate(cols):
            out.append(f"- **{_label(c)}:** {_fmt(r[j], c)}")
        return "### 📊 Result\n" + "\n".join(out)

    lab = next((j for j in range(ncol) if j not in numeric), None)
    out.append(f"- **Rows:** {n:,}" + (" (first 200 shown)" if capped else ""))
    if lab is not None:
        for j in [j for j in numeric if j != lab][:3]:
            vals = [(i, float(r[j])) for i, r in enumerate(rows) if _is_num(r[j])]
            if len(vals) < 2:
                continue
            hi = max(vals, key=lambda x: x[1])[0]
            lo = min(vals, key=lambda x: x[1])[0]
            line = (f"- **{_label(cols[j])}:** highest {_fmt(rows[hi][lab], cols[lab])} ({_fmt(rows[hi][j])}), "
                    f"lowest {_fmt(rows[lo][lab], cols[lab])} ({_fmt(rows[lo][j])})")
            if _COUNTISH.search(str(cols[j])) and not _NOT_SUM.search(str(cols[j])) and all(v.is_integer() for _, v in vals) and not capped:
                line += f", total {sum(int(v) for _, v in vals):,}"
            out.append(line)
    return "### 📊 Key figures\n" + "\n".join(out)
