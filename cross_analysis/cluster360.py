"""360-Degree Peer & Cluster Traffic Impact Analysis (pure pandas/numpy, no Django imports)."""
from __future__ import annotations

import re
from pathlib import Path
import numpy as np
import pandas as pd

ENV_RADII_KM = {
    "dense urban": (0.5, 1.0),
    "urban": (1.0, 2.0),
    "suburban": (2.0, 3.0),
    "rural": (3.0, 5.0),
    "sparse rural": (5.0, 8.0),
}

MONTH_ORDER = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]


def _norm_col(c: object) -> str:
    return re.sub(r"[^a-z0-9]+", "_", str(c).strip().lower()).strip("_")


def _sid(v: object) -> str:
    s = re.sub(r"\.0$", "", str(v).strip())
    return "" if s.lower() in ("", "nan", "none", "-", "0", "nat") else s


def _norm_env(v: object) -> str:
    s = re.sub(r"[^a-z]+", " ", str(v or "").strip().lower()).strip()
    if "dense" in s:
        return "Dense Urban"
    if "sub" in s:
        return "Suburban"
    if "urban" in s:
        return "Urban"
    if "sparse" in s:
        return "Sparse Rural"
    if "rural" in s:
        return "Rural"
    return "Suburban"


def _find_col(cols: list[str], patterns: list[str]) -> str | None:
    for pat in patterns:
        rx = re.compile(pat)
        for c in cols:
            if rx.search(c):
                return c
    return None


def _find_monthly_cols(cols: list[str], metric_patterns: list[str]) -> list[tuple[str, str]]:
    found = []
    for c in cols:
        if not any(re.search(p, c) for p in metric_patterns):
            continue
        for idx, m in enumerate(MONTH_ORDER):
            if re.search(rf"(?:^|_){m}(?:_|26|2026|$)", c):
                yr = 2026 if ("26" in c) else (2025 if "25" in c else 2026)
                found.append((yr, idx, m.capitalize(), c))
                break
    if not found:
        return []
    max_yr = max(x[0] for x in found)
    latest = [x for x in found if x[0] == max_yr]
    latest.sort(key=lambda x: x[1])
    seen = set()
    out = []
    for _, idx, m_lbl, col in latest:
        if idx not in seen:
            seen.add(idx)
            out.append((m_lbl, col))
    return out


def _extract_lat_lon(df: pd.DataFrame) -> tuple[pd.Series | None, pd.Series | None]:
    cols = list(df.columns)
    lat_c = _find_col(cols, [r"(?:^|_)lat(?:itude)?(?:_|$)", r"(?:^|_)y_?coord", r"^y$"])
    lon_c = _find_col(cols, [r"(?:^|_)lon(?:g|gitude)?(?:_|$)", r"(?:^|_)lng(?:_|$)", r"(?:^|_)x_?coord", r"^x$"])
    if lat_c and lon_c and lat_c != lon_c:
        lat = pd.to_numeric(df[lat_c], errors="coerce")
        lon = pd.to_numeric(df[lon_c], errors="coerce")
        if lat.dropna().median() > 50 and lon.dropna().median() < 45:
            lat, lon = lon, lat
        if lat.notna().sum() >= 3 and lon.notna().sum() >= 3:
            return lat, lon

    comb_c = _find_col(cols, [r"lat.*lon", r"coord", r"gps", r"location"])
    if comb_c:
        parts = df[comb_c].astype(str).str.extract(r"(-?\d+\.\d+)\s*[,;/\s]\s*(-?\d+\.\d+)")
        if parts.notna().all(axis=1).sum() >= 3:
            lat = pd.to_numeric(parts[0], errors="coerce")
            lon = pd.to_numeric(parts[1], errors="coerce")
            if lat.dropna().median() > 50 and lon.dropna().median() < 45:
                lat, lon = lon, lat
            return lat, lon
    return None, None


def _promote_header(df: pd.DataFrame) -> pd.DataFrame:
    df = df.dropna(how="all").dropna(axis=1, how="all").copy()
    if df.empty:
        return df
    for r in range(min(15, len(df))):
        row_vals = [_norm_col(v) for v in df.iloc[r].tolist()]
        has_sid = any(re.search(r"^(?:site_?id|target_?site|tracker_?site|site|site_code|cell_?id)$", v) for v in row_vals)
        has_geo = any(re.search(r"(?:lat|lon|lng|coord|distance|terrain)", v) for v in row_vals)
        if has_sid or has_geo:
            df.columns = df.iloc[r]
            return df.iloc[r + 1 :].reset_index(drop=True)
    return df


