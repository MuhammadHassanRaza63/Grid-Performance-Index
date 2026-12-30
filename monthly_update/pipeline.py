"""The monthly update: check the shared Excel files, back up, rebuild every dashboard, verify; on any failure put everything back.

Each step is its own process, so its memory is given back when it ends; at most two run at the same time.
"""
import datetime as dt
import json
import os
import shutil
import subprocess
import sys
import threading
from pathlib import Path

from . import files, sources
from .files import BadFile

INBOX = sources.BASE / "monthly_inbox"
G, X = "grid_report/data", "cross_analysis/data"
# everything the build steps write (the database is handled by re-running its steps)
OUTPUTS = [f"{G}/report.json", f"{G}/multiyear.json", f"{G}/trrev.json", f"{G}/complaints_map.json", f"{G}/tracker_cache.json",
           f"{X}/cross.json", f"{X}/ctr.json", f"{X}/alarms.json", f"{X}/js/geo3d_data.js", f"{X}/js/lte_data.js", f"{X}/js/lte_q3.js",
           "monthly_update/sources.json"]


FIRST = {"complaints": 1, "ofc": 1, "grid": 2}      # oldest month that can be shown; the Grid pages compare two months of this year, so January is not enough


def grid_in_use():
    """(workbook file name, month) the Grid pages were built from."""
    m = json.loads((sources.BASE / G / "report.json").read_text(encoding="utf-8"))["meta"]
    return m["source"], m["period"]


NEEDS = {"grid": {"grid"}, "standing": {"grid"}, "tracker": {"grid"}, "lte_q3": {"grid"}, "lte_360": {"grid"}, "ctr": {"ctr"}, "alarms": set(files.WEEKLY),
         "rcto": {"complaints", "ofc", "grid"}, "cross": {"complaints", "ofc", "grid"}, "map": {"complaints", "ofc", "grid"}}


def steps(kinds):
    """(name, title, command, steps that must be done first): only the steps that read one of the changed files (kinds).
    A command 'manage ...' runs manage.py, '-m ...' a module."""
    p = lambda k: str(sources.path(k))  # noqa: E731
    out = [
        ("grid", "Grid Performance and Grid Analysis", ["manage.py", "import_workbook", p("grid")], []),
        ("standing", "Standing Database", ["manage.py", "import_standing", p("grid")], ["grid"]),   # the longest step: runs beside the others
        ("rcto", "Complaints & Fiber (database)", ["manage.py", "load_integrated"], ["grid"]),
        ("cross", "Cross Analysis and 3D map", ["manage.py", "build_cross_data", "--map"], ["grid"]),
        ("map", "Complaints map", ["-m", "grid_report.tools.build_complaints_map"], ["rcto"]),
        ("lte_q3", "LTE Performance", ["-m", "cross_analysis.tools.build_lte_q3"], ["cross"]),
        ("lte_360", "360 Peer & Cluster", ["-m", "cross_analysis.tools.build_lte_360"], ["lte_q3"]),
        ("tracker", "Degradation and backup charts", ["manage.py", "monthly_update", "--tracker-cache"], ["lte_360"]),
        ("ctr", "CTR Savings", ["-m", "cross_analysis.tools.build_ctr", p("ctr")], ["tracker"]),
        ("alarms", "Critical Alarms", ["-m", "cross_analysis.tools.build_alarms"], []),
    ]
    skip = set()
    now, new = sources.months(), sources.latest()["months"]
    if now["grid"] != new["grid"]:
        skip.add("standing")                       # a history of every month: a test never touches it
    if "grid" not in kinds and all(now[k] != new[k] for k in ("complaints", "ofc") if k in kinds):
        skip.add("map")                            # the map (Grid page) shows the Grid workbook's month, from the newest files
    return [s for s in out if s[0] not in skip and NEEDS[s[0]] & set(kinds)]


DB_STEPS = ("rcto", "standing")


