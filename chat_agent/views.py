import json
import re
import time
from django.conf import settings
from django.http import JsonResponse
from django.shortcuts import render
from django.views.decorators.clickjacking import xframe_options_sameorigin
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_POST

from . import accuracy

SCHEMA_AND_VALUES_CACHE = {}

LAST_CONVERSATION_CONTEXT = {
    "last_user_query": "",
    "last_sql_query": "",
    "last_tables": [],
    "last_cols": [],
    "last_rows": []
}
_SESSION_CONTEXTS = {}


def _context(request):
    """Conversation memory of one browser session, so a follow-up never picks up another user's question."""
    try:
        if not request.session.session_key:
            request.session.save()
        key = request.session.session_key
    except Exception:
        return LAST_CONVERSATION_CONTEXT
    if len(_SESSION_CONTEXTS) > 500:
        _SESSION_CONTEXTS.clear()
    return _SESSION_CONTEXTS.setdefault(key, {"last_user_query": "", "last_sql_query": "", "last_tables": [], "last_cols": [], "last_rows": []})

# Exact Official Telecom & RCTO Acronym Definitions (Instant 0-token & 100% accurate!)
TELECOM_ACRONYMS = {
    "ofc": ("OFC", "Optical Fiber Cut / Optical Fiber Cable", "Physical fiber break or backhaul link cut tracked in `chat_agent_ofcbreak`."),
    "cpm": ("CPM", "Customer Perception Management", "Main customer complaint log (`CPM - NOMC-E2E-REGIONS`, 6,953 records)."),
    "crm": ("CPM", "Customer Perception Management", "Main customer complaint log (`CPM - NOMC-E2E-REGIONS`, 6,953 records)."),
    "crr": ("CRR", "Customer Resolution Rate", "Measures First-Time Resolution (`1`) vs Repeat Complaints (`0`) across `rcto_crr_e2e_regions` & `rcto_crr_nomc`."),
    "crs": ("CRS", "Customer Resolution Satisfaction", "Measures post-resolution IVR customer satisfaction (`Satisfied` vs `Not Satisfied`) across `rcto_crs_e2e_regions` & `rcto_crs_nomc`."),
    "tat": ("TAT", "Turn Around Time", "Measures Level-3 SLA resolution turnaround time compliance (`Within TAT`, `Pending Within TAT`, `TAT Over`) in `rcto_l3_tat`."),
    "l3": ("L-3 TAT", "Level-3 Turn Around Time", "Measures Level-3 escalation Turn Around Time SLA compliance in `rcto_l3_tat`."),
    "ls": ("LS", "Load Shedding", "Commercial grid power outage hours/percentage affecting telecom sites (tracked in `tracker` & `chat_agent_networkavailability`)."),
    "rca": ("RCA", "Root Cause Analysis", "Underlying technical/physical cause of an OFC break, RSL deviation, or network fault."),
    "rcto": ("RCTO", "Regional Chief Technical Officer (Central)", "Central region telecom operations & customer complaint governance suite (FOPs C1–C6)."),
    "vswr": ("VSWR", "Voltage Standing Wave Ratio", "RF antenna/feeder line reflection alarm indicating hardware or jumper degradation (`vswr`)."),
    "rsl": ("RSL", "Received Signal Level", "Microwave transmission link signal strength deviation (`rsl_deviation_liink`)."),
    "dg": ("DG", "Diesel Generator", "Backup power generator status (`Operational DG` vs `Not Operational`) and fuel consumption (`not_operational_dg`, `fuel_trend`)."),
}

# Exact table names matching ZeeDashboard PostgreSQL public schema
CHAT_TABLES = [
    ('tracker', 'tracker', 'a'),
    ('network_kpi_reports', 'network_kpi_reports', 'a'),
    ('grid_scoring_pre_vs_post', 'grid_scoring_pre_vs_post', 'a'),
    ('revenue_category', 'revenue_category', 'a'),
    ('fuel_trend', 'fuel_trend', 'a'),
    ('chat_agent_networkkpigrid', 'networkkpigrid', 'a'),
    ('chat_agent_networkavailability', 'networkavailability', 'a'),
    ('chat_agent_rctocomplaint', 'rcto_cpm_main', 'b'),
    ('rcto_crr_e2e_regions', 'rcto_crr_e2e', 'b'),
    ('rcto_crr_nomc', 'rcto_crr_nomc', 'b'),
    ('rcto_crs_e2e_regions', 'rcto_crs_e2e', 'b'),
    ('rcto_crs_nomc', 'rcto_crs_nomc', 'b'),
    ('rcto_l3_tat', 'rcto_l3_tat', 'b'),
    ('chat_agent_ofcbreak', 'ofcbreak', 'b'),
    ('down_cell', 'down_cell', 'c'),
    ('t_prim', 't_prim', 'c'),
    ('vswr', 'vswr', 'd'),
    ('zero_traffic', 'zero_traffic', 'd'),
    ('high_templaram', 'high_templaram', 'd'),
    ('two_phase_missing', 'two_phase_missing', 'd'),
    ('fluctuated_sites', 'fluctuated_sites', 'd'),
    ('not_operational_dg', 'not_operational_dg', 'd'),
    ('eband_availibilty', 'eband_availibilty', 'd'),
    ('rsl_deviation_liink', 'rsl_deviation_liink', 'd'),
    ('txn_critical_alaram', 'txn_critical_alaram', 'd'),
]

