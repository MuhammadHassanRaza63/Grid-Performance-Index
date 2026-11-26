import shutil
import sqlite3
from pathlib import Path
import pandas as pd

FILE_PATH = Path(
    r"C:\Users\DELL\Documents\files (1)\ZeeDashboard_voice\ZeeDashboard\chat_agent\data\Network KPI Reports - Grid Excellence v1.1 (1).xlsb"
)
DB_PATH = Path(
    r"C:\Users\DELL\Documents\files (1)\ZeeDashboard_voice\ZeeDashboard\db.sqlite3"
)

GRID_TABLES = [
    "grid_tracker",
    "grid_not_operational_dgs",
    "grid_two_phase_missing",
    "grid_fluctuated_sites",
    "grid_down_cells",
    "grid_zero_traffic",
    "grid_vswr",
    "grid_high_temp_alm",
    "grid_t_prime",
    "grid_eband_availability",
    "grid_rsl_deviation_link",
    "grid_txn_critical_alarms",
]


def excel_serial_to_ts(series: pd.Series) -> pd.Series:
    """Convert Excel serial float/int dates or date strings to ISO timestamps."""
    num = pd.to_numeric(series, errors="coerce")
    dt_num = pd.to_datetime(num, unit="D", origin="1899-12-30", errors="coerce")
    dt_str = pd.to_datetime(series.where(num.isna()), errors="coerce")
    combined = dt_num.fillna(dt_str)
    return combined.dt.strftime("%Y-%m-%d %H:%M:%S")


def to_float(series: pd.Series) -> pd.Series:
    return pd.to_numeric(series, errors="coerce").astype("float64")


def to_int(series: pd.Series) -> pd.Series:
    return pd.to_numeric(series, errors="coerce").astype("Int64")


def to_text(series: pd.Series) -> pd.Series:
    return series.where(series.notna(), None).apply(
        lambda v: None if v is None else str(v).strip()
    )


def align_to_existing_schema(conn: sqlite3.Connection, table: str, df: pd.DataFrame) -> pd.DataFrame:
    """Keep only columns present in the target SQLite table and coerce types cleanly."""
    info = conn.execute(f"PRAGMA table_info('{table}')").fetchall()
    if not info:
        return df

    target_cols = [(row[1], (row[2] or "").upper()) for row in info]
    out = pd.DataFrame(index=df.index)

    for col_name, col_type in target_cols:
        if col_name in df.columns:
            s = df[col_name]
        else:
            s = pd.Series([None] * len(df), index=df.index)

        if "INT" in col_type:
            out[col_name] = to_int(s)
        elif any(k in col_type for k in ("REAL", "FLOAT", "DOUBLE")):
            out[col_name] = to_float(s)
        elif "TIME" in col_type or "DATE" in col_type:
            out[col_name] = excel_serial_to_ts(s)
        else:
            out[col_name] = to_text(s)

    return out