def run_one(name, title, cmd, log_dir, say, env=None):
    t = dt.datetime.now()
    say(f"  start  {title}")
    log = Path(log_dir) / f"{name}.log"
    with open(log, "w", encoding="utf-8") as fh:
        code = subprocess.call([sys.executable, "-X", "utf8", "-W", "ignore", *cmd], cwd=sources.BASE, stdout=fh, stderr=subprocess.STDOUT,
                               stdin=subprocess.DEVNULL, env={**os.environ, **(env or {})})
    sec = (dt.datetime.now() - t).seconds
    if code:
        tail = [x for x in log.read_text(encoding="utf-8", errors="replace").splitlines() if x.strip()][-1:]
        say(f"  FAILED {title} after {sec}s: {tail[0] if tail else 'no message'}  (full text: {log})")
        return False
    say(f"  done   {title} ({sec}s)")
    return True


def run_steps(todo, log_dir, say, env=None):
    """Runs the steps, two at a time, each one after the steps it needs. Returns (all fine?, names of the finished steps, names started)."""
    done, started, failed, running, names = set(), set(), set(), {}, {s[0] for s in todo}
    cv = threading.Condition()

    def work(s):
        ok = False
        try:
            ok = run_one(s[0], s[1], s[2], log_dir, say, env)
        except Exception as e:  # noqa: BLE001 - reported, and treated as a failed step
            say(f"  FAILED {s[1]}: {e}")
        with cv:
            (done if ok else failed).add(s[0])
            running.pop(s[0])
            cv.notify()

    with cv:
        while True:
            if not failed:
                for s in todo:
                    if s[0] not in started and len(running) < 2 and all(n in done or n not in names for n in s[3]):
                        started.add(s[0])
                        running[s[0]] = threading.Thread(target=work, args=(s,))
                        running[s[0]].start()
            if not running:
                break
            cv.wait()
    return not failed and len(done) == len(todo), done, started


# ------------------------------------------------------------------ files
def collect(paths):
    """{kind: path} of the shared files; BadFile when one is unknown or double."""
    got = {}
    for p in map(Path, paths):
        k = files.kind_of(p)
        if k is None:
            raise BadFile(files.unknown(p))
        if k in got:
            raise BadFile(f"Two files of the same kind ({files.NAMES[k]}): {got[k].name} and {p.name}. Keep only one.")
        got[k] = p
    return got


say = lambda t: f"{sources.MON[t[1] - 1]}-{t[0] % 100:02d}"  # noqa: E731   (2026, 9) -> 'Sep-26'
ym = lambda lab: (2000 + int(lab[4:]), sources.MON.index(lab[:3]) + 1)  # noqa: E731   'Sep-26' -> (2026, 9)