def _build_from_migration_workbook(mig_path: Path) -> dict | None:
    if not mig_path.exists() or mig_path.name.startswith("~$"):
        return None
    try:
        xls = pd.ExcelFile(mig_path, engine="openpyxl")
    except Exception:
        return None
    if "Summary" not in xls.sheet_names or "Neighbor_Detail" not in xls.sheet_names:
        return None

    sum_df = _promote_header(pd.read_excel(xls, sheet_name="Summary"))
    nbr_df = _promote_header(pd.read_excel(xls, sheet_name="Neighbor_Detail"))
    if sum_df.empty:
        return None

    sum_df.columns = [_norm_col(c) for c in sum_df.columns]
    nbr_df.columns = [_norm_col(c) for c in nbr_df.columns]
    scols = list(sum_df.columns)
    ncols = list(nbr_df.columns)

    t_site_c = _find_col(scols, [r"target_?site", r"tracker_?site", r"^site_?id$", r"^site$"])
    if not t_site_c:
        return None

    env_c = _find_col(scols, [r"terrain", r"env", r"clutter", r"classification"])
    grid_c = _find_col(scols, [r"grid"])
    sub_c = _find_col(scols, [r"sub_?region", r"region"])
    t_data_d_c = _find_col(scols, [r"target.*data.*delta|target.*data.*diff|target.*data.*chg|data_delta|data_diff"])
    t_voice_d_c = _find_col(scols, [r"target.*voice.*delta|target.*voice.*diff|target.*voice.*chg|voice_delta|voice_diff"])
    t_data_pct_c = _find_col(scols, [r"target.*data.*pct|data_pct|data_change_pct"])
    p_data_d_c = _find_col(scols, [r"peer.*data.*delta|neighbor.*data.*delta|nbr.*data.*delta|migrated.*data"])
    p_voice_d_c = _find_col(scols, [r"peer.*voice.*delta|neighbor.*voice.*delta|nbr.*voice.*delta"])
    t1_cnt_c = _find_col(scols, [r"t1.*count|tier_?1.*count|initial.*count|t1_peers"])
    t2_cnt_c = _find_col(scols, [r"t2.*count|tier_?2.*count|ext.*count|t2_peers"])
    rc_c = _find_col(scols, [r"root_?cause|driver|category|classification|status"])
    onair_c = _find_col(scols, [r"on_?air", r"new_?site", r"rollout"])
    mig_pct_c = _find_col(scols, [r"migrat.*pct|absorb.*pct|offload.*pct"])
    avail_c = _find_col(scols, [r"avail"])
    ls_c = _find_col(scols, [r"^ls", r"load_shed"])
    gross_rev_c = _find_col(scols, [r"gross.*rev|target.*rev.*delta|rev_delta"])
    net_rev_c = _find_col(scols, [r"net.*rev|cluster.*rev.*delta"])
    leak_c = _find_col(scols, [r"leakage|true_loss|unabsorbed_rev"])

    n_target_c = _find_col(ncols, [r"target_?site", r"tracker_?site", r"source_?site"])
    n_peer_c = _find_col(ncols, [r"neighbor_?site", r"peer_?site", r"nbr_?site", r"neighbor"])
    n_tier_c = _find_col(ncols, [r"tier", r"ring", r"zone"])
    n_dist_c = _find_col(ncols, [r"dist"])
    n_onair_c = _find_col(ncols, [r"on_?air", r"rfs"])
    n_data_d_c = _find_col(ncols, [r"data.*delta|data.*diff|data.*chg"])
    n_voice_d_c = _find_col(ncols, [r"voice.*delta|voice.*diff|voice.*chg"])

    PKR_PER_GB_DAY_TO_MONTH = 30.0 * 48.0
    PKR_PER_ERL_DAY_TO_MONTH = 30.0 * 22.0
    ref_date = pd.Timestamp("2026-10-31")
    rollout_cutoff = ref_date - pd.Timedelta(days=120)

    clusters = []
    for _, r in sum_df.iterrows():
        sid = _sid(r.get(t_site_c))
        if not sid:
            continue
        env = _norm_env(r.get(env_c)) if env_c else "Suburban"
        r1, r2 = ENV_RADII_KM.get(env.lower(), (2.0, 3.0))

        sub_nbrs = nbr_df[nbr_df[n_target_c].map(_sid) == sid] if (n_target_c and not nbr_df.empty) else pd.DataFrame()
        if t1_cnt_c and pd.notna(r.get(t1_cnt_c)):
            t1_cnt = int(float(r.get(t1_cnt_c)))
        elif not sub_nbrs.empty and n_tier_c:
            t1_cnt = int(sub_nbrs[n_tier_c].astype(str).str.contains("1|initial", case=False, na=False).sum())
        elif not sub_nbrs.empty and n_dist_c:
            t1_cnt = int((pd.to_numeric(sub_nbrs[n_dist_c], errors="coerce") <= r1).sum())
        else:
            t1_cnt = int(len(sub_nbrs))

        if t2_cnt_c and pd.notna(r.get(t2_cnt_c)):
            t2_cnt = int(float(r.get(t2_cnt_c)))
        elif not sub_nbrs.empty and n_tier_c:
            t2_cnt = int(sub_nbrs[n_tier_c].astype(str).str.contains("2|ext", case=False, na=False).sum())
        elif not sub_nbrs.empty and n_dist_c:
            d_s = pd.to_numeric(sub_nbrs[n_dist_c], errors="coerce")
            t2_cnt = int(((d_s > r1) & (d_s <= r2)).sum())
        else:
            t2_cnt = 0

        t_data_d = float(pd.to_numeric(r.get(t_data_d_c), errors="coerce") or 0.0) if t_data_d_c else 0.0
        t_voice_d = float(pd.to_numeric(r.get(t_voice_d_c), errors="coerce") or 0.0) if t_voice_d_c else 0.0
        t_data_pct = float(pd.to_numeric(r.get(t_data_pct_c), errors="coerce") or 0.0) if t_data_pct_c else 0.0

        if p_data_d_c and pd.notna(r.get(p_data_d_c)):
            p_data_d = float(pd.to_numeric(r.get(p_data_d_c), errors="coerce") or 0.0)
        elif not sub_nbrs.empty and n_data_d_c:
            p_data_d = float(pd.to_numeric(sub_nbrs[n_data_d_c], errors="coerce").fillna(0).sum())
        else:
            p_data_d = 0.0

        if p_voice_d_c and pd.notna(r.get(p_voice_d_c)):
            p_voice_d = float(pd.to_numeric(r.get(p_voice_d_c), errors="coerce") or 0.0)
        elif not sub_nbrs.empty and n_voice_d_c:
            p_voice_d = float(pd.to_numeric(sub_nbrs[n_voice_d_c], errors="coerce").fillna(0).sum())
        else:
            p_voice_d = 0.0

        net_data = t_data_d + p_data_d
        balance_state = "Flat (Offloaded)" if abs(net_data) <= 15 else ("Cluster Grew" if net_data > 15 else "Cluster Contracted")

        new_site_ids = ""
        if not sub_nbrs.empty and n_onair_c and n_peer_c:
            oa_dt = pd.to_datetime(sub_nbrs[n_onair_c], errors="coerce")
            new_p = sub_nbrs[oa_dt.notna() & (oa_dt >= rollout_cutoff)]
            if not new_p.empty:
                new_site_ids = ", ".join(new_p[n_peer_c].map(_sid).unique()[:3])
        on_air_flag = bool(new_site_ids) or (bool(re.search(r"yes|true|1|new|rollout", str(r.get(onair_c) or ""), re.I)) if onair_c else False)

        if mig_pct_c and pd.notna(r.get(mig_pct_c)):
            mig_pct = float(pd.to_numeric(r.get(mig_pct_c), errors="coerce") or 0.0)
        elif t_data_d < 0 and p_data_d > 0:
            mig_pct = min(100.0, round(p_data_d / abs(t_data_d) * 100.0, 1))
        else:
            mig_pct = 0.0

        avail_curr = float(pd.to_numeric(r.get(avail_c), errors="coerce") or 99.1) if avail_c else 99.1
        ls_d = float(pd.to_numeric(r.get(ls_c), errors="coerce") or 0.0) if ls_c else 0.0

        if rc_c and pd.notna(r.get(rc_c)) and str(r.get(rc_c)).strip():
            root_cause = str(r.get(rc_c)).strip()
        elif on_air_flag and t_data_d < 0 and p_data_d > 0:
            root_cause = "New Rollout Migration"
        elif avail_curr < 98.5 and (t_data_d < 0 or t_voice_d < 0):
            root_cause = "Power / Availability Loss"
        elif avail_curr >= 99.0 and not on_air_flag:
            root_cause = "Seasonal / Macro Trend"
        elif t_data_d < 0 and p_data_d > 0:
            root_cause = "RF Load Balancing / Offload"
        else:
            root_cause = "Power / Availability Loss" if t_data_d < 0 else "Organic Traffic Growth"

        gross_rev_d = float(pd.to_numeric(r.get(gross_rev_c), errors="coerce")) if (gross_rev_c and pd.notna(r.get(gross_rev_c))) else (t_data_d * PKR_PER_GB_DAY_TO_MONTH + t_voice_d * PKR_PER_ERL_DAY_TO_MONTH)
        net_rev_d = float(pd.to_numeric(r.get(net_rev_c), errors="coerce")) if (net_rev_c and pd.notna(r.get(net_rev_c))) else (gross_rev_d + p_data_d * PKR_PER_GB_DAY_TO_MONTH + p_voice_d * PKR_PER_ERL_DAY_TO_MONTH)
        true_leak = float(pd.to_numeric(r.get(leak_c), errors="coerce")) if (leak_c and pd.notna(r.get(leak_c))) else (min(0.0, net_rev_d) if gross_rev_d < 0 else 0.0)

        if "rollout" in root_cause.lower() or "migrat" in root_cause.lower():
            rec = f"Audit neighbor relations & CIO/tilt between {sid} and new site(s) ({new_site_ids or 'nearby'}); rebalance PRB load."
        elif "power" in root_cause.lower() or "avail" in root_cause.lower():
            rec = f"Execute battery/DG/solar hybrid audit on {sid} (Avail {avail_curr:.1f}%) to recover PKR {abs(true_leak):,.0f}/mo."
        else:
            rec = f"Monitor macro traffic symmetry across {env} peers ({r1}/{r2} km) and verify CA capacity."

        clusters.append({
            "site_id": sid,
            "sub_region": str(r.get(sub_c) or "Central") if sub_c else "Central",
            "grid": str(r.get(grid_c) or "Central") if grid_c else "Central",
            "env": env,
            "radii_km": f"{r1}/{r2}",
            "t1_count": t1_cnt,
            "t2_count": t2_cnt,
            "target_data_delta": round(t_data_d, 1),
            "target_voice_delta": round(t_voice_d, 1),
            "target_data_pct": round(t_data_pct, 1),
            "peer_data_delta": round(p_data_d, 1),
            "t1_data_delta": round(p_data_d, 1),
            "t2_data_delta": 0.0,
            "peer_voice_delta": round(p_voice_d, 1),
            "cluster_balance": balance_state,
            "root_cause": root_cause,
            "on_air_flag": on_air_flag,
            "new_neighbors": new_site_ids or ("Detected" if on_air_flag else "None"),
            "migrated_pct": round(mig_pct, 1),
            "avail_curr": round(avail_curr, 2),
            "avail_delta": 0.0,
            "ls_delta": round(ls_d, 2),
            "gross_rev_delta": round(gross_rev_d, 0),
            "net_rev_delta": round(net_rev_d, 0),
            "true_leakage": round(true_leak, 0),
            "recommendation": rec,
        })

    if not clusters:
        return None

    drop_clusters = [c for c in clusters if c["gross_rev_delta"] < 0]
    total_gross_var = sum(c["gross_rev_delta"] for c in clusters)
    total_net_var = sum(c["net_rev_delta"] for c in clusters)
    total_leakage = sum(c["true_leakage"] for c in clusters)
    avg_migrated = round(float(np.mean([c["migrated_pct"] for c in drop_clusters])), 1) if drop_clusters else 0.0
    at_risk = sorted(clusters, key=lambda x: x["true_leakage"])[:3]
    rc_counts = {}
    for c in clusters:
        rc_counts[c["root_cause"]] = rc_counts.get(c["root_cause"], 0) + 1

    diagnostics = []
    for c in sorted(clusters, key=lambda x: abs(x["gross_rev_delta"]), reverse=True)[:5]:
        kind = "Healthy Offload" if c["migrated_pct"] >= 50 else "Outage / Capacity Leakage"
        diagnostics.append({
            "site_id": c["site_id"],
            "grid": c["grid"],
            "env": c["env"],
            "kind": kind,
            "root_cause": c["root_cause"],
            "summary": (
                f"Site {c['site_id']} ({c['env']}): Data Δ {c['target_data_delta']:+.1f} GB/d, "
                f"Peers ({c['t1_count']} T1 / {c['t2_count']} T2) absorbed {c['migrated_pct']:.1f}% ({c['peer_data_delta']:+.1f} GB/d). "
                f"Gross Rev Δ PKR {c['gross_rev_delta']:,.0f} vs Net Cluster Rev Δ PKR {c['net_rev_delta']:,.0f} ({c['cluster_balance']})."
            ),
            "recommendation": c["recommendation"],
        })

    return {
        "available": True,
        "period": "Migration Baseline → Current",
        "total_geocoded_sites": int(len(clusters) + len(nbr_df)),
        "analyzed_clusters": int(len(clusters)),
        "summary": {
            "total_gross_rev_variance": round(total_gross_var, 0),
            "total_net_rev_variance": round(total_net_var, 0),
            "total_true_leakage": round(total_leakage, 0),
            "avg_migrated_traffic_pct": avg_migrated,
            "top_at_risk": [{"site_id": x["site_id"], "grid": x["grid"], "env": x["env"], "leakage": x["true_leakage"], "root_cause": x["root_cause"]} for x in at_risk],
            "root_cause_breakdown": [{"cause": k, "count": v} for k, v in sorted(rc_counts.items(), key=lambda kv: -kv[1])],
        },
        "clusters": clusters,
        "diagnostics": diagnostics,
    }