def parse_tracker(xl: pd.ExcelFile) -> pd.DataFrame:
    # Header row is index 3 in 'Tracker'
    raw = pd.read_excel(xl, sheet_name="Tracker", header=3)
    raw = raw[pd.to_numeric(raw.iloc[:, 0], errors="coerce").notna()].copy()

    def pick(*candidates):
        for c in candidates:
            if c in raw.columns:
                return raw[c]
        return pd.Series([None] * len(raw), index=raw.index)

    cols = list(raw.columns)

    def find_after(keyword: str, month_tag: str):
        for i, c in enumerate(cols):
            if keyword.lower() in str(c).lower():
                window = cols[max(0, i - 4) : min(len(cols), i + 12)]
                for w in window:
                    if month_tag.lower() in str(w).lower():
                        return raw[w]
        return pd.Series([None] * len(raw), index=raw.index)

    return pd.DataFrame(
        {
            "site_id": pick("Site", "Site ID"),
            "site_classification": pick("Classification"),
            "site_group": pick("Revenue Group Now", "Site Group"),
            "sub_region": pick("Sub-Region", "Sub Region"),
            "grid": pick("Grid"),
            "dg_status": pick("DG Status", "Operational Status"),
            "bb_type": pick("BB Type"),
            "li_capacity_ah": pick("Li Cap AH", "Li Capacity AH"),
            "bb_date_or_year": pick("BB Date/Yr", "BB Date"),
            "hub_single": pick("HUB/Single", "Single/Hub"),
            "dep": pick("Dep"),
            "coa_info": pick("COA Info"),
            "on_air_date": pick("On Air Date", "on Air"),
            "technology": pick("Technology"),
            "site_type": pick("Site Type"),
            "tower_type": pick("Tower Type"),
            "terrain": pick("Terrain"),
            "city": pick("City"),
            "district": pick("District"),
            "sharing_status": pick("Sharing Status"),
            "operator": pick("Operator", "OMO"),
            "single_city": pick("Single City"),
            "deployment_milestone": pick("Deployment Milestone"),
            "cell_avail_jul_2026": find_after("Cell Avail", "Jul"),
            "cell_avail_aug_2026": find_after("Cell Avail", "Aug"),
            "cell_avail_sep_2026": find_after("Cell Avail", "Sep"),
            "cell_avail_oct_2026": find_after("Cell Avail", "Oct"),
            "chronic_below_base": pick("Chronic Below Base", "Chronic"),
            "complaints_crr": pick("Complaints CRR", "Complaints"),
            "btsa_site_avail_oct_2026": find_after("BTSA", "Oct"),
            "load_shedding_jul_2026": find_after("Load Shedding", "Jul"),
            "load_shedding_aug_2026": find_after("Load Shedding", "Aug"),
            "load_shedding_sep_2026": find_after("Load Shedding", "Sep"),
            "load_shedding_oct_2026": find_after("Load Shedding", "Oct"),
            "avg_voice_erl_jul_2026": find_after("Voice", "Jul"),
            "avg_voice_erl_aug_2026": find_after("Voice", "Aug"),
            "avg_voice_erl_sep_2026": find_after("Voice", "Sep"),
            "avg_voice_erl_oct_2026": find_after("Voice", "Oct"),
            "ytd_voice_erl": pick("YTD Voice Erl", "YTD Voice"),
            "q1_voice_erl": pick("Q1 Voice Erl", "Q1 Voice"),
            "voice_growth_oct_vs_q1_erl": pick("Voice Growth"),
            "voice_loss_gt_100_erl": pick("Voice Loss >100", "Voice Loss"),
            "avg_data_gb_jul_2026": find_after("Data", "Jul"),
            "avg_data_gb_aug_2026": find_after("Data", "Aug"),
            "avg_data_gb_sep_2026": find_after("Data", "Sep"),
            "avg_data_gb_oct_2026": find_after("Data", "Oct"),
            "ytd_data_gb": pick("YTD Data GB", "YTD Data"),
            "q1_data_gb": pick("Q1 Data GB", "Q1 Data"),
            "data_growth_oct_vs_q1_gb": pick("Data Growth"),
            "data_loss_gt_100_gb": pick("Data Loss >100", "Data Loss"),
            "revenue_norm30_jul_2026": find_after("Revenue", "Jul"),
            "revenue_norm30_aug_2026": find_after("Revenue", "Aug"),
            "revenue_norm30_sep_2026": find_after("Revenue", "Sep"),
            "ytd_revenue_jan_sep_2026": pick("YTD Revenue"),
            "q1_revenue_2026": pick("Q1 Revenue"),
            "q3_revenue_2026": pick("Q3 Revenue"),
            "revenue_growth_sep_vs_q1": pick("Revenue Growth"),
            "revenue_loss_gt_100k": pick("Revenue Loss >100K", "Revenue Loss"),
            "fuel_jul_2026": find_after("Fuel", "Jul"),
            "fuel_aug_2026": find_after("Fuel", "Aug"),
            "fuel_sep_2026": find_after("Fuel", "Sep"),
            "fuel_oct_2026": find_after("Fuel", "Oct"),
            "ytd_fuel": pick("YTD Fuel"),
            "underutilized_dg": pick("Underutilized DG"),
            "high_fuel_pouring_vs_alarm_bm": pick("High Fuel Pouring"),
            "units_kwh_jul_2026": find_after("Units", "Jul"),
            "units_kwh_aug_2026": find_after("Units", "Aug"),
            "ytd_units_kwh": pick("YTD Units"),
            "excessive_billing": pick("Excessive Billing"),
            "excessive_billing_pct": pick("Excessive Billing %"),
            "billing_remarks": pick("Billing Remarks"),
            "ref_criteria": pick("Ref Criteria"),
            "hb_count": pick("HB Count"),
            "address": pick("Address"),
            "cmpak_gtl": pick("CMPak GTL"),
        }
    )