SAMPLE_PROMPTS = {
    'tracker': 'Compare sub-regions by availability, load shedding, and revenue summary',
    'network_kpi_reports': 'Give me a summary of Network KPI Reports by subregion and grid',
    'grid_scoring_pre_vs_post': 'Compare Grid Scoring pre vs post by region and grid',
    'revenue_category': 'Give me a summary of Revenue Category across Central regions',
    'fuel_trend': 'Give me Fuel Trend summary by region and grid',
    'chat_agent_networkkpigrid': 'Give me a summary of network KPI grid performance',
    'chat_agent_networkavailability': 'Compare 2025 vs 2026 monthly Availability and Load Shedding',
    'chat_agent_rctocomplaint': 'Which 10 sites have the highest number of complaints?',
    'rcto_crr_e2e_regions': 'Give me a Sub Region wise summary of CRR complaints from rcto_crr_e2e_regions',
    'rcto_crr_nomc': 'Give me a summary of CRR NOMC complaints by Main Tagging and Desk For CRR',
    'rcto_crs_e2e_regions': 'Give me a summary of Customer Satisfaction and IVR Status from rcto_crs_e2e_regions',
    'rcto_crs_nomc': 'Give me a Sub Region wise summary of CRS NOMC complaints by Satisfaction',
    'rcto_l3_tat': 'Give me a summary of L-3 TAT complaints by TAT Status and Sub Region',
    'chat_agent_ofcbreak': 'Give me a summary of OFC breaks by RCA',
    'down_cell': 'Give me a summary of Down Cells by region and grid',
    't_prim': 'Give me a summary of pending T-Prime issues by category',
    'vswr': 'Show all pending VSWR alarms by subregion',
    'zero_traffic': 'Show Zero Traffic cells summary by sub_region and technology',
    'high_templaram': 'Show High Temp alarms summary by subregion and alarm_title',
    'two_phase_missing': 'Give me a Table of Two Phase Missing summary by sub_region and grid',
    'fluctuated_sites': 'Show Fluctuated Sites summary by subregion and power_source',
    'not_operational_dg': 'Show all Not Operational DGs summary by subregion',
    'eband_availibilty': 'Give me a summary of E-Band Availability by subregion',
    'rsl_deviation_liink': 'Show RSL Deviation Link summary by grid and link_name',
    'txn_critical_alaram': 'Give me a summary of TXN Critical Alarms by region and severity',
}

_CUD_INTENT_RE = re.compile(
    r'\b(insert\s+into|update\s+\w+\s+set|delete\s+from|drop\s+table|drop\s+database|alter\s+table|'
    r'truncate\s+table|create\s+table|create\s+database|replace\s+into|upsert|merge\s+into|'
    r'add\s+record|insert\s+record|insert\s+row|delete\s+record|delete\s+row|remove\s+record|'
    r'update\s+record|modify\s+record|change\s+value\s+in\s+db|write\s+to\s+database)\b',
    re.IGNORECASE
)

_FORBIDDEN_SQL = re.compile(
    r'\b(insert|update|delete|drop|alter|create|attach|detach|pragma|truncate|grant|revoke|vacuum|merge|call|exec)\b|\breplace\s+into\b',
    re.IGNORECASE
)

_VISUAL_INTENT_RE = re.compile(
    r'\b(chart|plot|graph|visual|visualize|visualise|dashboard|bar\s*chart|line\s*chart|pie\s*chart|scatter|histogram|trend\s*chart)\b',
    re.IGNORECASE
)


def _check_acronym_definition_query(query: str):
    q = query.lower().strip()
    is_def_intent = any(p in q for p in ['stand for', 'stands for', 'full form', 'fullform', 'meaning of', 'what is ', 'what are '])
    has_data_words = any(w in q for w in ['percentage', 'percent', '%', 'rate', 'ratio', 'share', 'avg', 'average', 'total', 'count', 'sum', 'how many', 'compare', 'difference', 'diffrence', 'trend', '2025', '2026', 'central', 'fops', 'site', 'cut', 'cuts', 'break'])
    if not is_def_intent or has_data_words:
        return None

    matched_keys = []
    tokens = re.findall(r'[a-z0-9]+', q)
    for tok in tokens:
        if tok in TELECOM_ACRONYMS and tok not in matched_keys:
            matched_keys.append(tok)

    if not matched_keys:
        return None

    rows = [[TELECOM_ACRONYMS[k][0], TELECOM_ACRONYMS[k][1], TELECOM_ACRONYMS[k][2]] for k in matched_keys]
    table_md = build_markdown_table(["Acronym", "Official Full Form", "Operational Scope in Database"], rows)
    bullets = "\n".join([f"- **{TELECOM_ACRONYMS[k][0]} ({TELECOM_ACRONYMS[k][1]}):** {TELECOM_ACRONYMS[k][2]}" for k in matched_keys])
    return f"{table_md}\n\n### 📊 Telecom Terminology Reference\n{bullets}"


@ensure_csrf_cookie
@xframe_options_sameorigin
def chat_ui(request):
    tables, loaded = [], 0
    try:
        from sqlalchemy import inspect, text
        from . import db
        eng = db.get_engine()
        existing = set(inspect(eng).get_table_names())
        with eng.connect() as conn:
            for name, label, grp in CHAT_TABLES:
                rows = None
                if name in existing:
                    loaded += 1
                    rows = conn.execute(text(f'SELECT COUNT(*) FROM "{name}"')).scalar()
                tables.append({'label': label, 'group': grp, 'rows': rows, 'prompt': SAMPLE_PROMPTS[name]})
    except Exception:
        tables = [{'label': l, 'group': g, 'rows': None, 'prompt': SAMPLE_PROMPTS[n]} for n, l, g in CHAT_TABLES]
    tracker = next((t['rows'] for t in tables if t['label'] == 'tracker'), None)
    return render(request, 'chat_agent/chat.html', {
        'tables': tables, 'n_tables': len(CHAT_TABLES), 'n_loaded': loaded, 'tracker_rows': tracker,
        'model': getattr(settings, 'CHAT_MODEL', ''),
        'voice_enabled': bool(getattr(settings, 'ELEVENLABS_AGENT_ID', '')),
    })


def _dialect():
    from . import db
    return db.dialect()


