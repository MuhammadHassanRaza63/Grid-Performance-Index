"""Voice agent (ElevenLabs) <-> project database bridge — Multi-Team Complete Data, Noise Filter, Tabular + Spoken TTS, & Zero-CUD.

Endpoints:
    POST /chat/voice/query/     header X-Voice-Secret: <VOICE_WEBHOOK_SECRET>     body {"query": "..."}   (ElevenLabs webhook tool)
    GET  /chat/voice/health/    header X-Voice-Secret: <VOICE_WEBHOOK_SECRET>
    GET  /chat/voice/session/   browser voice panel: signed ElevenLabs conversation URL (the API key stays on the server)
    POST /chat/voice/ask/       browser voice panel: the agent's client tool `query_zee_database` (CSRF-protected)
"""
import hmac
import json
import re
from decimal import Decimal

from django.conf import settings
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_GET, require_POST

from . import views as chat_views

NOT_IN_DB = "Ye information mere database mein maujood nahi hai, is liye main iska jawab nahi de sakta."
NO_RECORD = "Database mein is filter ke liye koi record nahi mila."
READ_ONLY = "Main sirf read-only analytics aur comparisons ke liye authorized hoon. Create, Update, ya Delete operations allowed nahi hain."
RETRY_MSG = ("Ye sawal database se resolve nahi ho saka. Please thoda specific poochein, "
             "masalan region, mahina ya site ID bata dein.")

VOICE_CONVERSATION_CONTEXT = {
    "last_user_query": "",
    "last_sql_query": "",
    "last_tables": [],
    "last_answer": ""
}

_NUM = re.compile(r'\d[\d,]*(?:\.\d+)?')
_NOISE_RE = re.compile(r'^[\s\.\,\?\!\@\#\-\_]+$|keyboard\s*clacking|background\s*noise|inaudible|typing', re.IGNORECASE)


def _authorized(request) -> bool:
    secret = getattr(settings, 'VOICE_WEBHOOK_SECRET', '')
    if not secret:
        return False
    return hmac.compare_digest(request.headers.get('X-Voice-Secret', ''), secret)


def _clean_for_tts(text: str) -> str:
    """Strips markdown/symbols and keeps clean digits, decimals (.), and percentages (%)."""
    text = re.sub(r"<think>.*?</think>", "", text, flags=re.DOTALL)
    text = re.sub(r"[*_`#>|•\-]", " ", text)
    text = re.sub(r'\bLS\b', 'Load Shedding', text)
    text = re.sub(r'\bFTR\b', 'First Time Resolution', text)
    text = re.sub(r'\bCRR\b', 'Customer Resolution Rate', text)
    text = re.sub(r'\bCRS\b', 'Customer Resolution Satisfaction', text)
    text = re.sub(r'\b(CRM|CPM)\b', 'Customer Perception Management', text)
    text = re.sub(r'\bTAT\b', 'Turn Around Time', text)
    text = re.sub(r'(\d+)\s+point\s+(\d+)', r'\1.\2', text, flags=re.IGNORECASE)
    return re.sub(r"\s+", " ", text).strip()


def _is_num(v) -> bool:
    return isinstance(v, (int, float, Decimal)) and not isinstance(v, bool)


def _fmt(v) -> str:
    if v is None:
        return "–"
    if _is_num(v):
        f = float(v)
        return f"{int(f):,}" if f == int(f) else f"{f:,.2f}".rstrip('0').rstrip('.')
    return str(v)


def _to_floats(text: str):
    out = []
    for m in _NUM.findall(text):
        try:
            out.append(float(m.replace(',', '')))
        except ValueError:
            pass
    return out


def _allowed_numbers(user_query, cols, rows):
    allowed = {float(len(rows)), 2025.0, 2026.0, 5.0, 6.0, 10.0, 12.0}
    allowed.update(float(i) for i in range(1, 13))
    allowed.update(_to_floats(user_query))
    for c in cols:
        allowed.update(_to_floats(str(c)))
    for r in rows:
        for v in r:
            if _is_num(v):
                f = float(v)
                allowed.update({f, round(f, 2), round(f, 1), round(f), float(int(f))})
            elif v is not None:
                allowed.update(_to_floats(str(v)))
    return allowed


def _ungrounded(answer, user_query, cols, rows):
    allowed = _allowed_numbers(user_query, cols, rows)
    bad = []
    for n in _to_floats(answer):
        if not any(abs(n - a) <= max(0.02, abs(a) * 0.005) for a in allowed):
            bad.append(n)
    return bad


