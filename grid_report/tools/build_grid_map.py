"""Builds data/grid_map.json (Grid Score Map on the Grids tab of /grid/report/) from the Tracker sheet.

Territories: the area is cut into small cells (CELL degrees); every cell goes to the nearest Tracker site
(Latitude / Longitude) if that site is within REACH, otherwise it stays empty. Outlines are traced around the cells and smoothed.
  sub-region area = cells of all its sites (Sub-Region column)
  grid area       = cells of its sites, without
                      - "far" sites: more than FAR_KM from every other site of the same grid (an isolated site, often a
                        wrong grid or coordinate in the Tracker); they stay on the map as marked dots, and are listed
                        in the file and printed, to check in the Tracker
                      - grids that have no score in report.json (1-site grids C1007 / C1009): dots only
Per grid the file keeps its site points, the far sites and a label point inside its own area.
Scores are not stored here: the page takes Oct score and Q3 avg from report.json (same as the Grid wall).

Run:  python grid_report/tools/build_grid_map.py
"""
import json
import os

import numpy as np
import pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "..", "data")
SRC = os.path.join(DATA, "Network_KPI_Grid_Excellence.json")
OUT = os.path.join(DATA, "grid_map.json")
REPORT = os.path.join(DATA, "report.json")
FAR_KM = 30
CELL = 0.01         # degrees (about 1 km)
REACH = 0.10        # a cell farther than this (degrees, east-west scaled) from every site is left empty
MIN_CELLS = 16       # loops smaller than this many cells are dropped


def assign(la, lo, lat0, lon0, ny, nx, k):
    """Index of the nearest site for every cell (-1 when no site is within REACH)."""
    yy, xx = np.mgrid[0:ny, 0:nx]
    cy = (lat0 + (yy.ravel() + .5) * CELL).astype(np.float32)
    cx = (lon0 + (xx.ravel() + .5) * CELL).astype(np.float32)
    sx, sy = (lo * k).astype(np.float32), la.astype(np.float32)
    out = np.full(cy.size, -1, np.int32)
    # only cells near a site need the distance search
    occ = np.zeros((ny, nx), bool)
    occ[((la - lat0) / CELL).astype(int), ((lo - lon0) / CELL).astype(int)] = True
    ry, rx = int(np.ceil(REACH / CELL)) + 1, int(np.ceil(REACH / (CELL * k))) + 1
    near = occ.copy()
    for dy in range(-ry, ry + 1):
        for dx in range(-rx, rx + 1):
            near |= np.roll(np.roll(occ, dy, 0), dx, 1)
    todo = np.nonzero(near.ravel())[0]
    for a in range(0, todo.size, 1500):
        ix = todo[a:a + 1500]
        d = (cx[ix, None] * k - sx[None, :]) ** 2 + (cy[ix, None] - sy[None, :]) ** 2
        j = d.argmin(1)
        ok = d[np.arange(len(j)), j] <= REACH ** 2
        out[ix] = np.where(ok, j, -1)
    return out.reshape(ny, nx)



def loops(mask):
    """Closed outlines (vertex coords x=col, y=row) around the True cells, counter-clockwise."""
    p = np.pad(mask, 1)
    nxt = {}
    ys, xs = np.nonzero(mask)
    for y, x in zip(ys, xs):
        Y, X = y + 1, x + 1
        if not p[Y - 1, X]: nxt.setdefault((x, y), []).append((x + 1, y))
        if not p[Y, X + 1]: nxt.setdefault((x + 1, y), []).append((x + 1, y + 1))
        if not p[Y + 1, X]: nxt.setdefault((x + 1, y + 1), []).append((x, y + 1))
        if not p[Y, X - 1]: nxt.setdefault((x, y + 1), []).append((x, y))
    out = []
    while nxt:
        s = next(iter(nxt))
        ring, v = [s], s
        while True:
            lst = nxt[v]
            w = lst.pop()
            if not lst:
                del nxt[v]
            if w == s:
                break
            ring.append(w)
            v = w
            if v not in nxt:
                break
        out.append(ring)
    return out