def new_grid_csv_rules(dialect: str) -> str:
    like_op = "ILIKE" if dialect == "postgresql" else "LIKE"
    if dialect == "postgresql":
        cast_expr = 'CAST(NULLIF(REGEXP_REPLACE(TRIM("col"::text), \'[^0-9.-]\', \'\', \'g\'), \'\') AS NUMERIC)'
    else:
        cast_expr = 'CAST(REPLACE(REPLACE(TRIM("col"), \',\', \'\'), \'%\', \'\') AS REAL)'
    return f"""
5. UPDATED GRID CSV DATASET RULES (MANUAL CSV IMPORT IN `ZeeDashboard` DB):
  - The updated Grid tables in the database are:
    `"tracker"`, `"down_cell"`, `"eband_availibilty"`, `"fuel_trend"`, `"grid_scoring_pre_vs_post"`,
    `"high_templaram"`, `"network_kpi_reports"`, `"not_operational_dg"`, `"revenue_category"`,
    `"rsl_deviation_liink"`, `"t_prim"`, `"two_phase_missing"`, `"txn_critical_alaram"`,
    `"vswr"`, `"zero_traffic"`, and `"chat_agent_networkkpigrid"`.
  - CRITICAL COLUMN NAME RULE: Because these tables were imported directly from CSVs, column names may have mixed casing, spaces, or hyphens (e.g., `"Sub-Region"`, `"SubRegion"`, `"Sub region"`, `"Site ID"`, `"Sites "`, `"Grid"`).
  - NEVER guess `snake_case` column names! Look at `Exact Columns` in `SCHEMA` above and copy the EXACT column name character-for-character inside double quotes `"..."`.
  - When filtering regions or sub-regions, use the exact values listed for that column in SCHEMA (e.g. `TRIM("sub_region") = 'Central-1'`); RCTO complaint tables use 'Central I'..'Central VI'.
  - Cast text-formatted numeric columns cleanly using `{cast_expr}` before `AVG` or `SUM` if the column is stored as text/varchar.
"""


def telecom_domain_rules(dialect: str) -> str:
    like = 'ILIKE' if dialect == 'postgresql' else 'LIKE'
    return f"""
1. OFFICIAL TELECOM ACRONYMS & TERMINOLOGY:
  - "OFC" -> Optical Fiber Cut (`chat_agent_ofcbreak`)
  - "FC" -> Fiber Cuts = OFC rows only (`chat_agent_ofcbreak`, UPPER(TRIM("ofc_non_ofc")) = 'OFC'). "CC" -> Customer Complaints (CPM, `chat_agent_rctocomplaint`).
  - "NON-OFC" -> Non-Fiber / Power / Hardware Faults logged in `chat_agent_ofcbreak`
  - "CPM" -> Customer Perception Management (`chat_agent_rctocomplaint`)
  - "CRR" -> Customer Resolution Rate (`rcto_crr_e2e_regions` & `rcto_crr_nomc`)
  - "CRS" -> Customer Resolution Satisfaction (`rcto_crs_e2e_regions` & `rcto_crs_nomc`)
  - "TAT" / "L-3 TAT" -> Turn Around Time (`rcto_l3_tat`)
  - "LS" -> ALWAYS means "Load Shedding" (commercial power outage hours/percentage)
  - "RCA" -> Root Cause Analysis (`rca` in `chat_agent_ofcbreak`)

2. CASE-NORMALIZATION & AGGREGATION RULES (CRITICAL):
  - When grouping by text status/category columns like `"ofc_non_ofc"` in `chat_agent_ofcbreak`, ALWAYS normalize case (`UPPER(TRIM("ofc_non_ofc"))`) so `'OFC'` and `'ofc'` or `'NON-OFC'`, `'Non OFC'`, and `'NoN OFC'` do NOT split into duplicate rows!
  - OFC / FC / fiber cut counts use ONLY `UPPER(TRIM("ofc_non_ofc")) = 'OFC'` (never the whole table). Only when the user explicitly asks about power cuts, look for them in "rca" text (`rca {like} '%power%' OR rca {like} '%wapda%' OR rca {like} '%electric%'`).
  - NEVER dump 100+ raw rows for a summary question; aggregate with GROUP BY.
  - MULTI-TABLE RCTO COMPARISON RULE:
    When comparing counts across CPM, CRR, CRS, TAT, use `UNION ALL`:
    SELECT 'CPM (Main Complaints)' AS "Category", COUNT(*) AS "Total_Complaints" FROM "chat_agent_rctocomplaint"
    UNION ALL SELECT 'CRR (E2E & Regions)', COUNT(*) FROM "rcto_crr_e2e_regions"
    UNION ALL SELECT 'CRR (NOMC)', COUNT(*) FROM "rcto_crr_nomc"
    UNION ALL SELECT 'CRS (E2E & Regions)', COUNT(*) FROM "rcto_crs_e2e_regions"
    UNION ALL SELECT 'CRS (NOMC)', COUNT(*) FROM "rcto_crs_nomc"
    UNION ALL SELECT 'L-3 TAT', COUNT(*) FROM "rcto_l3_tat";

3. ANALYTICAL, COMPARISON & ENTITY RULES:
  - Comparisons ("compare", "vs", "difference", "MoM", "YoY"): Compute BOTH metrics AND their difference (`Delta`) in the `SELECT` clause.
  - Charts / Plots / Dashboards: ALWAYS return an aggregated query (`GROUP BY` or `LIMIT 15`), Column 1 = Label, Columns 2..N = Numeric KPIs.
  - Sub-Regions ("Central 1".."Central 6", "Central I".."Central VI", "FOPs C1".."FOPs C6") are the same six areas:
    use the sub-region column of the chosen table with its exact value (tracker/OFC/fault tables 'Central-2'; RCTO complaint tables 'Central II').
  - "Central", "overall", "network", "all" = no sub-region filter (the whole table).
  - NEVER write `SELECT * FROM "tracker"` or `SELECT * FROM "chat_agent_ofcbreak"`.
{new_grid_csv_rules(dialect)}
"""


def sql_rules(dialect: str) -> str:
    if dialect == 'postgresql':
        return """4. Always cast expressions inside `ROUND((...)::numeric, 2)` and use exact column names from SCHEMA."""
    return """4. This is SQLite: use `LIKE` (already case-insensitive), never `ILIKE`; never use `::` casts (use `CAST(x AS REAL)`);
   `ROUND(expr, 2)` works directly; integer division truncates, so multiply by 1.0 when computing ratios or percentages; use exact column names from SCHEMA."""