def _rule_based_answer(cols, rows):
    clean_cols = [str(c).replace('_', ' ') for c in cols]
    if len(rows) == 1:
        items = [f"{c} is {_fmt(v)}" for c, v in zip(clean_cols, rows[0]) if v is not None]
        return "Database ke mutabiq, " + ", aur ".join(items) + "."
    parts = []
    for r in rows[:6]:
        row_txt = ", ".join(f"{c} {_fmt(v)}" for c, v in zip(clean_cols, r) if v is not None)
        parts.append(row_txt)
    tail = f" Kul {len(rows)} records hain." if len(rows) > 6 else ""
    return "Database ke mutabiq: " + ". ".join(parts) + "." + tail


_SAY_RULES = """STRICT VOICE & WRITTEN TRANSCRIPT RULES (live voice database analyst):
1. ALWAYS write ALL numbers, decimals (.), and percentages (%) strictly as numeric digits (e.g., 410, 98.22%, 6,953) — NEVER spell numbers out in English, Urdu, or Roman Urdu words (NEVER write "chaar soo daas" or "four hundred ten").
2. Use ONLY the facts and numbers present in DATA below. Do NOT invent or estimate any number not in DATA.
3. If DATA contains multiple teams (e.g., FOPs C1 to C6) or multiple months (Jan to Oct), summarize ALL teams/groups present in DATA concisely—do NOT stop after just the first team!
4. Keep the spoken response natural and concise (3 to 5 short sentences, max 95 words).
5. NO markdown, NO tables, NO bullet points, NO asterisks, NO emojis in the spoken answer.
6. Reply in the exact language of the caller (English, Urdu, or Roman Urdu). Keep telecom terms (Availability, Load Shedding, OFC, CRR, CRS, TAT) in English.
7. NEVER call "LS" Lost-Signal or traffic throttling—LS ALWAYS means "Load Shedding".
8. Never mention any telecom operator or company brand name."""


def _query_from(request) -> str:
    try:
        payload = json.loads(request.body or b'{}')
    except ValueError:
        payload = {}
    return re.sub(r'^[@#.\s]+', '', str(payload.get('query', '')).strip()).strip()


_SESSION_CTX = {}


def _session_ctx(request):
    """Voice follow-up memory per browser session (the webhook keeps the shared one)."""
    try:
        if not request.session.session_key:
            request.session.save()
        key = request.session.session_key
    except Exception:
        return VOICE_CONVERSATION_CONTEXT
    if len(_SESSION_CTX) > 500:
        _SESSION_CTX.clear()
    return _SESSION_CTX.setdefault(key, {"last_user_query": "", "last_sql_query": "", "last_tables": [], "last_answer": ""})


@csrf_exempt
@require_POST
def voice_query(request):
    if not _authorized(request):
        return JsonResponse({"error": "unauthorized"}, status=401)
    return _respond(_query_from(request), VOICE_CONVERSATION_CONTEXT)


@require_POST
def voice_ask(request):
    """Client tool of the in-page voice agent: same answer as the webhook, plus the result table for the chat."""
    return _respond(_query_from(request), _session_ctx(request))


@require_GET
def voice_session(request):
    """Start of an in-page voice call: a signed conversation URL from ElevenLabs (or the agent id if no API key is set)."""
    agent = getattr(settings, 'ELEVENLABS_AGENT_ID', '')
    key = getattr(settings, 'ELEVENLABS_API_KEY', '')
    if not agent:
        return JsonResponse({"error": "Voice agent is not configured: set ELEVENLABS_AGENT_ID (and ELEVENLABS_API_KEY) on the server."}, status=503)
    if not key:
        return JsonResponse({"agent_id": agent})
    import urllib.error
    import urllib.parse
    import urllib.request
    try:                                # no credits left -> ElevenLabs drops every call after ~20 s; say so straight away
        with urllib.request.urlopen(urllib.request.Request("https://api.elevenlabs.io/v1/user/subscription", headers={"xi-api-key": key}), timeout=10) as r:
            sub = json.loads(r.read())
        used, limit = sub.get("character_count"), sub.get("character_limit")
        if isinstance(used, int) and isinstance(limit, int) and limit and used >= limit:
            import datetime
            reset = sub.get("next_character_count_reset_unix")
            when = datetime.datetime.fromtimestamp(reset).strftime("%d %b %Y") if reset else "the next billing date"
            return JsonResponse({"error": f"ElevenLabs voice credits are used up ({used:,}/{limit:,}, {sub.get('tier', '')} plan). "
                                          f"Voice calls work again after {when}, or with a paid plan / another API key.",
                                 "code": "no_credits"}, status=503)
    except Exception:
        pass                            # key without User permission: let the call try
    url = "https://api.elevenlabs.io/v1/convai/conversation/get-signed-url?agent_id=" + urllib.parse.quote(agent)
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"xi-api-key": key}), timeout=15) as r:
            signed = json.loads(r.read()).get("signed_url")
    except urllib.error.HTTPError as e:
        return JsonResponse({"error": f"ElevenLabs refused the session (HTTP {e.code}). Check ELEVENLABS_API_KEY / ELEVENLABS_AGENT_ID."}, status=502)
    except Exception:
        return JsonResponse({"error": "ElevenLabs could not be reached from the server."}, status=502)
    if not signed:
        return JsonResponse({"error": "ElevenLabs did not return a session URL."}, status=502)
    return JsonResponse({"signed_url": signed})


