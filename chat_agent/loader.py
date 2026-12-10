"""Loads the chatbot's data sources into plain SQL tables (the tables the Text-to-SQL engine queries).

Pure pandas, no Django imports, so it works from the management command and from a bare script.
`target` is either a sqlite3 connection or a SQLAlchemy engine (anything pandas.DataFrame.to_sql accepts).
Replaces old Grid Excellence (.xlsb/.xlsx) file loading with the new `grid chatbot data` CSV bundle.
"""
import re
import zipfile
from pathlib import Path
import numpy as np
import pandas as pd

OFC_FILE = "OFC_Breaks_Detail_2025_2026_Merged_Updated_Nov2026.xlsx"
AVAIL_FILE = "Network_Availability_with_LS_Jan25_-_Oct26_LABELED.xlsx"
RCTO_FILE = "Central-RCTO (1) NOV-26.xlsx"
RCTO_SHEET = "CPM - NOMC-E2E-REGIONS"   # chat_agent_rctocomplaint keeps the sheet's own column names
GRID_CSV_DIRNAME = "grid chatbot data"

# Normalized CSV stem -> SQL table name (preserves existing chatbot table names cleanly)
GRID_CSV_TABLES = {
    "down_cell": "grid_down_cells",
    "eband_availibilty": "grid_eband_availability",
    "fuel_trend": "grid_fuel_summary",
    "grid_scoring_pre_vs_post": "grid_scoring_pre_vs_post",
    "high_templaram": "grid_high_temp_alm",
    "network_kpi_reports": "grid_network_kpi_reports",
    "not_operational_dg": "grid_not_operational_dgs",
    "revenue_category": "grid_revenue_category",
    "rsl_deviation_liink": "grid_rsl_deviation_link",
    "t_prim": "grid_t_prime",
    "tracker": "grid_tracker",
    "two_phase_missing": "grid_two_phase_missing",
    "txn_critical_alaram": "grid_txn_critical_alarms",
    "vswr": "grid_vswr",
    "zero_traffic": "grid_zero_traffic",
}


def _clean_col_name(c: object) -> str:
    s = "" if c is None or pd.isna(c) else str(c).strip().lower()
    s = re.sub(r"[^a-z0-9]+", "_", s)
    s = re.sub(r"_+", "_", s).strip("_")
    if not s:
        s = "col_unnamed"
    if s[0].isdigit():
        s = f"m_{s}"
    return s


def _clean_columns(df: pd.DataFrame) -> pd.DataFrame:
    seen = {}
    new_cols = []
    for c in df.columns:
        base = _clean_col_name(c)
        if base in seen:
            seen[base] += 1
            new_cols.append(f"{base}_{seen[base]}")
        else:
            seen[base] = 1
            new_cols.append(base)
    df = df.copy()
    df.columns = new_cols
    return df


def _to_plain_str_series(series: pd.Series) -> pd.Series:
    vals = [
        "" if (v is None or (isinstance(v, float) and np.isnan(v)) or pd.isna(v)) else str(v).strip()
        for v in series.tolist()
    ]
    return pd.Series(vals, index=series.index, dtype="object")