def is_followup_query(query: str) -> bool:
    q = query.lower().strip()
    followup_phrases = [
        'this data', 'that data', 'above data', 'same data', 'previous', 'same for', 'what about', 'and for',
        'iss ko', 'is ko', 'isko', 'iska', 'is ka', 'iss ka', 'yehi', 'yahi', 'isi ', 'usi ', 'upar wal', 'pichl',
        'create a table', 'make a table', 'show in table', 'compare this', 'analyze this', 'plot this', 'chart this',
        'graph this', 'visualize this', 'visualise this', 'plot it', 'chart it'
    ]
    return len(q.split()) <= 4 or q.startswith(('and ', 'aur ', 'ab ', 'or ')) or any(p in q for p in followup_phrases)


def select_relevant_tables(query: str, last_tables=None) -> list:
    last_tables = LAST_CONVERSATION_CONTEXT["last_tables"] if last_tables is None else last_tables
    q = query.lower()
    q_compact = re.sub(r'[^a-z0-9]', '', q)
    selected = []

    if 'vswr' in q_compact:
        selected.append('vswr')
    if any(k in q_compact for k in ['downcell', 'downncell', 'downcells', 'tch', 'utran', 'eutran']):
        selected.append('down_cell')
    if 'zerotraffic' in q_compact:
        selected.append('zero_traffic')
    if any(k in q_compact for k in ['hightemp', 'tempalm', 'templaram', 'temperature']):
        selected.append('high_templaram')
    if any(k in q_compact for k in ['tprime', 'tprim', 'slabreach', 'disconnection', '11kv', 'transformer', 'energymeter']):
        selected.append('t_prim')
    if any(k in q_compact for k in ['eband', 'linkavailability']):
        selected.append('eband_availibilty')
    if any(k in q_compact for k in ['rsl', 'deviationlink', 'deviationliink', 'losissue']):
        selected.append('rsl_deviation_liink')
    if any(k in q_compact for k in ['txn', 'criticalalarm', 'criticalalaram', 'alarmsource', 'fibercable', 'severity']):
        selected.append('txn_critical_alaram')
    if any(k in q_compact for k in ['notoperational', 'dgengine', 'dgbrand', 'dgrating', 'moh']):
        selected.append('not_operational_dg')
    if any(k in q_compact for k in ['2phase', 'twophase', 'phasemissing', 'ph1', 'ph2', 'ph3']):
        selected.append('two_phase_missing')
    if any(k in q_compact for k in ['fluctuat', 'wk41', 'wk42', 'powersource']):
        selected.append('fluctuated_sites')
    if any(k in q_compact for k in ['fuelsummary', 'fueltrend', 'fuel', 'mdg', 'stationdg', 'onlymdvs']):
        selected.append('fuel_trend')
    is_score = any(k in q_compact for k in ['gridscoring', 'prevspost', 'scorebins', 'julyscore', 'octscore', 'scoring', 'score', 'gpi'])
    kpi_words = ['voice', 'erl', 'revenue', 'rev', 'data', 'gb', 'fuel', 'units', 'kwh', 'avail', 'traffic', 'ls', 'loadshed', 'complaint', 'cut', 'ofc']
    # "grids at 90+", "weakest grid", "grid ranking" with no KPI named = the grid score
    if not is_score and re.search(r'\bgrids?\b', q) and re.search(r'\b(90|95|80)\b|target|band|rank|weak|best|worst|top|bottom|lowest|highest|improv|declin', q)             and not any(k in q_compact for k in kpi_words):
        is_score = True
    if is_score:
        selected.append('grid_scoring_pre_vs_post')
    if any(k in q_compact for k in ['revenuecategory', 'grandtotal']):
        selected.append('revenue_category')
    if any(k in q_compact for k in ['networkkpireports', 'wk44sum', 'kpireport']):
        selected.append('network_kpi_reports')
    if any(k in q_compact for k in ['networkkpigrid', 'kpigrid']):
        selected.append('chat_agent_networkkpigrid')

    has_tat = any(k in q_compact for k in ['l3tat', 'tatstatus', 'withintat', 'tatdept', 'tatsubdept', 'arpulevel', 'msisdnrevenue', 'serialno', 'ccinvalid']) or bool(re.search(r'\b(tat|l-?3)\b', q))
    has_crs = any(k in q_compact for k in ['crse2e', 'crsnomc', 'satisfaction', 'ivrstatus', 'consideredforcrs', 'crsreversion']) or bool(re.search(r'\bcrs\b', q))
    has_crr = any(k in q_compact for k in ['crre2e', 'crrnomc', 'crrindicator', 'consideredforcrr', 'deskforcrr', 'leveldescription']) or (bool(re.search(r'\bcrr\b', q)) and 'tracker' not in q_compact)

    if (has_tat and has_crs) or (has_tat and has_crr) or (has_crs and has_crr):
        return [
            'chat_agent_rctocomplaint',
            'rcto_crr_e2e_regions',
            'rcto_crr_nomc',
            'rcto_crs_e2e_regions',
            'rcto_crs_nomc',
            'rcto_l3_tat',
        ]

    if has_tat:
        selected.append('rcto_l3_tat')
    if has_crs:
        if 'nomc' in q_compact and 'e2e' not in q_compact:
            selected.append('rcto_crs_nomc')
        elif 'e2e' in q_compact and 'nomc' not in q_compact:
            selected.append('rcto_crs_e2e_regions')
        else:
            selected.extend(['rcto_crs_e2e_regions', 'rcto_crs_nomc'])
    if has_crr:
        if 'nomc' in q_compact and 'e2e' not in q_compact:
            selected.append('rcto_crr_nomc')
        elif 'e2e' in q_compact and 'nomc' not in q_compact:
            selected.append('rcto_crr_e2e_regions')
        else:
            selected.extend(['rcto_crr_e2e_regions', 'rcto_crr_nomc'])

    if re.search(r'\bc\.?c\b', q):       # "CC" = customer complaints
        q_compact += 'complaint'
    if any(k in q_compact for k in ['complaint', 'rcto', 'msisdn', 'customer', 'ticket', 'resolution', 'cpm', 'crm', 'hvc', 'coverage', 'speed', 'servicetitle', 'handlenotes', 'smr', 'fops', 'maintagging', 'tagging', 'subtagging', 'routingteam', 'closurestate', 'retailer']):
        if not any(t.startswith('rcto_') for t in selected) or 'cpm' in q_compact or 'chat_agent_rctocomplaint' in q:
            if 'chat_agent_rctocomplaint' not in selected:
                selected.append('chat_agent_rctocomplaint')

    if any(k in q for k in ['ofc', 'opc', 'optical', 'break', 'fiber', 'fibre', 'power cut', 'outage', 'rca', 'route cause', 'root cause', 'rms', 'vendor', 'ring', 'spur', 'cmpak', 'mttr', 'restor', 'section'])             or re.search(r'\bf\.?c\b|\bcuts?\b', q):
        if 'chat_agent_ofcbreak' not in selected:
            selected.append('chat_agent_ofcbreak')

    has_tracker_kpis = any(k in q_compact for k in [
        'tracker', 'gridexcellence', 'grid', 'voice', 'erl', 'data', 'gb', 'revenue', 'rev',
        'kwh', 'units', 'billing', 'underutilized', 'bbtype', 'liion', 'agm', 'licapacity',
        'chronic', 'platinum', 'gold', 'silver', 'bronze', 'lrs', 'hub', 'single', 'ftts',
        'ptn', 'sharing', 'btsa', 'traffic'
    ])

    if is_score and not any(k in q_compact for k in ['voice', 'erl', 'revenue', 'rev', 'data', 'gb', 'fuel', 'units', 'kwh', 'avail', 'traffic']):
        has_tracker_kpis = False      # a grid / sub-region / Central "score" question: the scoring table alone
    if has_tracker_kpis and not any(t.startswith('rcto_') or t == 'chat_agent_rctocomplaint' for t in selected):
        if 'tracker' not in selected:
            selected.append('tracker')
    elif any(k in q for k in ['avail', 'vaial', 'avial', 'ls', 'load', 'shedding', '2025', '2026', 'mom', 'month']) and not selected:
        if is_followup_query(query) and last_tables:
            selected.extend(last_tables)
        elif 'availability report' in q or 'networkavailabilityreport' in q_compact:
            selected.append('chat_agent_networkavailability')
        else:
            selected.append('tracker')          # availability / load shedding: the same Tracker sheet the dashboards use

    if any(k in q for k in ['pending', 'current status', 'missing']) and not selected:
        selected = ['tracker', 'down_cell']
    if 'not_operational_dg' in selected and 'fuel_trend' in selected and not any(k in q_compact for k in ['fuel', 'litre', 'liter']):
        selected.remove('fuel_trend')

    if not selected:
        if is_followup_query(query) and last_tables:
            selected = list(last_tables)
        else:
            selected = ['tracker']

    unique_selected = []
    for t in selected:
        if t not in unique_selected:
            unique_selected.append(t)
    return unique_selected[:6]