def _respond(user_query, ctx):
    if not user_query or _NOISE_RE.search(user_query) or len(user_query) < 3:
        return JsonResponse({"answer": "Awaaz clear nahi aayi, please apna network data sawal dobara poochein."})

    q = user_query.lower()

    if q in ['hi', 'hello', 'hey', 'salam', 'assalam o alaikum', 'aoa']:
        return JsonResponse({
            "answer": "Assalam o Alaikum! Main Zee hoon. Aap network ki availability, load shedding, revenue, OFC cuts, ya customer complaints ka analysis aur comparison pooch sakte hain."
        })

    if any(k in q for k in ['plot', 'chart', 'graph', 'dashboard', 'chatbot']) and not any(
        d in q for d in ['avail', 'ls', 'load', 'complaint', 'crr', 'crs', 'tat', 'ofc', 'revenue', 'site', 'fops', 'central', 'month']
    ):
        return JsonResponse({
            "answer": "Ji bilkul! Main live network database se har KPI ka analysis kar sakta hoon, aur Zee Chatbot screen par interactive tables aur summaries bhi generate hote hain. Aap kis metric ka data dekhna chahte hain?"
        })

    if any(w in q for w in ['password', 'secret_key', 'api_key', 'credential']) or chat_views._CUD_INTENT_RE.search(user_query):
        return JsonResponse({"answer": READ_ONLY})

    api_key = getattr(settings, 'GROQ_API_KEY', None)
    if not api_key:
        return JsonResponse({"answer": "Server par GROQ API key set nahi hai."}, status=503)

    try:
        from langchain_groq import ChatGroq
        from . import db
        dialect = db.dialect()
        label = 'PostgreSQL' if dialect == 'postgresql' else 'SQLite'
        llm = ChatGroq(
            temperature=0,
            model_name=settings.CHAT_MODEL,
            api_key=api_key,
            max_tokens=1200,
            reasoning_effort="low"
        )

        is_followup = chat_views.is_followup_query(user_query)
        tables = chat_views.select_relevant_tables(user_query, ctx["last_tables"])
        if is_followup and ctx["last_tables"] and not tables:
            tables = list(ctx["last_tables"])

        schema = chat_views.get_table_metadata_with_categories(tables, user_query)
        if not schema:
            return JsonResponse({"answer": "Data abhi load nahi hua. Admin se load_chat_data chalwayen."})

        followup_block = ""
        if ctx["last_user_query"]:
            followup_block = f"""
PREVIOUS VOICE TURN (Use ONLY if the caller is asking a follow-up like "aur Central 2 ka?", "baqi teams ka?", or "month on month"):
- Previous Caller Question: {ctx["last_user_query"]}
- Previous SQL Executed: {ctx["last_sql_query"]}
"""

        is_multi_group = any(k in q for k in ['each', 'every', 'all', 'per', 'wise', 'month on month', 'mom', 'fops', 'sub region', 'sub-region', 'central', 'grid'])

        sql_prompt = f"""You are the Lead {label} Architect for Telecom Network Intelligence.
Write ONLY a valid read-only {label} `SELECT` query to answer the caller's voice question from the schema below.
If the question is garbled STT noise or completely unrelated to telecom network data (general knowledge, weather, jokes, random words), output ONLY: NO_DATA

{chat_views.telecom_domain_rules(dialect)}
{followup_block}

SCHEMA:
{schema}

{chat_views.accuracy.table_notes(tables)}

STRICT VOICE SQL RULES:
1. Return ONLY raw read-only SQL (`SELECT ...`) or `NO_DATA`. Never generate INSERT, UPDATE, DELETE, DROP, ALTER, or CREATE.
2. Wrap all table and column names in double quotes using exact `snake_case` names from SCHEMA.
3. NEVER use `SELECT *`! Select only the 1 to 5 aggregated columns needed.
4. When grouping by team, sub_region, region, grid, or month, DO NOT put `LIMIT 5` or `LIMIT 10` so ALL groups are returned!
5. For ungrouped top-N rankings without a specified number, use `LIMIT 5`.
{chat_views.sql_rules(dialect)}

Caller Question: {user_query}
SQL:"""

        raw = chat_views.invoke_llm_with_retry(llm, sql_prompt)
        if 'NO_DATA' in raw.upper() and 'SELECT' not in raw.upper():
            return JsonResponse({"answer": NOT_IN_DB})

        sql = chat_views.extract_sql(raw, user_query)
        if not chat_views.is_safe_select(sql):
            return JsonResponse({"answer": READ_ONLY})

        try:
            cols, rows = chat_views._run_query(sql)
        except Exception as db_err:
            print(f"[Voice SQL Self-Healing Retry]: {db_err}")
            fix = f"""Your {label} query failed with error: {db_err}
Fix it using ONLY exact snake_case column names below; double-quote all table and column names.
{chat_views.sql_rules(dialect)}

{schema}

{chat_views.accuracy.table_notes(tables)}

Caller Question: {user_query}
Corrected SQL:"""
            sql = chat_views.extract_sql(chat_views.invoke_llm_with_retry(llm, fix), user_query)
            if not chat_views.is_safe_select(sql):
                return JsonResponse({"answer": READ_ONLY})
            cols, rows = chat_views._run_query(sql)

        rows = [tuple(round(float(v), 2) if isinstance(v, (float, Decimal)) else v for v in r) for r in rows]
        print(f"[Voice] Q={user_query!r} | Tables={tables} | rows={len(rows)} | SQL={sql}")

        if not rows or all(all(v is None for v in r) for r in rows):
            return JsonResponse({"answer": NO_RECORD})

        max_context_rows = 65 if is_multi_group else 12
        shown = rows[:max_context_rows]
        data_block = f"Columns: {list(cols)}\nTotal rows returned: {len(rows)} (showing {len(shown)})\nRows: {shown}"

        say_prompt = f"""You are reading live database results aloud over a voice call.
{_SAY_RULES}

Caller Question: {user_query}
DATA:
{data_block}

Spoken answer (use numeric digits like 410 and 98.22%, never spelled-out words, and cover all teams/months if grouped):"""

        answer = _clean_for_tts(chat_views.invoke_llm_with_retry(llm, say_prompt))

        bad = _ungrounded(answer, user_query, cols, shown)
        if bad or not answer:
            retry = say_prompt.replace("Spoken answer (use numeric digits like 410 and 98.22%, never spelled-out words, and cover all teams/months if grouped):", (
                f"WARNING: Your previous draft used numbers not in DATA: {bad}. "
                "Rewrite using ONLY exact numeric digits from DATA (e.g. 410).\nSpoken answer:"))
            answer = _clean_for_tts(chat_views.invoke_llm_with_retry(llm, retry))
            bad = _ungrounded(answer, user_query, cols, shown)

        if bad or not answer:
            print(f"[Voice] Ungrounded numbers {bad} -> falling back to rule-based spoken answer")
            answer = _rule_based_answer(cols, shown)

        table_md = chat_views.build_markdown_table(cols, shown)

        ctx["last_user_query"] = user_query
        ctx["last_sql_query"] = sql
        ctx["last_tables"] = tables
        ctx["last_answer"] = answer

        return JsonResponse({
            "answer": answer,
            "table_markdown": table_md,
            "source": "database",
            "rows": len(rows)
        })

    except ImportError as e:
        return JsonResponse({"answer": f"Server package missing: {e.name}"}, status=503)
    except Exception as e:
        print(f"[Voice query error]: {e}")
        if 'rate_limit' in str(e) or 'Error code: 429' in str(e):
            wait = re.search(r'try again in ([\dhms.]+)', str(e))
            return JsonResponse({"answer": "Abhi AI model ki limit poori ho gayi hai, is liye database query nahi ho saki. "
                                           + (f"Taqreeban {wait.group(1).split('.')[0]}s baad dobara poochein." if wait else "Thori der baad dobara poochein.")})
        return JsonResponse({"answer": RETRY_MSG})


@csrf_exempt
def voice_health(request):
    """GET /chat/voice/health/ (header X-Voice-Secret). Verifies all connected database tables and row counts."""
    if not _authorized(request):
        return JsonResponse({"error": "unauthorized"}, status=401)
    try:
        from sqlalchemy import inspect, text
        from . import db
        names = sorted([t for t in inspect(db.get_engine()).get_table_names() if not t.startswith(('django_', 'auth_', 'sqlite_'))])
        counts = {}
        with db.read_only_connection() as conn:
            for t in names:
                try:
                    counts[t] = conn.execute(text(f'SELECT COUNT(*) FROM "{t}"')).scalar()
                except Exception as e:
                    counts[t] = f"error: {e}"
        return JsonResponse({
            "database": "connected",
            "dialect": db.dialect(),
            "total_tables": len(counts),
            "tables": counts
        })
    except Exception as e:
        return JsonResponse({"database": "NOT connected", "error": str(e)}, status=500)