def area(r):
    return 0.5 * sum(r[i][0] * r[i - 1][1] - r[i - 1][0] * r[i][1] for i in range(len(r)))


def simplify(r):
    """Drop points on straight runs (keeps the corners of the cell outline)."""
    n = len(r)
    return [r[i] for i in range(n)
            if (r[i][0] - r[i - 1][0]) * (r[(i + 1) % n][1] - r[i][1]) != (r[i][1] - r[i - 1][1]) * (r[(i + 1) % n][0] - r[i][0])]


def rdp(r, eps=0.55):
    """Douglas-Peucker on a closed ring (eps in cells): fewer points, same shape."""
    def seg(a):
        if len(a) < 3:
            return a
        (x1, y1), (x2, y2) = a[0], a[-1]
        L = np.hypot(x2 - x1, y2 - y1) or 1e-9
        d = [abs((x2 - x1) * (y1 - y) - (x1 - x) * (y2 - y1)) / L for x, y in a[1:-1]]
        i = int(np.argmax(d)) + 1
        return seg(a[:i + 1])[:-1] + seg(a[i:]) if d[i - 1] > eps else [a[0], a[-1]]
    if len(r) < 8:
        return r
    h = len(r) // 2
    return seg(r[:h + 1])[:-1] + seg(r[h:] + [r[0]])[:-1]


def chaikin(r, it=2):
    for _ in range(it):
        q = []
        for i in range(len(r)):
            a, b = r[i], r[(i + 1) % len(r)]
            q += [(.75 * a[0] + .25 * b[0], .75 * a[1] + .25 * b[1]), (.25 * a[0] + .75 * b[0], .25 * a[1] + .75 * b[1])]
        r = q
    return r


def outline(mask, lat0, lon0):
    res = []
    for r in loops(mask):
        if abs(area(r)) < MIN_CELLS:
            continue
        r = chaikin(rdp(simplify(r)))
        res.append([[round(lat0 + y * CELL, 3), round(lon0 + x * CELL, 3)] for x, y in r])   # [lat, lon]
    return res


def label_spot(mask, lat0, lon0):
    """Inner point of an area (the cell deepest inside it), used for the grid / sub-region name."""
    ys, xs = np.nonzero(mask)
    if not len(ys):
        return None
    y0, x0 = ys.min(), xs.min()
    mask = mask[y0:ys.max() + 1, x0:xs.max() + 1]
    lat0, lon0 = lat0 + y0 * CELL, lon0 + x0 * CELL
    m, last = mask.copy(), mask.copy()
    while m.any():
        last = m
        p = np.pad(m, 1)
        m = m & p[:-2, 1:-1] & p[2:, 1:-1] & p[1:-1, :-2] & p[1:-1, 2:]
    ys, xs = np.nonzero(last)
    cy, cx = ys.mean(), xs.mean()
    i = int(np.argmin((ys - cy) ** 2 + (xs - cx) ** 2))
    return [round(lat0 + (ys[i] + .5) * CELL, 4), round(lon0 + (xs[i] + .5) * CELL, 4)]