_TRACKER_FAMILIES = {   # monthly KPI column family -> words that ask for it
    'cella': ['avail', 'avl', 'cella', 'uptime'],
    'ls': ['loadshed', 'load shed', ' ls', 'ls ', 'shedding'],
    'voice': ['voice', 'erl', 'traffic'],
    'data': ['data', ' gb', 'gb ', 'traffic'],
    'rev': ['revenue', 'rev ', ' rev', 'pkr'],
    'fuel': ['fuel', 'litre', 'liter', 'diesel'],
    'units': ['unit', 'kwh', 'electric', 'power consumption', 'billing'],
}


def _tracker_family(col):
    if col.startswith('ytd_'):
        return 'ytd'
    if col.startswith('cella_'):
        return 'cella'
    if re.search(r'_ls$', col):
        return 'ls'
    for k, pat in (('voice', 'voice'), ('data', 'data_gb'), ('fuel', 'fuel'), ('units', 'units'), ('units', 'kwh')):
        if pat in col:
            return k
    if col.startswith('rev_'):
        return 'rev'
    return None


def tracker_families(query: str):
    """KPI families a question names (None = not sure, send every column)."""
    q = ' ' + (query or '').lower() + ' '
    fams = {f for f, words in _TRACKER_FAMILIES.items() if any(w in q for w in words)}
    return fams or None


def get_table_metadata_with_categories(table_names: list, query: str = None) -> str:
    from sqlalchemy import inspect, text
    from . import db
    engine = db.get_engine()
    inspector = inspect(engine)
    existing_tables = set(inspector.get_table_names())
    output_blocks = []

    category_keywords = [
        'sub_region', 'subregion', 'sub region', 'sub-region', 'region',
        'technology', 'classification', 'rca', 'status', 'category', 'dg_status',
        'sharing_status', 'bb_type', 'hub_single', 'main_tagging', 'main tagging',
        'month', 'unnamed: 0', 'satisfaction', 'ivr status', 'tat status',
        'routing team', 'team', 'crr indicator', 'desk for crr', 'ofc', 'power_source',
        'alarm_title', 'severity', 'now_score_bins', 'revenue_category', 'grid', 'ofc_non_ofc', 'network_type', 'ring_spur', 'year',
        'source month', 'operational_status', 'city'
    ]

    with engine.connect() as conn:
        for table in table_names:
            if table not in existing_tables:
                continue
            fams = tracker_families(query) if table == 'tracker' and query else None
            ckey = table + ('|' + ','.join(sorted(fams)) if fams else '')
            if ckey in SCHEMA_AND_VALUES_CACHE:
                output_blocks.append(SCHEMA_AND_VALUES_CACHE[ckey])
                continue

            cols = [col['name'] for col in inspector.get_columns(table)]
            if fams:   # keep the site columns, the YTD columns and only the monthly families the question asks about
                cols = [c for c in cols if _tracker_family(c) in (None, 'ytd') or _tracker_family(c) in fams]
            cat_samples = []

            for col in cols:
                if any(ck in col.lower() for ck in category_keywords):
                    try:
                        res = conn.execute(text(f'SELECT DISTINCT "{col}" FROM "{table}" WHERE "{col}" IS NOT NULL LIMIT 41'))
                        vals = sorted({str(r[0]).strip() for r in res if r[0] is not None and str(r[0]).strip() != ''})
                        if vals:
                            tag = 'ALL values' if len(vals) <= 40 else 'sample values'
                            cat_samples.append(f'  * "{col}" {tag}: {vals[:40] if len(vals) <= 40 else vals[:8]}')
                    except Exception:
                        pass

            cols_list = ', '.join('"%s"' % c for c in cols)
            block = f'Table: "{table}"\nExact Columns: {cols_list}'
            if cat_samples:
                block += "\nSample Values:\n" + "\n".join(cat_samples)

            SCHEMA_AND_VALUES_CACHE[ckey] = block
            output_blocks.append(block)

    return "\n\n".join(output_blocks)