def main():
    if not FILE_PATH.exists():
        raise FileNotFoundError(f"Excel file not found: {FILE_PATH}")
    if not DB_PATH.exists():
        raise FileNotFoundError(f"Database not found: {DB_PATH}")

    bak_path = DB_PATH.with_suffix(".sqlite3.bak")
    shutil.copy2(DB_PATH, bak_path)
    print(f"[OK] Backup created -> {bak_path}")

    xl = pd.ExcelFile(FILE_PATH, engine="calamine")

    sheets_map = {
        "grid_tracker": parse_tracker(xl),
        "grid_not_operational_dgs": pd.read_excel(xl, sheet_name="Not Operational DGs").dropna(subset=["NAME"]),
        "grid_two_phase_missing": pd.read_excel(xl, sheet_name="2 Phase Missing")
        .dropna(subset=["Site Name"])
        .rename(columns={"Repetitive Wk42": "Repetitive W41"}),
        "grid_fluctuated_sites": pd.read_excel(xl, sheet_name="Fluctuated Sites")
        .dropna(subset=["Site"])
        .rename(
            columns={
                "Wk44 Sum of Fluct (25x)": "Wk41 Sum of Fluct (25x)",
                "Wk43": "Wk42",
                ">10 Days": "Days",
            }
        ),
        "grid_down_cells": pd.read_excel(xl, sheet_name="Down Cells").dropna(subset=["Site ID"]),
        "grid_zero_traffic": pd.read_excel(xl, sheet_name="Zero Traffic")
        .dropna(subset=["Zero Traffic cell"])
        .rename(columns={"Repetitive W43": "Repetitive W41"}),
        "grid_vswr": pd.read_excel(xl, sheet_name="VSWR").dropna(subset=["Site"]),
        "grid_high_temp_alm": pd.read_excel(xl, sheet_name="High TempAlm").dropna(subset=["Site"]),
        "grid_t_prime": pd.read_excel(xl, sheet_name="T Prime").dropna(subset=["Site ID"]),
        "grid_eband_availability": pd.read_excel(xl, sheet_name="E-Band Availability").dropna(subset=["Link Name"]),
        "grid_rsl_deviation_link": pd.read_excel(xl, sheet_name="RSL Deviation Link")
        .dropna(subset=["Link Name"])
        .rename(columns={"Repetitive Pre Wk": "Repetitive Wk39"}),
        "grid_txn_critical_alarms": pd.read_excel(xl, sheet_name="TXN Critical Alarms").dropna(subset=["Name"]),
    }

    conn = sqlite3.connect(DB_PATH)
    try:
        with conn:
            for tbl in GRID_TABLES:
                df = sheets_map[tbl]
                aligned = align_to_existing_schema(conn, tbl, df)
                conn.execute(f'DELETE FROM "{tbl}"')
                aligned.to_sql(tbl, conn, if_exists="append", index=False, chunksize=500)
                print(f"[UPDATED] {tbl}: {len(aligned)} rows inserted (old rows cleared)")
        conn.execute("VACUUM")
        print("\n[DONE] All grid tables refreshed for ZeeDashboard Chatbot.")
    finally:
        conn.close()


if __name__ == "__main__":
    main()