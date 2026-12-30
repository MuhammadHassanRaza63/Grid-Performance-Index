"""Recognise, check and merge the Excel files a user shares for a new month (no Django needed)."""
import datetime as dt
import re
import shutil
from pathlib import Path

import openpyxl

from .sources import DATA, FULL, MON, YEAR, path

RCTO_TABS = ["CPM - NOMC-E2E-REGIONS", "CRR - E2E & REGIONS", "CRR - NOMC", "CRS - E2E & REGIONS", "CRS - NOMC", "L-3 TAT"]
NAMES = {"complaints": "Customer complaints (Central-RCTO)", "ofc": "OFC breaks detail", "grid": "Grid Excellence KPI workbook",
         "ctr": "CTR Saving Activities", "alarms": "Huawei critical alarms (weekly)", "land": "Huawei transmission issues (weekly)"}
WEEKLY = ("alarms", "land")      # these keep their own file name: it carries the week
REQUIRED = ("complaints", "ofc", "grid")
OUT_NAME = {"complaints": "Central-RCTO {p}.xlsx", "ofc": "OFC_Breaks_Detail_2025_2026 {p}.xlsx",
            "grid": "Network KPIs Report - Grid Excellence {p}{ext}", "ctr": "CTR Saving Activities {p}.xlsx"}


OFC_COLS = ("OFC Sections", "Year", "Month", "Date", "Duration", "OFC / Non OFC", "Sub-Region", "OFC Vendor", "Network Type (LH/Metro/FTTS)",
            "CMPak Event# / S#")
FLAG = "OFC / Non OFC"


class BadFile(ValueError):
    """The shared file cannot be used; the text is shown to the user as it is."""


def _norm(s):
    return " ".join(str(s or "").split()).lower()


def sheets(p):
    if str(p).lower().endswith(".xlsb"):
        from pyxlsb import open_workbook
        with open_workbook(str(p)) as wb:
            return list(wb.sheets)
    wb = openpyxl.load_workbook(p, read_only=True)
    try:
        return list(wb.sheetnames)
    finally:
        wb.close()


def ofc_sheet(wb):
    """(sheet with the OFC register, its missing columns). The sheet name does not matter, only the columns: some files call it
    'Data', others 'Sheet1'. (None, []) when no sheet looks like it."""
    best = (None, [])
    for s in wb.sheetnames:
        ws = wb[s]
        if not hasattr(ws, "iter_rows"):         # a chart sheet
            continue
        head = {str(x).strip() for x in next(ws.iter_rows(values_only=True), ()) if x is not None}
        gone = [c for c in OFC_COLS if c not in head]
        if not gone:
            return s, []
        if len(gone) <= len(OFC_COLS) // 2 and (best[0] is None or len(gone) < len(best[1])):
            best = (s, gone)
    return best


def kind_of(p):
    """What the file is, from its sheets and columns (file and sheet names do not matter). None when it is not one of ours."""
    try:
        have = {_norm(s) for s in sheets(p)}
    except Exception as e:
        raise BadFile(f"{Path(p).name}: cannot be opened ({e}). Close it in Excel and save it again as .xlsx / .xlsb.") from e
    if _norm("Tracker") in have and any(h.startswith("grid performance") for h in have):
        return "grid"
    if "ctr master" in have:
        return "ctr"
    if {"pl", "tnl"} <= have:
        return "land"
    if have & {_norm(t) for t in RCTO_TABS}:
        gone = [t for t in RCTO_TABS if _norm(t) not in have]
        if gone:
            raise BadFile(f"{Path(p).name}: complaints file without the tab(s) {', '.join(gone)}.")
        return "complaints"
    if str(p).lower().endswith(".xlsb"):
        return None
    wb = openpyxl.load_workbook(p, read_only=True, data_only=True)
    try:
        for ws in wb.worksheets:
            if {"Alarm ID", "Category", "New/Repeat"} <= {str(x).strip() for x in next(ws.iter_rows(max_row=1, values_only=True), ()) if x is not None}:
                return "alarms"
        s, gone = ofc_sheet(wb)
    finally:
        wb.close()
    if gone:
        raise BadFile(f"{Path(p).name}: sheet '{s}' looks like the OFC breaks file, but these columns are missing in its first row: {', '.join(gone)}.")
    return "ofc" if s else None