_ROUND_RE = re.compile(r'ROUND\s*\(\s*((?:[^(),]|\([^()]*\))+?)\s*,\s*(\d+)\s*\)', re.IGNORECASE)


def fix_postgres_sql(sql: str) -> str:
    def repl(match):
        expr = match.group(1).strip()
        digits = match.group(2)
        if not expr.lower().endswith('::numeric'):
            return f"ROUND(({expr})::numeric, {digits})"
        return match.group(0)

    fixed = _ROUND_RE.sub(repl, sql)
    fixed = _ROUND_RE.sub(repl, fixed)
    # TRIM("col") on a numeric column fails ("btrim(double precision) does not exist"): trim its text form instead
    return re.sub(r'\bTRIM\s*\(\s*("[^"]+"|[A-Za-z_]\w*)\s*\)', lambda m: f'TRIM({m.group(1)}::text)', fixed, flags=re.I)


def adjust_sql_limit(sql: str, user_query: str) -> str:
    q_lower = user_query.lower()

    explicit_limit_match = re.search(r'\b(?:top|limit|first|show|give\s+me)\s+(\d+)\b|\b(\d+)\s+(?:rows|sites|records|complaints|cells|dgs|links|alarms)\b', q_lower)
    requested_limit = None
    if explicit_limit_match:
        val = explicit_limit_match.group(1) or explicit_limit_match.group(2)
        if val and int(val) not in (2025, 2026, 2027, 1, 2, 3):
            requested_limit = int(val)

    if ('GROUP BY' in sql.upper() or 'UNION ALL' in sql.upper()) and not requested_limit:
        sql = re.sub(r'\s+LIMIT\s+\d+\s*;?$', ';', sql, flags=re.IGNORECASE)
        return sql

    if requested_limit:
        if re.search(r'\bLIMIT\s+\d+\b', sql, flags=re.IGNORECASE):
            sql = re.sub(r'\bLIMIT\s+\d+\b', f'LIMIT {requested_limit}', sql, flags=re.IGNORECASE)
        else:
            sql = sql.rstrip(';') + f' LIMIT {requested_limit};'
        return sql

    limit_match = re.search(r'\bLIMIT\s+(\d+)\b', sql, flags=re.IGNORECASE)
    if limit_match:
        current_limit = int(limit_match.group(1))
        if current_limit < 100 and str(current_limit) not in q_lower:
            sql = re.sub(r'\bLIMIT\s+\d+\b', 'LIMIT 100', sql, flags=re.IGNORECASE)

    return sql


def extract_sql(raw_text: str, user_query: str = "") -> str:
    cleaned = re.sub(r"<think>.*?</think>", "", raw_text, flags=re.DOTALL).strip()
    match = re.search(r"```(?:sql)?\s*(.*?)\s*```", cleaned, flags=re.DOTALL | re.IGNORECASE)
    if match:
        cleaned = match.group(1).strip()
    sql = cleaned.rstrip(';') + ';'
    if _dialect() == 'postgresql':
        sql = fix_postgres_sql(sql)
    if user_query:
        sql = accuracy.adjust_limit(sql, user_query)
    return accuracy.harden_sql(sql, _dialect())


def is_safe_select(sql: str) -> bool:
    body = sql.strip().rstrip(';').strip()
    return body.upper().startswith(('SELECT', 'WITH')) and ';' not in body and not _FORBIDDEN_SQL.search(body)


def invoke_llm_with_retry(llm, prompt: str) -> str:
    for attempt in range(2):
        try:
            return llm.invoke(prompt).content.strip()
        except Exception as e:
            err_str = str(e)
            if ('429' in err_str or 'rate_limit' in err_str.lower()) and attempt == 0:
                print("[Groq TPM Rate Limit hit - waiting 6 seconds...]")
                time.sleep(6)
                continue
            raise


def build_markdown_table(col_names: list, rows: list) -> str:
    if not rows:
        return ""
    clean_headers = [str(c).replace('_', ' ').title() for c in col_names]
    header = "| " + " | ".join(clean_headers) + " |"
    sep = "| " + " | ".join(["---"] * len(col_names)) + " |"
    body_lines = []
    is_label = [bool(re.search(r'(^|_)(year|yr|month_no|month_num|week|site_id|site|id)$', str(c).lower())) for c in col_names]
    for r in rows:
        formatted_cells = []
        for j, val in enumerate(r):
            if is_label[j] and isinstance(val, (int, float)) and float(val).is_integer():
                formatted_cells.append(str(int(val)))
            elif isinstance(val, float):
                if val.is_integer():
                    formatted_cells.append(f"{int(val):,}")
                else:
                    formatted_cells.append(f"{val:,.2f}")
            elif isinstance(val, int):
                formatted_cells.append(f"{val:,}")
            elif val is None:
                formatted_cells.append("–")
            else:
                formatted_cells.append(str(val).replace('|', '/'))
        body_lines.append("| " + " | ".join(formatted_cells) + " |")
    return "\n".join([header, sep] + body_lines)