def main():
    sh = json.load(open(SRC, encoding="utf-8"))["sheets"]["Tracker"]
    df = pd.DataFrame(sh["data"], columns=[str(c) for c in sh["columns"]])
    df = df[df["Site"].notna() & df["Classification"].notna()].copy()
    df["lat"] = pd.to_numeric(df["Latitude"], errors="coerce")
    df["lon"] = pd.to_numeric(df["Longitude"], errors="coerce")
    df = df[df["lat"].notna() & df["lon"].notna() & df["Grid"].notna()].reset_index(drop=True)
    df["Grid"], df["Sub-Region"] = df["Grid"].astype(str), df["Sub-Region"].astype(str)

    scored = {g["name"] for g in json.load(open(REPORT, encoding="utf-8"))["grids"]}

    # far sites: no other site of the same grid within FAR_KM
    df["far"], df["km"] = False, 0.0
    for g, s in df.groupby("Grid"):
        if len(s) < 2:
            continue
        a = s[["lat", "lon"]].to_numpy(); kk = np.cos(np.radians(a[:, 0].mean()))
        d = np.hypot((a[:, None, 1] - a[None, :, 1]) * kk, a[:, None, 0] - a[None, :, 0]) * 111.0
        np.fill_diagonal(d, np.inf)
        nn = d.min(1)
        df.loc[s.index, "far"] = nn > FAR_KM
        df.loc[s.index, "km"] = nn.round(0)
    core = df[~df["far"] & df["Grid"].isin(scored)].reset_index(drop=True)

    la, lo = df["lat"].to_numpy(), df["lon"].to_numpy()
    lat0, lon0 = la.min() - 2 * REACH, lo.min() - 2 * REACH
    ny, nx = int((la.max() + 2 * REACH - lat0) / CELL) + 1, int((lo.max() + 2 * REACH - lon0) / CELL) + 1
    k = float(np.cos(np.radians(la.mean())))

    nr = assign(la, lo, lat0, lon0, ny, nx, k)                                         # sub-regions: every site
    rcell = np.where(nr >= 0, df["Sub-Region"].to_numpy()[np.clip(nr, 0, None)], "")
    ng = assign(core["lat"].to_numpy(), core["lon"].to_numpy(), lat0, lon0, ny, nx, k)   # grids: core sites of scored grids
    gcell = np.where(ng >= 0, core["Grid"].to_numpy()[np.clip(ng, 0, None)], "")
    # a site's own cell always belongs to its own grid / sub-region (cells shared by two grids go to the one with more sites there)
    def seed(cell, d, col):
        iy, ix = ((d["lat"].to_numpy() - lat0) / CELL).astype(int), ((d["lon"].to_numpy() - lon0) / CELL).astype(int)
        for (y, x), s in pd.DataFrame({"y": iy, "x": ix, "v": d[col].to_numpy()}).groupby(["y", "x"])["v"]:
            cell[y, x] = s.mode().iloc[0]
    seed(gcell, core, "Grid")
    seed(rcell, df, "Sub-Region")

    grids, far_list = {}, []
    for g, s in df.groupby("Grid"):
        m = gcell == g
        f = s[s["far"]]
        for _, r in f.iterrows():
            far_list.append({"site": int(float(r["Site"])), "grid": g, "r": r["Sub-Region"], "km": int(r["km"]), "city": str(r["City"]), "lat": round(float(r["lat"]), 4), "lon": round(float(r["lon"]), 4)})
        grids[g] = {
            "r": s["Sub-Region"].mode().iloc[0], "n": int(len(s)), "scored": g in scored,
            "c": label_spot(m, lat0, lon0) if m.any() else [round(float(s["lat"].median()), 4), round(float(s["lon"].median()), 4)],
            "area": outline(m, lat0, lon0) if m.any() else [],
            "pts": sorted({(round(float(a), 3), round(float(b), 3)) for a, b in zip(s["lat"], s["lon"])}),
            "far": [[x["site"], x["km"], x["lat"], x["lon"], x["city"]] for x in far_list if x["grid"] == g],
        }
    regions = {}
    for r, s in df.groupby("Sub-Region"):
        m = rcell == r
        regions[r] = {"n": int(len(s)), "area": outline(m, lat0, lon0), "lab": label_spot(m, lat0, lon0)}
    json.dump({"month": "Oct-26", "grids": grids, "regions": regions, "far": far_list}, open(OUT, "w"), separators=(",", ":"))
    print(len(grids), "grids,", len(regions), "sub-regions,", sum(v["n"] for v in grids.values()), "sites,",
          f"{ny}x{nx} cells, {os.path.getsize(OUT) // 1024} KB")
    print("far sites (kept as dots, not in the grid area):")
    for x in far_list:
        print(f"  site {x['site']:>6}  grid {x['grid']}  {x['r']}  {x['km']} km from the nearest site of its grid  city {x['city']}  ({x['lat']}, {x['lon']})")


if __name__ == "__main__":
    main()
