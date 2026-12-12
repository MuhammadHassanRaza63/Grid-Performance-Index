"""Workbook readers + value converters (.xlsb via pyxlsb, .xlsx/.xlsm via openpyxl)."""
import re
from datetime import date, datetime, timedelta
from pathlib import Path

EXCEL_EPOCH = date(1899, 12, 30)
MONTHS = {m: i for i, m in enumerate(["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], 1)}


class WorkbookError(Exception):
    pass


def read_workbook(path, sheets=None):
    """Return {sheet_name: [row values...]} for the requested sheets (all if None)."""
    path = Path(path)
    ext = path.suffix.lower()
    out = {}
    if ext == ".xlsb":
        from pyxlsb import open_workbook

        with open_workbook(str(path)) as wb:
            for name in wb.sheets:
                if sheets is not None and name not in sheets:
                    continue
                rows = []
                with wb.get_sheet(name) as sh:
                    for r in sh.rows(sparse=True):
                        rows.append([c.v for c in r])
                out[name] = rows
    elif ext in {".xlsx", ".xlsm"}:
        from openpyxl import load_workbook

        wb = load_workbook(str(path), read_only=True, data_only=True)
        try:
            for ws in wb.worksheets:
                if sheets is not None and ws.title not in sheets:
                    continue
                out[ws.title] = [list(r) for r in ws.iter_rows(values_only=True)]
        finally:
            wb.close()
    else:
        raise WorkbookError(f"Unsupported file type '{ext}'. Use .xlsb, .xlsx or .xlsm")
    return out


def sheet_names(path):
    path = Path(path)
    if path.suffix.lower() == ".xlsb":
        from pyxlsb import open_workbook

        with open_workbook(str(path)) as wb:
            return list(wb.sheets)
    from openpyxl import load_workbook

    wb = load_workbook(str(path), read_only=True)
    try:
        return wb.sheetnames
    finally:
        wb.close()


# ---------------------------------------------------------------- converters
def norm(v):
    """Normalised header text: lower case, single spaces."""
    if v is None:
        return ""
    return re.sub(r"\s+", " ", str(v)).strip().lower()


def is_error(v):
    return isinstance(v, str) and (v.startswith("#") or re.fullmatch(r"0x[0-9a-f]{1,2}", v) is not None)


def to_text(v, max_len=None):
    if v is None or is_error(v):
        return ""
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    s = str(v).strip()
    return s[:max_len] if max_len else s


def to_float(v):
    if v is None or isinstance(v, bool):
        return None
    if isinstance(v, (int, float)):
        return float(v)
    if isinstance(v, str):
        s = v.strip().replace(",", "")
        if not s or is_error(s):
            return None
        try:
            return float(s)
        except ValueError:
            return None
    return None


def to_int(v):
    f = to_float(v)
    return int(f) if f is not None else None


def to_date(v):
    if v is None or is_error(v):
        return None
    if isinstance(v, datetime):
        return v.date()
    if isinstance(v, date):
        return v
    if isinstance(v, (int, float)):
        if 20000 <= v <= 80000:  # Excel serial date (1954 - 2119)
            return EXCEL_EPOCH + timedelta(days=int(v))
        if 1990 <= v <= 2100:  # just a year
            return date(int(v), 1, 1)
        return None
    if isinstance(v, str):
        s = v.strip()
        for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y", "%m/%d/%Y", "%d-%b-%Y", "%d-%b-%y", "%b-%y"):
            try:
                return datetime.strptime(s, fmt).date()
            except ValueError:
                pass
    return None


def to_datetime(v):
    if v is None or is_error(v):
        return None
    if isinstance(v, datetime):
        return v
    if isinstance(v, (int, float)) and 20000 <= v <= 80000:
        return datetime(1899, 12, 30) + timedelta(days=float(v))
    if isinstance(v, str):
        s = v.strip()
        for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%d %H:%M", "%Y-%m-%d", "%d/%m/%Y %H:%M", "%d-%m-%Y %H:%M:%S"):
            try:
                return datetime.strptime(s, fmt)
            except ValueError:
                pass
    d = to_date(v)
    return datetime(d.year, d.month, d.day) if d else None


MONTH_TAG_RE = re.compile(r"^([a-z]{3,9})['\-\s]?(\d{2,4})\b\s*(.*)$", re.I)


def month_from_header(v):
    """Header -> (first-of-month date, trailing tag). Accepts serials, dates and 'Nov-26 LS'."""
    if isinstance(v, (int, float)) and 30000 <= v <= 80000:
        d = to_date(v)
        return date(d.year, d.month, 1), ""
    if isinstance(v, (datetime, date)):
        return date(v.year, v.month, 1), ""
    if isinstance(v, str):
        m = MONTH_TAG_RE.match(v.strip())
        if m:
            mon = MONTHS.get(m.group(1)[:3].lower())
            if mon:
                yr = int(m.group(2))
                yr = yr + 2000 if yr < 100 else yr
                return date(yr, mon, 1), m.group(3).strip()
    return None, ""
