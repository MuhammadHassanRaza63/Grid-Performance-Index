"""The one place that says which month the site is on and which Excel file each number comes from.

sources.json is rewritten by `manage.py monthly_update`; every loader and builder asks here instead of naming a file or a month.
The Excel files stay in chat_agent/data/ (git-ignored); sources.json is committed, so the live site knows the month too.
"""
import json
from pathlib import Path

BASE = Path(__file__).resolve().parents[1]
FILE = Path(__file__).with_name("sources.json")
DATA = BASE / "chat_agent" / "data"
YEAR = 2026     # the dashboards compare 2025 with 2026; a new year needs a code change, so the update refuses it
KINDS = ("complaints", "ofc", "grid")
MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
FULL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]


def state():
    return json.loads(FILE.read_text(encoding="utf-8"))


def save(st):
    FILE.write_text(json.dumps(st, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def latest():
    """Newest data the site has had: {files, months}. During a test on an older month it is kept beside the test files."""
    st = state()
    return st.get("latest") or {"files": st["files"], "months": months()}


def months():
    """{'complaints': 'Nov-26', 'ofc': 'Aug-26', 'grid': 'Nov-26'}: the last month of each shared file. A card or plot follows the
    month of its own file, so a file for another month changes only what it feeds. Grid = availability, load shedding, traffic, revenue, scores."""
    st = state()
    return st.get("months") or {k: st["period"] for k in KINDS}


def testing():
    """True while a file of an older month is shown on purpose (test); the newest files are kept."""
    return "latest" in state()


def path(kind, newest=False):
    """Full path of the current file of one kind: complaints, ofc, grid, availability, lte, ctr."""
    return DATA / (latest() if newest else state())["files"][kind]


def period():
    return state()["period"]                      # 'Nov-26'


def month_no(kind=None):
    """11 for Nov: the last month of one shared file, or of the site (the newest of the three)."""
    return MON.index((months()[kind] if kind else period())[:3]) + 1


def label(back=0):
    """Month label, `back` months before the report month: label() = 'Nov-26', label(1) = 'Oct-26'."""
    i = YEAR * 12 + month_no() - 1 - back
    return f"{MON[i % 12]}-{i // 12 % 100:02d}"


def compare(m):
    """The one comparison rule of every dashboard, for data that ends in month m (1-12). The same rule is in site/js/period.js.
      quarter complete (Mar, Jun, Sep, Dec)  -> the quarter before vs this quarter (monthly averages)
      one month of the quarter               -> the quarter before vs that month
      two months of the quarter              -> the last two months against each other
    January-March have no quarter before them in this year, so they are compared month with month.
    Returns (base months, current months, base name, current name), e.g. ([4, 5, 6], [7, 8, 9], 'Q2', 'Q3')."""
    q, n = (m - 1) // 3 + 1, (m - 1) % 3 + 1
    if n == 2 or q == 1:
        return ([m - 1], [m], MON[m - 2], MON[m - 1]) if m > 1 else ([], [1], "", "Jan")
    first = 3 * q - 2
    base = [first - 3, first - 2, first - 1]
    return (base, [m], f"Q{q - 1}", MON[m - 1]) if n == 1 else (base, [first, first + 1, first + 2], f"Q{q - 1}", f"Q{q}")


def mean_of(series, months):
    """Average of a Jan.. list over the given months (1-12); None when one of them has no value."""
    v = [series[m - 1] if m <= len(series) else None for m in months]
    return sum(v) / len(v) if v and all(x is not None and x == x for x in v) else None


def context(request):
    """Template context: the report month, for texts that name it."""
    return {"data_now": label(), "data_prev": label(1), "data_py": f"{period()[:3]}-{YEAR % 100 - 1}"}


def add_tracker_months(av):
    """Adds avail_<mon>_2026 / ls_<mon>_2026 for the months after the availability file (it ends in Oct-26), site by site from
    the Grid Excellence Tracker: the same join the RCTO dashboards use (dashboard.ingest.extend_availability)."""
    from grid_report.tracker import _sid, _tracker, site_values
    labels = _tracker()[2]
    for i in range(month_no()):
        mon, lab = MON[i].lower(), f"{MON[i]}-{YEAR % 100}"
        if lab not in labels:
            continue
        for prefix, kpi in (("avail", "avl"), ("ls", "ls")):
            col = f"{prefix}_{mon}_{YEAR}"
            if col not in av.columns:
                av[col] = av["site_id"].map(_sid).map(site_values(kpi, lab)).astype(float)
    return av
