import csv
import os
import re
import psycopg2
from psycopg2.extras import execute_values

T_PRIM_CSV_PATH = os.environ.get(
    "T_PRIM_CSV_PATH",
    r"C:\Users\DELL\Documents\Company Data\grid chatbot data\t prim.csv",
)

DB_CONFIG = {
    "dbname": os.environ.get("POSTGRES_DB", "ZeeDashboard"),
    "user": os.environ.get("POSTGRES_USER", "postgres"),
    "password": os.environ.get("POSTGRES_PASSWORD", "Admin@321"),
    "host": os.environ.get("POSTGRES_HOST", "localhost"),
    "port": int(os.environ.get("POSTGRES_PORT", "5432")),
}


def sanitize_ident(name: str) -> str:
    s = name.strip().lower()
    s = re.sub(r"[^a-z0-9]+", "_", s).strip("_")
    if not s or s[0].isdigit():
        s = "col_" + s
    return s


def main():
    if not os.path.isfile(T_PRIM_CSV_PATH):
        raise FileNotFoundError(f"CSV file not found at: {T_PRIM_CSV_PATH}")

    with open(T_PRIM_CSV_PATH, "r", encoding="utf-8-sig", errors="replace") as f:
        reader = csv.reader(f)
        raw_cols = next(reader)
        data_rows = list(reader)

    seen = {}
    clean_cols = []
    for c in raw_cols:
        b = sanitize_ident(c)
        if b in seen:
            seen[b] += 1
            clean_cols.append(f"{b}_{seen[b]}")
        else:
            seen[b] = 1
            clean_cols.append(b)

    col_defs = ",\n".join(f'    "{c}" TEXT' for c in clean_cols)
    quoted_cols = ", ".join(f'"{c}"' for c in clean_cols)

    create_sql = f"""
    DROP TABLE IF EXISTS public.t_prim CASCADE;
    CREATE TABLE public.t_prim (
{col_defs}
    );
    """

    insert_sql = f"INSERT INTO public.t_prim ({quoted_cols}) VALUES %s"

    prepared_rows = []
    n_cols = len(clean_cols)
    for r in data_rows:
        if all(cell.strip() == "" for cell in r):
            continue
        if len(r) < n_cols:
            r = r + [""] * (n_cols - len(r))
        elif len(r) > n_cols:
            r = r[:n_cols]
        prepared_rows.append(
            tuple(
                None if (v.strip() == "" or v.strip().upper() in ("NULL", "N/A", "#N/A")) else v.strip()
                for v in r
            )
        )

    conn = psycopg2.connect(**DB_CONFIG)
    try:
        with conn:
            with conn.cursor() as cur:
                cur.execute(create_sql)
                execute_values(cur, insert_sql, prepared_rows, page_size=500)
                cur.execute("SELECT COUNT(*) FROM public.t_prim;")
                total = cur.fetchone()[0]
        print(
            f"DONE: Fetched from '{T_PRIM_CSV_PATH}' and uploaded {total} rows "
            f"({n_cols} cols) into public.t_prim."
        )
    finally:
        conn.close()


if __name__ == "__main__":
    main()