def build_visual_payload(user_query: str, col_names: list, rows: list):
    if not rows or len(col_names) < 2 or len(rows) < 2:
        return None

    vis_rows = rows[:25]
    x_labels = [str(r[0]) if r[0] is not None else "N/A" for r in vis_rows]

    series_list = []
    for col_idx in range(1, len(col_names)):
        s_name = str(col_names[col_idx]).replace('_', ' ').title()
        s_vals = []
        has_numeric = False
        for r in vis_rows:
            v = r[col_idx]
            if isinstance(v, (int, float)):
                s_vals.append(round(float(v), 2))
                has_numeric = True
            else:
                try:
                    s_vals.append(round(float(str(v).replace(',', '')), 2))
                    has_numeric = True
                except Exception:
                    s_vals.append(0)
        if has_numeric:
            series_list.append({"name": s_name, "data": s_vals})

    if not series_list:
        return None

    q_lower = user_query.lower()
    chart_type = "bar"
    if any(k in q_lower for k in ['line', 'trend', 'mom', 'month', 'over time', 'trajectory']):
        chart_type = "line"
    elif "dashboard" in q_lower:
        chart_type = "dashboard"
    elif len(series_list) >= 2 and any(k in q_lower for k in ['combo', 'vs', 'compare']):
        chart_type = "combo"

    kpis = []
    for s in series_list[:3]:
        vals = [v for v in s["data"] if v is not None]
        if vals:
            kpis.append({
                "label": s["name"],
                "avg": round(sum(vals) / len(vals), 2),
                "max": round(max(vals), 2),
                "latest": vals[-1]
            })

    return {
        "mode": chart_type,
        "title": user_query[:80],
        "categories": x_labels,
        "series": series_list,
        "kpis": kpis
    }


def _run_query(sql: str):
    from . import db
    from sqlalchemy import text
    with db.read_only_connection() as conn:
        result = conn.execute(text(sql))
        return list(result.keys()), result.fetchmany(200)