def _coerce_chatbot_safe_df(df: pd.DataFrame) -> pd.DataFrame:
    df = _clean_columns(df.dropna(how="all").dropna(axis=1, how="all"))
    if df.empty:
        return df

    cols_out = {}
    for col in df.columns:
        s_str = _to_plain_str_series(df[col])
        cleaned = s_str.replace(
            {"": np.nan, "nan": np.nan, "NaN": np.nan, "None": np.nan, "NULL": np.nan}
        )
        num_str = (
            _to_plain_str_series(cleaned)
            .str.replace(",", "", regex=False)
            .str.rstrip("%")
            .replace("", np.nan)
        )
        num_cand = pd.to_numeric(num_str, errors="coerce")

        n_orig = int(cleaned.notna().sum())
        n_num = int(num_cand.notna().sum())

        if n_orig > 0 and (n_num / n_orig) >= 0.80:
            is_id = re.search(
                r"(?:^|_)(?:id|code|site|cell|msisdn|phone|ticket|grid|sid)(?:_|$)", col
            ) and not re.search(
                r"(?:count|total|rate|pct|score|avail|ls|rev|voice|data|hr|hour|min|duration|aging)",
                col,
            )
            if is_id:
                cols_out[col] = _to_plain_str_series(cleaned)
            else:
                non_null = num_cand.dropna()
                if len(non_null) > 0 and np.all(
                    np.mod(non_null.to_numpy(dtype=float), 1.0) == 0.0
                ):
                    cols_out[col] = [
                        int(x) if not pd.isna(x) else None for x in num_cand.tolist()
                    ]
                else:
                    cols_out[col] = [
                        float(x) if not pd.isna(x) else None for x in num_cand.tolist()
                    ]
        else:
            if re.search(r"(?:date|occur|time|month|on_air|created|updated)", col):
                dt_cand = pd.to_datetime(cleaned, errors="coerce")
                if n_orig > 0 and (int(dt_cand.notna().sum()) / n_orig) >= 0.70:
                    cols_out[col] = [
                        d.strftime("%Y-%m-%d") if not pd.isna(d) else None
                        for d in dt_cand.tolist()
                    ]
                    continue
            cols_out[col] = _to_plain_str_series(cleaned)

    return pd.DataFrame(cols_out, index=df.index)


def _read_csv_file(csv_path: Path) -> pd.DataFrame:
    for enc in ("utf-8-sig", "cp1252", "latin1"):
        try:
            df = pd.read_csv(csv_path, encoding=enc, low_memory=False)
            if not df.empty:
                return df
        except Exception:
            continue
    return pd.DataFrame()


def load_all(target, data_dir, log=print):
    """Replace chatbot tables from data sources using the new `grid chatbot data` CSV folder."""
    counts = {}
    base_dir = Path(data_dir)

    def put(df, table):
        if df.empty:
            return
        df.to_sql(table, target, if_exists="replace", index=False, chunksize=500)
        counts[table] = len(df)
        log(f"  {table}: {len(df):,} rows")

    ofc_path = base_dir / OFC_FILE
    if ofc_path.exists():
        log("OFC breaks")
        d = _clean_columns(pd.read_excel(ofc_path, sheet_name="Data"))
        d.rename(
            columns={
                "cmpak_event_s": "cmpak_event_id",
                "single_dual_power_detail_2026_only": "single_dual_power_detail",
            },
            inplace=True,
        )
        put(d, "chat_agent_ofcbreak")

    avail_path = base_dir / AVAIL_FILE
    if avail_path.exists():
        log("Network availability")
        d = pd.read_excel(avail_path, sheet_name="data")
        from grid_report.tracker import apply_grid_ls   # Aug-26 load shedding from the Grid Tracker, as on the Grid dashboard
        apply_grid_ls(d)
        d = _clean_columns(d)
        put(d, "chat_agent_networkavailability")

    rcto_path = base_dir / RCTO_FILE
    if rcto_path.exists():
        log("RCTO complaints")
        d = pd.read_excel(rcto_path, sheet_name=RCTO_SHEET, dtype={"SN": str, "MSISDN": str})
        put(d, "chat_agent_rctocomplaint")

    grid_csv_dir = base_dir / GRID_CSV_DIRNAME
    if not grid_csv_dir.exists() and (base_dir / "grid chatbot data.zip").exists():
        with zipfile.ZipFile(base_dir / "grid chatbot data.zip", "r") as zf:
            zf.extractall(base_dir)

    if grid_csv_dir.exists():
        log(f"Grid Chatbot CSVs ({grid_csv_dir.name})")
        for csv_file in sorted(grid_csv_dir.glob("*.csv")):
            raw_df = _read_csv_file(csv_file)
            if raw_df.empty:
                continue
            clean_df = _coerce_chatbot_safe_df(raw_df)
            clean_df["source_file"] = csv_file.name
            stem_key = _clean_col_name(csv_file.stem)
            table_name = GRID_CSV_TABLES.get(stem_key, f"grid_{stem_key}")
            put(clean_df, table_name)
    else:
        log(f"  [WARN] `{GRID_CSV_DIRNAME}` folder not found in {base_dir}")

    return counts