def _read_best_site_table(paths: list[str | Path]) -> tuple[pd.DataFrame, list[str]]:
    expanded_paths: list[Path] = []
    seen_p = set()
    for raw_p in paths:
        if not raw_p:
            continue
        p = Path(raw_p)
        if p.exists() and not p.name.startswith("~$") and p.resolve() not in seen_p:
            seen_p.add(p.resolve())
            expanded_paths.append(p)
        if p.parent.exists():
            for sib in sorted(p.parent.glob("*")):
                if sib.name.startswith("~$"):
                    continue
                if sib.suffix.lower() in (".xlsx", ".xlsb", ".csv") and sib.resolve() not in seen_p:
                    seen_p.add(sib.resolve())
                    expanded_paths.append(sib)

    frames: list[pd.DataFrame] = []
    scanned_log: list[str] = []

    for p in expanded_paths:
        ext = p.suffix.lower()
        try:
            if ext == ".csv":
                raw = pd.read_csv(p)
                df = _promote_header(raw)
                df.columns = [_norm_col(c) for c in df.columns]
                scanned_log.append(f"{p.name} (CSV)")
                sid_c = _find_col(list(df.columns), [r"^site_?id$", r"^site$", r"^site_code$"])
                if sid_c:
                    df = df.rename(columns={sid_c: "site_id"})
                    df["site_id"] = df["site_id"].map(_sid)
                    df = df[df["site_id"] != ""].drop_duplicates(subset=["site_id"], keep="first")
                    frames.append(df)
            else:
                engine = "pyxlsb" if ext == ".xlsb" else "openpyxl"
                xls = pd.ExcelFile(p, engine=engine)
                scanned_log.append(f"{p.name}: {xls.sheet_names}")
                for sh in xls.sheet_names:
                    try:
                        raw = pd.read_excel(xls, sheet_name=sh)
                        df = _promote_header(raw)
                        if df.empty or df.shape[1] < 3:
                            continue
                        df.columns = [_norm_col(c) for c in df.columns]
                        cols = list(df.columns)
                        sid_c = _find_col(cols, [r"^site_?id$", r"^target_?site$", r"^site$", r"^site_code$", r"site_id"])
                        if not sid_c:
                            cell_c = _find_col(cols, [r"^cell", r"cell_name", r"cell_id"])
                            if cell_c:
                                df["site_id"] = df[cell_c].astype(str).str.extract(r"(\d{4,6})")[0]
                                sid_c = "site_id"
                        if sid_c and len(df) >= 3:
                            df = df.rename(columns={sid_c: "site_id"})
                            df["site_id"] = df["site_id"].map(_sid)
                            df = df[df["site_id"] != ""].drop_duplicates(subset=["site_id"], keep="first")
                            frames.append(df)
                    except Exception:
                        continue
        except Exception:
            continue

    if not frames:
        return pd.DataFrame(), scanned_log

    frames.sort(key=lambda f: 0 if _extract_lat_lon(f)[0] is not None else 1)
    base = frames[0].copy()
    for nxt in frames[1:]:
        new_cols = [c for c in nxt.columns if c not in base.columns]
        if new_cols:
            base = base.merge(nxt[["site_id"] + new_cols], on="site_id", how="left")
        else:
            shared = [c for c in nxt.columns if c != "site_id"]
            base = base.set_index("site_id").combine_first(nxt.set_index("site_id")[shared]).reset_index()
    return base, scanned_log


