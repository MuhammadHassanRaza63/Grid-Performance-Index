"""Site-level monthly KPIs from the Grid Excellence workbook (sheet "Tracker"), the same rows the Grid dashboard uses.

Used to take load shedding for months where the availability file carries a different version than the Grid data
(GRID_LS_MONTHS below), so every dashboard shows the Grid figure. Sites that are not in the Tracker keep their
availability-file value.
"""
import json
from functools import lru_cache
from pathlib import Path

import pandas as pd

SRC = Path(__file__).resolve().parent / "data" / "Network_KPI_Grid_Excellence.json"

# (Tracker month label, availability-file column): load shedding taken from the Grid Tracker
GRID_LS_MONTHS = [("Aug-26", "ls_aug_2026")]


def _sid(v):
    s = str(v).strip()
    return s[:-2] if s.endswith(".0") else s


@lru_cache(maxsize=None)
def _tracker():
    from grid_report.tools.build_multiyear_data import LABELS, month_blocks
    sheets = json.load(open(SRC, encoding="utf-8"))["sheets"]
    tr = sheets["Tracker"]
    df = pd.DataFrame(tr["data"], columns=tr["columns"])
    df = df[df["Site"].notna() & df["Classification"].notna()]
    return df, month_blocks(tr["columns"]), LABELS


@lru_cache(maxsize=None)
def site_values(metric, label):
    """{site id: value} for one KPI ('ls', 'avl', 'fuel', ...) and month ('Aug-26') from the Tracker."""
    df, blocks, labels = _tracker()
    col = blocks[metric][labels.index(label)]
    vals = pd.to_numeric(df.iloc[:, col], errors="coerce")
    out = {}
    for sid, v in zip(df["Site"].map(_sid), vals):
        if pd.notna(v) and sid not in out:
            out[sid] = float(v)
    return out


def grid_ls(site_id, column, current):
    """LS for one site and availability-file column: the Tracker value for GRID_LS_MONTHS, else `current`."""
    for label, col in GRID_LS_MONTHS:
        if col == column:
            return site_values("ls", label).get(_sid(site_id), current)
    return current


def apply_grid_ls(df, site_col="site_id"):
    """Replace the GRID_LS_MONTHS load-shedding columns of an availability DataFrame with the Tracker values (in place).
    Returns {column: sites replaced}."""
    done = {}
    for label, col in GRID_LS_MONTHS:
        if col not in df.columns:
            continue
        new = df[site_col].map(_sid).map(site_values("ls", label))
        done[col] = int(new.notna().sum())
        df[col] = new.where(new.notna(), df[col])
    return done


@lru_cache(maxsize=None)
def q3_oct_loss(q3=("Jul-26", "Aug-26", "Sep-26"), now="Oct-26"):
    """Sites whose `now` value fell more than the threshold below their own Q3 average (Tracker, site by site):
    voice > 100 Erl/day, data > 100 GB/day, revenue > 100K. {region: {voice, data, rev, sites}}, plus 'Central'."""
    import numpy as np
    df, blocks, labels = _tracker()
    qi, ni = [labels.index(x) for x in q3], labels.index(now)
    reg = df["Sub-Region"].astype(str).to_numpy()
    out = {}
    for name in ["Central"] + sorted(set(reg)):
        m = np.ones(len(df), bool) if name == "Central" else reg == name
        row = {"sites": int(m.sum())}
        for k, th in (("voice", 100), ("data", 100), ("rev", 100000)):
            a = df.iloc[:, blocks[k]].apply(pd.to_numeric, errors="coerce").to_numpy(float)[m]
            with np.errstate(all="ignore"):
                q = np.nanmean(a[:, qi], axis=1)
            row[k] = int(np.sum((q - a[:, ni]) > th))
        out[name] = row
    return out


BACKUPS = ["AGM", "Li-ion new", "Li-ion old", "DG running", "DG faulty", "DC Shared"]
LS_GROUPS = [("0–2 h", 0, 2), ("2–4 h", 2, 4), ("4–6 h", 4, 6), ("6–8 h", 6, 8)]


def _backup(dg, bb, age):
    """Backup class of a site from the Tracker: a DG site goes by its DG status, the rest by battery type and age."""
    dg, bb, age = (str(x).strip() if x is not None else "" for x in (dg, bb, age))
    if dg == "Operational DG":
        return "DG running"
    if dg == "Not Operational":
        return "DG faulty"
    if bb == "AGM":
        return "AGM"
    if bb == "Li-ion BB":
        return "Li-ion new" if age == "Less than 2 Yrs" else "Li-ion old" if age in ("B/W 2 - 5 Yrs", "Above 5 Yrs") else None
    if bb == "DC Shared":
        return "DC Shared"
    return None   # dismantled / locked / no battery / core location


JAN_OCT = tuple(f"{m}-26" for m in ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct"))


@lru_cache(maxsize=None)
def ls_backup_availability(months=JAN_OCT, period="Jan–Oct 26"):
    """Average availability per load-shedding group (x) and backup class (lines), from the Tracker.
    Every site-month counts once: a site's month goes to the LS group of that month's LS ([lo, hi) hours a day,
    the last group includes 8). Returns labels, backups, avl[b][g], n[b][g] (site-months) and what was left out."""
    df, _, _ = _tracker()
    A = {m: site_values("avl", m) for m in months}
    L = {m: site_values("ls", m) for m in months}
    sums = {b: [0.0] * len(LS_GROUPS) for b in BACKUPS}
    cnt = {b: [0] * len(LS_GROUPS) for b in BACKUPS}
    sites = {b: set() for b in BACKUPS}
    seen, over, nocls = set(), 0, 0
    for sid, dg, bb, age in zip(df["Site"].map(_sid), df["DG Status"], df["BB Type"], df["BB Aging"]):
        if sid in seen:
            continue
        seen.add(sid)
        b = _backup(dg if pd.notna(dg) else None, bb if pd.notna(bb) else None, age if pd.notna(age) else None)
        if b is None:
            nocls += 1
            continue
        for m in months:
            if sid not in A[m] or sid not in L[m]:
                continue
            h = L[m][sid]
            g = next((i for i, (_, lo, hi) in enumerate(LS_GROUPS) if lo <= h < hi or (i == len(LS_GROUPS) - 1 and h == hi)), None)
            if g is None:
                over += 1
                continue
            sums[b][g] += A[m][sid]
            cnt[b][g] += 1
            sites[b].add(sid)
    out = {b: [round(sums[b][g] / cnt[b][g], 2) if cnt[b][g] else None for g in range(len(LS_GROUPS))] for b in BACKUPS}
    return {"month": period, "groups": [g[0] for g in LS_GROUPS], "backups": BACKUPS, "avl": out, "n": cnt,
            "sites_per_backup": {b: len(sites[b]) for b in BACKUPS}, "sites": len(set().union(*sites.values())),
            "site_months": sum(sum(v) for v in cnt.values()), "over8": over, "unclassified": nocls}