@require_POST
def chat_with_data(request):
    try:
        payload = json.loads(request.body or b'{}')
    except ValueError:
        payload = {}
    user_query = str(payload.get('query', '')).strip()

    if not user_query:
        return JsonResponse({"error": "Please enter a question."}, status=400)

    q_lower = user_query.lower()
    ctx = _context(request)

    if q_lower in ['hi', 'hello', 'hey', 'salam', 'assalam o alaikum', 'aoa']:
        return JsonResponse({
            "answer": (
                "Hello! I am your **ZeeChatbot Telecom Intelligence Assistant**. Ask me about Network Availability, "
                "Load Shedding, Revenue, Voice/Data Traffic, OFC Breaks, all RCTO Complaint tables (CPM, CRR, CRS, L-3 TAT), "
                "and all updated Grid tables in `ZeeDashboard`!"
            )
        })

    acronym_answer = _check_acronym_definition_query(user_query)
    if acronym_answer:
        return JsonResponse({"answer": acronym_answer})

    if any(w in q_lower for w in ['password', 'secret_key', 'api_key', 'credential']) or _CUD_INTENT_RE.search(user_query):
        return JsonResponse({
            "answer": (
                "🔒 **Read-Only Policy Restriction:** I am strictly configured for **Read-Only Analytics, Comparisons, and Visualizations**. "
                "I cannot perform **Create, Update, Delete (CUD)**, or destructive database operations."
            )
        })

    api_key = getattr(settings, 'GROQ_API_KEY', None)
    if not api_key:
        return JsonResponse({"error": "GROQ_API_KEY is not set."}, status=503)

    try:
        from langchain_groq import ChatGroq
        from . import db
        dialect = db.dialect()
        dialect_label = 'PostgreSQL' if dialect == 'postgresql' else 'SQLite'

        llm = ChatGroq(
            temperature=0,
            model_name=settings.CHAT_MODEL,
            api_key=api_key,
            max_tokens=2048,
            reasoning_effort="low",
        )

        wants_visual = bool(_VISUAL_INTENT_RE.search(user_query))
        is_followup = is_followup_query(user_query)
        is_pure_visual_followup = (
            wants_visual
            and is_followup
            and len(ctx["last_rows"]) > 0
            and not any(k in q_lower for k in ['site', 'ofc', 'tat', 'crr', 'crs', 'vswr', 'down', 'fuel', '2025', '2026'])
        )

        capped = False
        if is_pure_visual_followup and len(ctx["last_rows"]) <= 50:
            col_names = ctx["last_cols"]
            compact_rows = ctx["last_rows"]
            sql_query = ctx["last_sql_query"]
        else:
            relevant_tables = select_relevant_tables(user_query, ctx["last_tables"])
            schema_with_categories = get_table_metadata_with_categories(relevant_tables, user_query)
            if not schema_with_categories:
                return JsonResponse({
                    "answer": "⚠️ **Chat data is not loaded yet.** Please check PostgreSQL `ZeeDashboard` connection or run `python manage.py load_chat_data`."
                })

            followup_context_block = ""
            if is_followup and ctx["last_user_query"]:
                followup_context_block = f"""
PREVIOUS CONVERSATION TURN (the current question is a follow-up of it):
- Previous User Question: {ctx["last_user_query"]}
- Previous SQL Executed: {ctx["last_sql_query"]}
"""

            visual_sql_hint = ""
            if wants_visual:
                visual_sql_hint = """
- VISUAL / CHART REQUIREMENT:
  - Column 1 MUST be the category label, Columns 2..N MUST be numeric KPIs.
  - Aggregate (`GROUP BY`) or use `LIMIT 15` so the chart has 3 to 20 clean data points.
"""

            sql_prompt = f"""You are the Lead {dialect_label} Architect for Telecom Network Intelligence.
Write ONLY a valid read-only {dialect_label} `SELECT` query to answer the user's question.

{telecom_domain_rules(dialect)}
{followup_context_block}

SCHEMA:
{schema_with_categories}

{accuracy.table_notes(relevant_tables)}

STRICT SQL RULES:
1. Return ONLY raw read-only SQL (`SELECT ...`). Never generate INSERT, UPDATE, DELETE, DROP, ALTER, or CREATE.
2. Wrap all table and column names in double quotes using the EXACT column names shown in `Exact Columns` above.
3. CRITICAL: NEVER write `SELECT *`! Select only aggregated or specific columns needed.
4. For multi-metric MoM / summary queries (e.g., LS, Availability, Revenue, Data, Traffic):
   - Pick ONLY columns that actually exist in `Exact Columns` of the selected table(s).
   - If a requested concept (like "traffic") is represented as voice/erlang or data volume in `Exact Columns`, use the closest matching column(s) from `Exact Columns` rather than inventing a column name.
   - Always normalize case with `UPPER(TRIM(...))` when grouping by text status columns (like `"ofc_non_ofc"`).
{visual_sql_hint}
{sql_rules(dialect)}

User Question: {user_query}
SQL:"""

            sql_response = invoke_llm_with_retry(llm, sql_prompt)
            sql_query = extract_sql(sql_response, user_query)

            if not sql_query.upper().lstrip().startswith(("SELECT", "WITH")):
                return JsonResponse({
                    "answer": "I specialize in **Telecom Data Analytics**. Please ask a question about Network Availability, Load Shedding, Revenue, Voice/Data Traffic, OFC Breaks, RCTO Complaints (CPM, CRR, CRS, L-3 TAT), or Grid KPIs."
                })
            if not is_safe_select(sql_query) and not _FORBIDDEN_SQL.search(sql_query):
                # usually two statements or extra text: ask the model once more for a single clean query
                sql_query = extract_sql(invoke_llm_with_retry(llm, sql_prompt + " (Return exactly ONE SQL statement, nothing else.)"), user_query)
            if not is_safe_select(sql_query):
                if _FORBIDDEN_SQL.search(sql_query):
                    return JsonResponse({"answer": "🔒 **Security Policy Restriction:** Only read-only `SELECT` queries are supported. CUD operations are blocked."})
                return JsonResponse({"answer": "I could not build a correct query for this question. Please ask it in smaller parts (for example one KPI and one month)."})

            print(f"\n[Selected Tables]: {relevant_tables}")
            print(f"[Generated SQL]:\n{sql_query}\n")

            try:
                col_names, rows = _run_query(sql_query)
            except Exception as db_err:
                print(f"[SQL Error - Triggering Self-Healing Retry]: {db_err}")
                used = [x for x in re.findall(r'(?:FROM|JOIN)\s+"?([A-Za-z_][\w]*)"?', sql_query, flags=re.I) if x not in relevant_tables]
                if used:
                    relevant_tables = relevant_tables + used
                    schema_with_categories = get_table_metadata_with_categories(relevant_tables)
                fix_prompt = f"""Your {dialect_label} query failed with this error:
{str(db_err)}

Fix the read-only SELECT query using ONLY the exact column names from the schema below (double-quoted):
{sql_rules(dialect)}

{schema_with_categories}

{accuracy.table_notes(relevant_tables)}

Return ONLY one SQL statement (no explanation, no comments).
User Question: {user_query}
Corrected SQL:"""
                retry_response = invoke_llm_with_retry(llm, fix_prompt)
                sql_query = extract_sql(retry_response, user_query)
                if not is_safe_select(sql_query):
                    if _FORBIDDEN_SQL.search(sql_query):
                        return JsonResponse({"answer": "🔒 **Security Policy Restriction:** Only read-only queries are supported."})
                    return JsonResponse({"answer": "I could not build a correct query for this question. Please rephrase it, for example name the sub-region and the month."})
                col_names, rows = _run_query(sql_query)

            capped = len(rows) >= 200
            compact_rows = []
            for r in rows:
                compact_rows.append(tuple(round(float(v), 2) if isinstance(v, float) or type(v).__name__ == 'Decimal' else v for v in r))

            ctx["last_user_query"] = user_query
            ctx["last_sql_query"] = sql_query
            ctx["last_tables"] = relevant_tables
            ctx["last_cols"] = col_names
            ctx["last_rows"] = compact_rows

        visual_payload = None
        if wants_visual or any(k in q_lower for k in ['compare', 'comparison', 'trend', 'vs', 'versus', 'diffrence', 'difference']):
            visual_payload = build_visual_payload(user_query, col_names, compact_rows)

        full_markdown_table = build_markdown_table(col_names, compact_rows)

        exec_summary = accuracy.grounded_summary(user_query, col_names, compact_rows, capped)

        answer_text = f"{full_markdown_table}\n\n{exec_summary}" if full_markdown_table else exec_summary
        return JsonResponse({"answer": answer_text, "visual": visual_payload})

    except ImportError as e:
        return JsonResponse({"error": f"Chatbot package missing ({e.name})."}, status=503)
    except Exception as e:
        err_msg = str(e).splitlines()[0] if str(e) else "Unknown error"
        print(f"[Unhandled Error]: {e}")
        if '429' in err_msg or 'rate limit' in err_msg.lower() or 'rate_limit' in err_msg.lower():
            wait = re.search(r'try again in ([0-9]+m)?([0-9.]+s)?', err_msg)
            when = (' Please try again in about ' + (wait.group(1) or '').replace('m', ' min') + '.') if wait and wait.group(1) else ' Please try again later.'
            return JsonResponse({"answer": "⏳ **The AI model's usage limit has been reached for now.**" + when})
        err_msg = re.sub(r'org_[A-Za-z0-9]+', 'org', err_msg)[:200]
        return JsonResponse({
            "answer": (
                f"⚠️ **Query Could Not Be Completed:** `{err_msg}`\n\n"
                "- Try asking for 1–2 KPIs at a time (e.g., *'Compare Sub-Region availability and load shedding'* or *'Show Not Operational DGs'*)."
            )
        })