def unknown(p):
    """Why a file was not recognised, for the user."""
    return (f"{Path(p).name}: not one of the expected files. Its sheets are: {', '.join(sheets(p)[:8])}. Expected: "
            f"complaints (tabs {RCTO_TABS[0]}, {RCTO_TABS[2]}, ...), OFC breaks (a sheet with the columns {', '.join(OFC_COLS[:5])}, ...) "
            "the Grid Excellence workbook (sheets Tracker and Grid Performance), the weekly Huawei alarms (a sheet with the columns Alarm ID, Category, "
            "New/Repeat) or the weekly Huawei transmission issues (sheets PL and TNL).")


def _when(v):
    """(year, month) of an ACCEPTTIME / Date cell, else None."""
    if isinstance(v, (dt.datetime, dt.date)):
        return v.year, v.month
    m = re.match(r"\s*(\d{4})[-/](\d{1,2})[-/]\d{1,2}", str(v or ""))
    return (int(m.group(1)), int(m.group(2))) if m else None


def _table(ws):
    """(header, rows) of a sheet; the RCTO tabs carry very long runs of empty rows at the end."""
    it = ws.iter_rows(values_only=True)
    head = [str(x).strip() if x is not None else "" for x in next(it, ())]
    rows, blank = [], 0
    for r in it:
        if all(v is None or v == "" for v in r):
            blank += 1
            if blank > 2000:
                break
            continue
        blank = 0
        rows.append(r)
    return head, rows


def _key(kind, head):
    """Function row -> (year, month) of the month the row is reported in."""
    if kind == "ofc":
        yi, mi = head.index("Year"), head.index("Month")

        def key(r):
            m = str(r[mi] or "").strip().capitalize()
            return (int(r[yi]), FULL.index(m) + 1) if m in FULL and r[yi] not in (None, "") else None
        return key
    i = head.index("ACCEPTTIME")
    return lambda r: _when(r[i]) if i < len(r) else None


def read(kind, p):
    """{tab: (header, rows, key)} of a complaints / OFC workbook."""
    wb = openpyxl.load_workbook(p, read_only=True, data_only=True)
    try:
        by = {_norm(s): s for s in wb.sheetnames}
        if kind == "ofc":
            by["data"] = ofc_sheet(wb)[0]
        out = {}
        for t in (RCTO_TABS if kind == "complaints" else ["Data"]):
            head, rows = _table(wb[by[_norm(t)]])
            need = "ACCEPTTIME" if kind == "complaints" else "Month"
            if need not in head:
                raise BadFile(f"{Path(p).name}: tab '{t}' has no '{need}' column in its first row.")
            out[t] = (head, rows, _key(kind, head))
        return out
    finally:
        wb.close()


_current = {}


def read_current(kind):
    """read() of the newest file the site has had, kept in memory (it is needed for the checks and for the merge)."""
    p = path(kind, newest=True)
    if _current.get(kind, (None,))[0] != p:
        _current[kind] = (p, read(kind, p))
    return _current[kind][1]


def months(tab):
    head, rows, key = tab
    out = {}
    for r in rows:
        k = key(r)
        out[k] = out.get(k, 0) + 1
    return out


def grid_period(p):
    """Report month of the Grid workbook, from the last availability month of the Tracker header."""
    from grid_report.tracker import _load_tracker_only
    from grid_report.tools.build_multiyear_data import _first_month, month_blocks, windows
    try:
        cols, _, _ = _load_tracker_only(str(p))
        return windows(*_first_month(cols[month_blocks(cols)["avl"][0]]))[0][-1]
    except (Exception, SystemExit) as e:
        raise BadFile(f"{Path(p).name}: the Tracker sheet cannot be read ({e}).") from e


def main_period(kind, tabs):
    """Latest month of the file (complaints: the CPM tab)."""
    have = [k for k in months(tabs[RCTO_TABS[0] if kind == "complaints" else "Data"]) if k]
    if not have:
        raise BadFile(f"{NAMES[kind]}: no row has a month.")
    return max(have)