def _haversine_matrix(lat: np.ndarray, lon: np.ndarray) -> np.ndarray:
    r_earth = 6371.0088
    lat_r = np.radians(lat)[:, None]
    lon_r = np.radians(lon)[:, None]
    dlat = lat_r - lat_r.T
    dlon = lon_r - lon_r.T
    a = np.sin(dlat / 2.0) ** 2 + np.cos(lat_r) * np.cos(lat_r.T) * np.sin(dlon / 2.0) ** 2
    return 2.0 * r_earth * np.arcsin(np.sqrt(np.clip(a, 0.0, 1.0)))


def build_cluster_360(source_paths: list[str | Path]) -> dict:
    for raw_p in source_paths:
        if raw_p and "migration" in str(raw_p).lower():
            direct = _build_from_migration_workbook(Path(raw_p))
            if direct and direct.get("available"):
                return direct

    df, scanned_log = _read_best_site_table(source_paths)
    if df.empty:
        return {
            "available": False,
            "reason": f"No site-level sheets found. Scanned: {' | '.join(scanned_log) or 'none'}",
        }

    lat_s, lon_s = _extract_lat_lon(df)
    if lat_s is None or lon_s is None:
        return {
            "available": False,
            "reason": (
                f"Latitude/Longitude columns not found in scanned sheets ({' | '.join(scanned_log)}). "
                f"Detected columns: {', '.join(list(df.columns)[:25])}."
            ),
        }

    df["lat"] = lat_s
    df["lon"] = lon_s
    df = df[df["lat"].between(-90, 90) & df["lon"].between(-180, 180)].copy().reset_index(drop=True)
    if len(df) < 3:
        return {"available": False, "reason": "Insufficient valid geocoded sites (<3) for spatial clustering."}

    cols = list(df.columns)
    env_col = _find_col(cols, [r"env", r"clutter", r"terrain", r"classification", r"area_type", r"morphology"])
    sub_col = _find_col(cols, [r"sub_?region", r"region"])
    grid_col = _find_col(cols, [r"^grid$", r"grid_code", r"cluster"])
    onair_col = _find_col(cols, [r"on_?air", r"rfs_date", r"launch_date", r"commiss"])
    tracker_col = _find_col(cols, [r"tracker", r"target", r"watchlist", r"flag", r"status"])

    df["env"] = df[env_col].map(_norm_env) if env_col else "Suburban"
    df["sub_region"] = df[sub_col].fillna("Central").astype(str) if sub_col else "Central"
    df["grid"] = df[grid_col].fillna("Unmapped").astype(str) if grid_col else "Unmapped"
    df["on_air_dt"] = pd.to_datetime(df[onair_col], errors="coerce") if onair_col else pd.NaT

    data_m = _find_monthly_cols(cols, [r"data", r"4g_data", r"lte_data", r"payload", r"traffic_gb"])
    voice_m = _find_monthly_cols(cols, [r"voice", r"erl", r"cs_traffic"])
    avail_m = _find_monthly_cols(cols, [r"^avail", r"cell_avail"])
    ls_m = _find_monthly_cols(cols, [r"^ls_", r"load_shed"])
    rev_m = _find_monthly_cols(cols, [r"^rev", r"revenue"])

    def _extract_pair(m_list: list[tuple[str, str]], pre_pats: list[str], post_pats: list[str]) -> tuple[pd.Series, pd.Series, str]:
        if len(m_list) >= 2:
            b_lbl, b_col = m_list[-2]
            c_lbl, c_col = m_list[-1]
            return pd.to_numeric(df[b_col], errors="coerce"), pd.to_numeric(df[c_col], errors="coerce"), f"{b_lbl} → {c_lbl}"
        pre_c = _find_col(cols, pre_pats)
        post_c = _find_col(cols, post_pats)
        if pre_c and post_c:
            return pd.to_numeric(df[pre_c], errors="coerce"), pd.to_numeric(df[post_c], errors="coerce"), "Baseline → Current"
        return pd.Series(np.nan, index=df.index), pd.Series(np.nan, index=df.index), "N/A"

    df["data_base"], df["data_curr"], period_lbl = _extract_pair(
        data_m, [r"base.*data|pre.*data|sep.*data|before.*data"], [r"curr.*data|post.*data|oct.*data|mtd.*data|after.*data"]
    )
    df["voice_base"], df["voice_curr"], _ = _extract_pair(
        voice_m, [r"base.*voice|pre.*voice|sep.*voice|before.*voice"], [r"curr.*voice|post.*voice|oct.*voice|mtd.*voice|after.*voice"]
    )
    df["avail_base"], df["avail_curr"], _ = _extract_pair(
        avail_m, [r"base.*avail|pre.*avail|sep.*avail"], [r"curr.*avail|post.*avail|oct.*avail|mtd.*avail"]
    )
    df["ls_base"], df["ls_curr"], _ = _extract_pair(
        ls_m, [r"base.*ls|pre.*ls|sep.*ls"], [r"curr.*ls|post.*ls|oct.*ls|mtd.*ls"]
    )
    df["rev_base"], df["rev_curr"], _ = _extract_pair(
        rev_m, [r"base.*rev|pre.*rev|sep.*rev"], [r"curr.*rev|post.*rev|oct.*rev|mtd.*rev"]
    )

    PKR_PER_GB_DAY_TO_MONTH = 30.0 * 48.0
    PKR_PER_ERL_DAY_TO_MONTH = 30.0 * 22.0
    if df["rev_base"].isna().all() or df["rev_curr"].isna().all():
        df["rev_base"] = df["data_base"].fillna(0) * PKR_PER_GB_DAY_TO_MONTH + df["voice_base"].fillna(0) * PKR_PER_ERL_DAY_TO_MONTH
        df["rev_curr"] = df["data_curr"].fillna(0) * PKR_PER_GB_DAY_TO_MONTH + df["voice_curr"].fillna(0) * PKR_PER_ERL_DAY_TO_MONTH

    df["data_delta"] = df["data_curr"] - df["data_base"]
    df["voice_delta"] = df["voice_curr"] - df["voice_base"]
    df["avail_delta"] = df["avail_curr"] - df["avail_base"]
    df["ls_delta"] = df["ls_curr"] - df["ls_base"]
    df["rev_delta"] = df["rev_curr"] - df["rev_base"]
    df["data_pct"] = np.where(df["data_base"] > 0, df["data_delta"] / df["data_base"] * 100.0, 0.0)
    df["voice_pct"] = np.where(df["voice_base"] > 0, df["voice_delta"] / df["voice_base"] * 100.0, 0.0)

    dist_mat = _haversine_matrix(df["lat"].to_numpy(), df["lon"].to_numpy())
    np.fill_diagonal(dist_mat, np.inf)

    sig_var = (df["data_pct"].abs() >= 12.0) | (df["voice_pct"].abs() >= 12.0)
    if tracker_col:
        explicit = df[tracker_col].astype(str).str.lower().str.contains(r"yes|tracker|target|watch|1|true", na=False)
        candidates = df[explicit | sig_var].copy()
    else:
        candidates = df[sig_var].copy()

    if candidates.empty:
        candidates = df.reindex(df["rev_delta"].abs().sort_values(ascending=False).index).head(40).copy()
    else:
        candidates = candidates.reindex(candidates["rev_delta"].abs().sort_values(ascending=False).index).head(80).copy()

    ref_date = pd.Timestamp("2026-10-31")
    rollout_cutoff = ref_date - pd.Timedelta(days=120)

    clusters = []
    for idx, row in candidates.iterrows():
        r1, r2 = ENV_RADII_KM.get(row["env"].lower(), (2.0, 3.0))
        d_vec = dist_mat[idx]
        t1_idx = np.where(d_vec <= r1)[0]
        t2_idx = np.where((d_vec > r1) & (d_vec <= r2))[0]
        all_peer_idx = np.concatenate([t1_idx, t2_idx])

        peers = df.iloc[all_peer_idx]
        t1_peers = df.iloc[t1_idx]
        t2_peers = df.iloc[t2_idx]

        t1_data_d = float(t1_peers["data_delta"].sum()) if len(t1_peers) else 0.0
        t2_data_d = float(t2_peers["data_delta"].sum()) if len(t2_peers) else 0.0
        peer_data_d = t1_data_d + t2_data_d

        t1_voice_d = float(t1_peers["voice_delta"].sum()) if len(t1_peers) else 0.0
        t2_voice_d = float(t2_peers["voice_delta"].sum()) if len(t2_peers) else 0.0
        peer_voice_d = t1_voice_d + t2_voice_d

        peer_rev_d = float(peers["rev_delta"].sum()) if len(peers) else 0.0
        target_data_d = float(row["data_delta"]) if pd.notna(row["data_delta"]) else 0.0
        target_voice_d = float(row["voice_delta"]) if pd.notna(row["voice_delta"]) else 0.0
        gross_rev_d = float(row["rev_delta"]) if pd.notna(row["rev_delta"]) else 0.0

        cluster_data_net = target_data_d + peer_data_d
        base_cluster_data = float(row["data_base"] or 0) + float(peers["data_base"].sum() if len(peers) else 0)
        net_data_pct = (cluster_data_net / base_cluster_data * 100.0) if base_cluster_data > 0 else 0.0
        if abs(net_data_pct) <= 4.0:
            balance_state = "Flat (Offloaded)"
        elif net_data_pct > 4.0:
            balance_state = "Cluster Grew"
        else:
            balance_state = "Cluster Contracted"

        new_peers = peers[peers["on_air_dt"].notna() & (peers["on_air_dt"] >= rollout_cutoff)] if len(peers) else pd.DataFrame()
        on_air_flag = len(new_peers) > 0
        new_site_ids = ", ".join(new_peers["site_id"].astype(str).head(3).tolist()) if on_air_flag else ""

        avail_curr = float(row["avail_curr"]) if pd.notna(row["avail_curr"]) else 99.2
        avail_d = float(row["avail_delta"]) if pd.notna(row["avail_delta"]) else 0.0
        ls_d = float(row["ls_delta"]) if pd.notna(row["ls_delta"]) else 0.0

        migrated_pct = 0.0
        if target_data_d < 0 and peer_data_d > 0:
            migrated_pct = min(100.0, round(peer_data_d / abs(target_data_d) * 100.0, 1))

        if on_air_flag and target_data_d < 0 and peer_data_d > 0:
            root_cause = "New Rollout Migration"
        elif (avail_curr < 98.5 or avail_d <= -0.8 or ls_d >= 0.7) and (target_data_d < 0 or target_voice_d < 0):
            root_cause = "Power / Availability Loss"
        elif avail_curr >= 99.0 and not on_air_flag and ((target_data_d >= 0 and peer_data_d >= 0) or (target_data_d < 0 and peer_data_d < 0)):
            root_cause = "Seasonal / Macro Trend"
        elif target_data_d < 0 and peer_data_d > 0:
            root_cause = "RF Load Balancing / Offload"
        elif target_data_d < 0 or target_voice_d < 0:
            root_cause = "Power / Availability Loss"
        else:
            root_cause = "Organic Traffic Growth"

        net_cluster_rev_d = gross_rev_d + peer_rev_d
        true_leakage = min(0.0, net_cluster_rev_d) if gross_rev_d < 0 else 0.0

        if root_cause == "New Rollout Migration":
            rec = f"Audit neighbor relations & CIO/tilt between {row['site_id']} and new site(s) ({new_site_ids}); rebalance PRB utilization."
        elif root_cause == "Power / Availability Loss":
            rec = f"Deploy lithium battery/DG/solar hybrid audit on {row['site_id']} (Avail {avail_curr:.1f}%, LS Δ {ls_d:+.1f}h) to recover PKR {abs(true_leakage):,.0f}/mo."
        elif root_cause == "Seasonal / Macro Trend":
            rec = f"Monitor macro demand curve across {row['grid']} ({row['env']}); validate carrier aggregation capacity."
        else:
            rec = f"Verify physical antenna azimuth/tilt & PCI/handover thresholds across Tier-1 ({r1} km) peers."

        clusters.append({
            "site_id": str(row["site_id"]),
            "sub_region": str(row["sub_region"]),
            "grid": str(row["grid"]),
            "env": str(row["env"]),
            "radii_km": f"{r1}/{r2}",
            "t1_count": int(len(t1_idx)),
            "t2_count": int(len(t2_idx)),
            "target_data_delta": round(target_data_d, 1),
            "target_voice_delta": round(target_voice_d, 1),
            "target_data_pct": round(float(row["data_pct"]), 1),
            "peer_data_delta": round(peer_data_d, 1),
            "t1_data_delta": round(t1_data_d, 1),
            "t2_data_delta": round(t2_data_d, 1),
            "peer_voice_delta": round(peer_voice_d, 1),
            "cluster_balance": balance_state,
            "root_cause": root_cause,
            "on_air_flag": on_air_flag,
            "new_neighbors": new_site_ids or "None",
            "migrated_pct": migrated_pct,
            "avail_curr": round(avail_curr, 2),
            "avail_delta": round(avail_d, 2),
            "ls_delta": round(ls_d, 2),
            "gross_rev_delta": round(gross_rev_d, 0),
            "net_rev_delta": round(net_cluster_rev_d, 0),
            "true_leakage": round(true_leakage, 0),
            "recommendation": rec,
        })

    drop_clusters = [c for c in clusters if c["gross_rev_delta"] < 0]
    total_gross_var = sum(c["gross_rev_delta"] for c in clusters)
    total_net_var = sum(c["net_rev_delta"] for c in clusters)
    total_leakage = sum(c["true_leakage"] for c in clusters)
    avg_migrated = round(float(np.mean([c["migrated_pct"] for c in drop_clusters])), 1) if drop_clusters else 0.0

    at_risk = sorted(clusters, key=lambda x: x["true_leakage"])[:3]
    rc_counts = {}
    for c in clusters:
        rc_counts[c["root_cause"]] = rc_counts.get(c["root_cause"], 0) + 1

    diagnostics = []
    for c in sorted(clusters, key=lambda x: abs(x["gross_rev_delta"]), reverse=True)[:5]:
        kind = "Healthy Offload" if c["root_cause"] in ("New Rollout Migration", "RF Load Balancing / Offload") and c["migrated_pct"] >= 50 else "Outage / Capacity Leakage"
        diagnostics.append({
            "site_id": c["site_id"],
            "grid": c["grid"],
            "env": c["env"],
            "kind": kind,
            "root_cause": c["root_cause"],
            "summary": (
                f"Site {c['site_id']} ({c['env']}, {c['grid']}): Data Δ {c['target_data_delta']:+.1f} GB/d ({c['target_data_pct']:+.1f}%), "
                f"Peers ({c['t1_count']} T1 / {c['t2_count']} T2) absorbed {c['migrated_pct']:.1f}% ({c['peer_data_delta']:+.1f} GB/d). "
                f"Gross Rev Δ PKR {c['gross_rev_delta']:,.0f} vs Net Cluster Rev Δ PKR {c['net_rev_delta']:,.0f} ({c['cluster_balance']})."
            ),
            "recommendation": c["recommendation"],
        })

    return {
        "available": True,
        "period": period_lbl,
        "total_geocoded_sites": int(len(df)),
        "analyzed_clusters": int(len(clusters)),
        "summary": {
            "total_gross_rev_variance": round(total_gross_var, 0),
            "total_net_rev_variance": round(total_net_var, 0),
            "total_true_leakage": round(total_leakage, 0),
            "avg_migrated_traffic_pct": avg_migrated,
            "top_at_risk": [{"site_id": x["site_id"], "grid": x["grid"], "env": x["env"], "leakage": x["true_leakage"], "root_cause": x["root_cause"]} for x in at_risk],
            "root_cause_breakdown": [{"cause": k, "count": v} for k, v in sorted(rc_counts.items(), key=lambda kv: -kv[1])],
        },
        "clusters": clusters,
        "diagnostics": diagnostics,
    }