def check(got):
    """({kind: its last month, 'Aug-26'}, notes the user should read). BadFile when a file cannot be used.
    Every file stands alone: it moves only the cards and plots it feeds, to its own last month; the rest of the site stays as it is.
      the month after the newest  -> the new month of that file
      the newest month            -> its data is replaced
      an older month              -> a test, the newest file is kept"""
    tabs = {k: files.read(k, got[k]) for k in ("complaints", "ofc") if k in got}
    per = {k: files.main_period(k, t) for k, t in tabs.items()}
    if "grid" in got:
        per["grid"] = ym(files.grid_period(got["grid"]))
    newest, warn = sources.latest()["months"], []
    for k, (y, m) in per.items():
        name, new = files.NAMES[k], ym(newest[k])
        if y != sources.YEAR:
            raise BadFile(f"{name} ends in {say((y, m))}. The dashboards compare {sources.YEAR - 1} with {sources.YEAR}: another year needs a code change first.")
        if m > new[1] + 1:
            raise BadFile(f"{name} is for {say((y, m))}, the newest data here is {say(new)}. Share {say((y, new[1] + 1))} first: no month can be skipped.")
        if m < FIRST[k]:
            raise BadFile(f"{name} ends in {say((y, m))}. The oldest month that can be shown is {say((y, FIRST[k]))}: "
                          "this file is compared with the month before it.")
    for k, tk in tabs.items():
        y, m = per[k]
        for t, tab in tk.items():
            n, cur = files.months(tab), files.months(files.read_current(k)[t])
            name = files.NAMES[k] + ("" if k == "ofc" else f", tab '{t}'")
            miss = [(y, i) for i in range(1, m + 1) if not n.get((y, i))]
            have, none = [say(x) for x in miss if cur.get(x)], [say(x) for x in miss if not cur.get(x)]
            if have:
                warn.append(f"{name}: no row for {', '.join(have)}; taken from the file in use.")
            if none:
                warn.append(f"{name}: no data for {', '.join(none)}, here or in the file in use. Comparisons that need it show a dash.")
            if k == "ofc":
                if not any(x and x[0] == y - 1 for x in n):
                    warn.append(f"{name}: no {y - 1} rows; the {y - 1} side of the year comparison comes from the file in use.")
                cur, n = files.months(cuts(files.read_current(k)[t])), files.months(cuts(tab))
                less = [f"{say(x)} {n[x]:,} (file in use {cur[x]:,})" for x in sorted(x for x in n if x and x[0] == y and x[1] <= m) if n[x] < cur.get(x, 0)]
                if less:
                    warn.append(f"{name}: fewer fiber cuts than the file in use in {', '.join(less)}. The shared numbers are used.")
            now, was = n.get((y, m), 0), n.get((y, m - 1)) or cur.get((y, m - 1), 0)
            if now and was and not 0.5 <= now / was <= 2:
                warn.append(f"{name}: {now:,} rows for {say((y, m))}, {was:,} in the month before. Please check the month is complete.")
            if n.get(None):
                warn.append(f"{name}: {n[None]:,} rows without a month.")
    for k, (y, m) in per.items():
        base, cur, a, b = sources.compare(m)
        q = [sources.MON[i - 1] for i in range((m - 1) // 3 * 3 + 1, m + 1)]
        if not base:
            warn.append(f"{files.NAMES[k]} has only {b}: no month of {sources.YEAR} before it, so the change shows a dash.")
            continue
        warn.append(f"{files.NAMES[k]} is compared {a} vs {b}" + (" (monthly averages): " if len(base) > 1 else ": ")
                    + (f"{b} is complete." if len(cur) == 3 else "Q1 has no quarter of this year before it." if m == 3 else f"Q{(m - 1) // 3 + 1} has {len(q)} of 3 months ({', '.join(q)}) in this file."))
    now = sources.months()
    rest = [f"{files.NAMES[k]} stays on {now[k]}" for k in files.REQUIRED if k not in got]
    if rest and per:
        warn.append("Only the cards and plots of the shared " + ("file" if len(got) == 1 else "files") + " change. Not shared: " + "; ".join(rest) + ".")
    return {k: say(v) for k, v in per.items()}, warn


def cuts(tab):
    """Only the fiber cuts of the OFC register (its 'Non OFC' faults left out)."""
    head, rows, key = tab
    i = head.index(files.FLAG)
    return head, [r for r in rows if i < len(r) and str(r[i] or "").strip().upper() == "OFC"], key


# ------------------------------------------------------------------ backup / restore / verify
def backup(dst):
    for f in OUTPUTS:
        if (sources.BASE / f).exists():
            (dst / f).parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(sources.BASE / f, dst / f)


def restore(src):
    for f in OUTPUTS:
        if (src / f).exists():
            part = sources.BASE / (f + ".part")            # a copy that is cut off never leaves a half file behind
            shutil.copyfile(src / f, part)
            os.replace(part, sources.BASE / f)


def verify(kinds):
    """[(what, value, fine?)]: every output is on the month of its own file, and the loaded rows equal the rows in the files."""
    from dashboard.models import CentralCase, Complaint, OfcBreak, Snapshot
    from standing.kpis.models import SiteKPIMonthly
    mon = {k: sources.month_no(k) for k in sources.KINDS}
    J = lambda f: json.loads((sources.BASE / f).read_text(encoding="utf-8"))  # noqa: E731
    JS = lambda f, v: json.loads((sources.BASE / f).read_text(encoding="utf-8").split(f"window.{v} = ", 1)[1].rstrip().rstrip(";"))  # noqa: E731
    empty = [f for f in OUTPUTS if (sources.BASE / f).exists() and not (sources.BASE / f).stat().st_size]
    if empty:
        return [("Empty files", ", ".join(empty), False)]
    out = []
    if set(files.WEEKLY) & set(kinds):
        a = J(f"{X}/alarms.json")
        out.append(("Critical Alarms", f"Week {a['week']}, {len(a['alarms']):,} alarms", a["files"] == [sources.path(k).name for k in files.WEEKLY] and bool(a["alarms"])))
        if set(kinds) <= set(files.WEEKLY):
            return out                               # nothing else was built
    src, gp = grid_in_use()
    gm = sources.months()["grid"]
    out += [("Grid Performance", f"{src}, {gp}", src == sources.path("grid").name and gp == gm),
            ("YoY Impact", J(f"{G}/multiyear.json")["labels"][-1], J(f"{G}/multiyear.json")["labels"][-1] == gm),
            ("Complaints map", J(f"{G}/complaints_map.json")["month"], J(f"{G}/complaints_map.json")["month"] == gm)]
    lte = JS(f"{X}/js/lte_data.js", "LTE_DATA")["month"]
    out.append(("360 Peer & Cluster", lte, lte == f"{sources.compare(mon['grid'])[3]}-{sources.YEAR % 100}"))
    cross = J(f"{X}/cross.json")
    for name, s, k in (("Cross Analysis, complaints", cross["complaints"]["monthly_all"], "complaints"), ("Cross Analysis, fiber cuts", cross["ofc"]["monthly"], "ofc")):
        out.append((name, f"Jan-{sources.MON[len(s) - 1]}, last {s[-1]:,}", len(s) == mon[k] and s[-1] > 0))
    snap = Snapshot.objects.get(key="dashboard").payload
    snap = json.loads(snap) if isinstance(snap, str) else snap
    for name, lab, k in (("Complaints & Fiber, complaints", snap["complaints"]["cx"]["labels"][-1], "complaints"), ("Complaints & Fiber, fiber cuts", snap["complaints"]["ofc"]["labels"][-1], "ofc")):
        out.append((name, lab, lab == sources.MON[mon[k] - 1]))
    av = snap["drivers"]["net"]["avail26"]
    last = max(i for i, v in enumerate(av) if v is not None) + 1
    out.append(("Complaints & Fiber, availability", sources.MON[last - 1], last == mon["grid"]))
    n = len(files.read("complaints", sources.path("complaints"))[files.RCTO_TABS[0]][1])
    out.append(("Complaint rows, file and database", f"{n:,} and {Complaint.objects.count():,}", n == Complaint.objects.count() == CentralCase.objects.filter(dataset="CPM").count()))
    reg = sum(v for k, v in files.months(files.read("ofc", sources.path("ofc"))["Data"]).items() if k and k[0] == sources.YEAR)
    db = OfcBreak.objects.filter(year=sources.YEAR).count()
    out.append((f"OFC rows {sources.YEAR}, file and database", f"{reg:,} and {db:,}", reg == db))
    if "grid" in kinds and gm == sources.latest()["months"]["grid"]:
        last = SiteKPIMonthly.objects.order_by("-month").values_list("month", flat=True).first()
        out.append(("Standing Database", f"{last:%b-%y}", (last.year, last.month) == (sources.YEAR, mon["grid"])))
    return out


# ------------------------------------------------------------------ the run
class Lock:
    """One update at a time; the system releases the lock by itself if the process dies."""

    def __enter__(self):
        INBOX.mkdir(exist_ok=True)
        self.fh = open(INBOX / ".lock", "a+")
        try:
            if os.name == "nt":
                import msvcrt
                self.fh.seek(0)
                msvcrt.locking(self.fh.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(self.fh, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            self.fh.close()
            raise BadFile("Another update is running. Wait until it ends.") from None
        return self

    def __exit__(self, *a):
        self.fh.close()


def keep_awake():
    """Windows: the computer does not go to sleep by itself while an update runs."""
    if os.name == "nt":
        import ctypes
        ctypes.windll.kernel32.SetThreadExecutionState(0x80000001)      # until this program ends


def recover(say):
    """An update that was cut off (computer switched off, window closed) left its mark: put the data of before that update back first."""
    mark = INBOX / "unfinished"
    if not mark.exists():
        return
    bak = INBOX / "backup" / mark.read_text(encoding="utf-8").strip()
    say("The update before this one was cut off. Putting its previous data back first.")
    restore(bak)
    (bak / "back").mkdir(exist_ok=True)
    if not run_steps([s for s in steps(sources.KINDS) if s[0] in DB_STEPS and (bak / f"{s[0]}.log").exists()], bak / "back", say)[0]:
        raise BadFile(f"The database could not be put back. Logs: {bak / 'back'}")
    mark.unlink()


def busy():
    """True while an update runs (in any program): the lock is taken."""
    try:
        with Lock():
            return False
    except BadFile:
        return True


def update(paths, say, check_only=False, rebuild=()):
    """Update from the shared files; no files: back from a test to the newest data. rebuild = kinds whose dashboards are built again
    from the files in use (after a code change). True when every output is on the month of its file."""
    order = lambda lab: sources.MON.index(lab[:3])  # noqa: E731
    with Lock():
        keep_awake()
        if not check_only:
            recover(say)
        now, newest = sources.state(), sources.latest()
        shown = sources.months()
        if paths:
            say("1/4  Checking the files")
            got = collect(paths)
            per, warn = check(got)
        elif rebuild:
            say("1/4  Rebuilding from the files in use")
            got, per, warn = {}, {}, []
        elif sources.testing():
            say("1/4  Leaving the test")
            got, warn = {}, []
            per = {k: v for k, v in newest["months"].items() if v != shown[k] or newest["files"][k] != now["files"][k]}
        else:
            raise BadFile(f"The dashboards are already on the newest data ({sources.period()}).")
        test = {k for k in got if k in per and order(per[k]) < order(newest["months"][k])}
        for k, p in got.items():
            say(f"  {files.NAMES[k]}: {p.name}" + (f", up to {per[k]}" if k in per else "")
                + (f" (TEST on an older month; the {newest['months'][k]} file is kept)" if k in test else f" (now on {shown[k]})" if k in per and per[k] != shown[k] else ""))
        for w in warn:
            say(f"  NOTE  {w}")
        if check_only:
            say("Files are fine. Nothing was changed.")
            return True

        stamp = f"{dt.datetime.now():%Y%m%d-%H%M%S-%f}"
        bak = INBOX / "backup" / stamp
        bak.mkdir(parents=True)
        say("2/4  Backup of the current data, then merging the shared files")
        backup(bak)
        (INBOX / "unfinished").write_text(stamp, encoding="utf-8")      # stays there only when this run is cut off
        made, started = [], set()
        try:
            use = {"files": dict(now["files"]), "months": dict(shown)}
            keep = {"files": dict(newest["files"]), "months": dict(newest["months"])}
            if not paths and not rebuild:
                use = {k: dict(v) for k, v in keep.items()}
            for k in got:
                name, notes = files.install(k, got[k], per.get(k, sources.period()), k in test)
                made.append(sources.DATA / name)
                for st in (use,) if k in test else (use, keep):
                    st["files"][k] = name
                    if k in per:
                        st["months"][k] = per[k]
                for n in notes:
                    say(f"  {n}")
            if not rebuild:
                sources.save({"period": max(use["months"].values(), key=order), "months": use["months"], "files": use["files"], **({"latest": keep} if keep != use else {})})
            say("3/4  Rebuilding the dashboards the files feed (a few minutes; with a Grid workbook up to 10)")
            kinds = set(got) | set(per) | set(rebuild)
            todo = [s for s in steps(kinds) if paths or s[0] != "standing"]     # only a new workbook changes the Standing Database
            ok, _, started = run_steps(todo, bak, say)
            if ok:
                say("4/4  Checking the result")
                res = verify(kinds)
                for a, b, fine in res:
                    say(f"  {'ok   ' if fine else 'WRONG'}  {a}: {b}")
                ok = all(r[2] for r in res)
        except (Exception, KeyboardInterrupt) as e:  # noqa: BLE001 - anything that goes wrong puts the old data back
            say(f"  FAILED {e}")
            ok = False
            started |= {s for s in DB_STEPS if (bak / f"{s}.log").exists()}
        if not ok:
            say("Putting the previous data back")
            restore(bak)
            again = [s for s in steps(sources.KINDS) if s[0] in started and s[0] in DB_STEPS]
            (bak / "back").mkdir(exist_ok=True)      # own folder: the log of the failed step stays readable
            back = run_steps(again, bak / "back", say)[0] if again else True
            for f in made:                          # only the copies this run made
                f.unlink(missing_ok=True)
            if back:
                (INBOX / "unfinished").unlink(missing_ok=True)
            say(f"The update was NOT done. The dashboards are as they were before ({on()})." if back else
                f"The update was NOT done and the database could not be put back. Run: python manage.py load_integrated   (logs: {bak})")
            return False
        used = {f for s in (sources.state(), sources.latest()) for f in s["files"].values()}
        for f in {f for f in now["files"].values() if " test" in f and f not in used}:      # copies made for an earlier test
            (sources.DATA / f).unlink(missing_ok=True)
        (INBOX / "unfinished").unlink(missing_ok=True)
        say(f"DONE. {on()}.")
        if sources.testing():
            say("This is a test. Back to the newest data: the button on the update page, or  python manage.py monthly_update --back")
        return True


def on(st=None):
    """'Complaints: Nov-26, fiber cuts: Aug-26, Grid KPIs: Nov-26, Huawei alarms: Week 51'"""
    m = (st or {}).get("months") or sources.months()
    return ", ".join(f"{t}: {m[k]}" for k, t in (("complaints", "Complaints"), ("ofc", "fiber cuts"), ("grid", "Grid KPIs"))) + (f", Huawei alarms: {w}" if (w := week()) else "")


def week():
    """'Week 51': the week the Critical Alarms page shows."""
    f = sources.BASE / X / "alarms.json"
    return f"Week {json.loads(f.read_text(encoding='utf-8'))['week']}" if f.exists() else ""


def live(say):
    """Loads the current month into the live database (DEPLOY_DATABASE_URL). The JSON files go live with git."""
    url = os.environ.get("DEPLOY_DATABASE_URL")
    if not url:
        raise BadFile("DEPLOY_DATABASE_URL is not in .env: the live database is not known.")
    if sources.testing():
        raise BadFile(f"The dashboards are on a test ({on()}). Go back to the newest data first:  python manage.py monthly_update --back")
    with Lock():
        d = INBOX / "backup" / f"{dt.datetime.now():%Y%m%d-%H%M%S}-live"
        d.mkdir(parents=True)
        say(f"Loading into the LIVE database: {on()}")
        todo = [s for s in steps(sources.KINDS) if s[0] in DB_STEPS]
        ok = run_steps([(*s[:3], [] if s[0] == "rcto" else ["rcto"]) for s in todo], d, say, {"DATABASE_URL": url})[0]
        say("Live database is updated." if ok else "Live database was NOT fully updated; see the message above and run it again.")
        return ok