def ofc_only(tab):
    """True when the OFC file holds only fiber cuts: the 'Non OFC' faults of the register were filtered out before it was shared."""
    head, rows, _ = tab
    i = head.index(FLAG)
    return all(_norm(r[i] if i < len(r) else "") == "ofc" for r in rows)


def merge(kind, new, old, last=None):
    """New file over the current one: every month in the new file replaces that month, months it does not have are kept.
    Works the same for a file with only the new month and for one with the whole year.
    last = (year, month): rows of that year after this month are left out (a test on an older month).
    A file with fiber cuts only replaces the fiber cuts; the other faults of those months stay as they were.
    Returns ({tab: (header, rows)}, notes)."""
    out, notes = {}, []
    late = lambda k: bool(last and k and k[0] == last[0] and k[1] > last[1])  # noqa: E731
    for t, (h_new, r_new, k_new) in new.items():
        h_old, r_old, k_old = old[t]
        lost = [c for c in h_old if c and c not in h_new]
        have = {k for k in map(k_new, r_new) if k}
        r_new = [r for r in r_new if not late(k_new(r))]
        fi = h_old.index(FLAG) if kind == "ofc" and r_new and ofc_only((h_new, r_new, k_new)) else None
        other = lambda r: fi is not None and _norm(r[fi] if fi < len(r) else "") != "ofc"  # noqa: E731
        keep = [r for r in r_old if not late(k_old(r)) and (k_old(r) not in have or other(r))]
        if fi is not None and any(k_old(r) in have for r in keep):
            notes.append("OFC: the shared file has fiber cuts only; the Non OFC faults of its months are kept from the file before")
        if keep and lost:
            raise BadFile(f"{NAMES[kind]}, tab '{t}': the new file has no column {', '.join(lost)}, which the months before have.")
        if not keep:
            out[t] = (h_new, r_new)
            continue
        # kept rows first, columns placed by name (headers can repeat: match the n-th with the n-th)
        def named(head):
            seen, res = {}, {}
            for i, c in enumerate(head):
                if c:
                    seen[c] = seen.get(c, 0) + 1
                    res[(c, seen[c])] = i
            return res
        a, b = named(h_old), named(h_new)
        order = [a.get(k) for k in b]
        pick_new = list(b.values())
        cell = lambda r, i: r[i] if i is not None and i < len(r) else None  # noqa: E731
        rows = [[cell(r, i) for i in order] for r in keep] + [[cell(r, i) for i in pick_new] for r in r_new]
        out[t] = ([k[0] for k in b], rows)
        kept = sorted({k for k in map(k_old, keep) if k})
        notes.append(f"{t}: {', '.join(f'{MON[m - 1]}-{y % 100}' for y, m in kept if y == YEAR) or 'earlier years'} kept from the file before")
    return out, notes


def write(tables, dst):
    wb = openpyxl.Workbook(write_only=True)
    for t, (head, rows) in tables.items():
        ws = wb.create_sheet(t)
        ws.append(head)
        for r in rows:
            ws.append(list(r))
    wb.save(dst)


def install(kind, src, period, test=False):
    """Put a shared file into chat_agent/data/ under its monthly name (complaints and OFC merged with the newest file).
    test: an older month on purpose, the copy gets the word 'test' in its name and is cut at the period.
    Returns (new file name, notes). The current file is left as it is."""
    src = Path(src)
    dst = DATA / (src.name if kind in WEEKLY else OUT_NAME[kind].format(p=period + (" test" if test else ""), ext=src.suffix.lower()))
    if dst.exists():      # a second update of the same month: never write over a file that may be in use
        dst = dst.with_name(f"{dst.stem} {dt.datetime.now():%Y%m%d-%H%M%S}{dst.suffix}")
    if kind in ("grid", "ctr", *WEEKLY):
        shutil.copyfile(src, dst)
        return dst.name, []
    old = read_current(kind)
    tables, notes = merge(kind, read(kind, src), old, (YEAR, MON.index(period[:3]) + 1) if test else None)
    if notes or test or (kind == "ofc" and "data" not in map(_norm, sheets(src))):
        write(tables, dst)
    else:
        shutil.copyfile(src, dst)
    return dst.name, notes
