import datetime as dt
import json
import os
import tempfile
import time
from pathlib import Path
from unittest import mock

import openpyxl
from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase

from . import files, pipeline, sources, views
from .files import RCTO_TABS, BadFile


def book(path, tabs):
    wb = openpyxl.Workbook(write_only=True)
    for t, rows in tabs.items():
        ws = wb.create_sheet(t)
        for r in rows:
            ws.append(r)
    wb.save(path)
    return path


def complaints(path, rows, tabs=RCTO_TABS, head=("SN", "ACCEPTTIME", "City")):
    return book(path, {t: [head, *rows] for t in tabs})


def ofc(path, rows, sheet="Data", head=files.OFC_COLS):
    fill = ("OFC", "Central-1", "V", "FTTS", "1")
    return book(path, {sheet: [head, *[(*r, *fill[len(r) - 5:]) for r in rows]]})


NOV = [(1, "2026/10/05 01:00:00", "Lahore"), (2, "2026/11/05 01:00:00", "Multan")]
O_NOV = [("A-B", 2025, "November", dt.datetime(2025, 11, 2), 5), ("A-B", 2026, "October", dt.datetime(2026, 10, 2), 5),
         ("A-B", 2026, "November", dt.datetime(2026, 11, 2), 7)]


class Files(SimpleTestCase):
    def setUp(self):
        t = tempfile.TemporaryDirectory()
        self.addCleanup(t.cleanup)
        self.d = Path(t.name)
        self.data = self.d / "data"
        self.data.mkdir()
        self.state = {"period": "Nov-26", "files": {"complaints": "c.xlsx", "ofc": "o.xlsx", "grid": "g.xlsb"}}
        complaints(self.data / "c.xlsx", NOV)
        ofc(self.data / "o.xlsx", O_NOV)
        for m in (mock.patch.object(sources, "DATA", self.data), mock.patch.object(files, "DATA", self.data),
                  mock.patch.object(sources, "state", lambda: self.state), mock.patch.dict(files._current, clear=True)):
            m.start()
            self.addCleanup(m.stop)

    def check(self, c=None, o=None, grid=None):
        got = {}
        if c:
            got["complaints"] = complaints(self.d / "nc.xlsx", c)
        if o:
            got["ofc"] = ofc(self.d / "no.xlsx", o)
        if grid:
            got["grid"] = Path("g.xlsb")
        with mock.patch.object(files, "grid_period", return_value=grid):
            return pipeline.check(got)

    def test_kind_comes_from_the_sheets(self):
        self.assertEqual(files.kind_of(complaints(self.d / "x.xlsx", NOV)), "complaints")
        self.assertEqual(files.kind_of(ofc(self.d / "y.xlsx", O_NOV)), "ofc")
        self.assertIsNone(files.kind_of(book(self.d / "z.xlsx", {"Sheet1": [("a",)]})))
        with self.assertRaisesMessage(BadFile, "L-3 TAT"):
            files.kind_of(complaints(self.d / "w.xlsx", NOV, RCTO_TABS[:-1]))

    def test_ofc_file_is_found_by_its_columns_under_any_sheet_name(self):
        src = ofc(self.d / "s.xlsx", O_NOV, sheet="Sheet1")
        self.assertEqual(files.kind_of(src), "ofc")
        name, _ = files.install("ofc", src, "Nov-26")
        self.assertEqual(files.sheets(self.data / name), ["Data"])       # the loaders find it under one name
        with self.assertRaisesMessage(BadFile, "columns are missing in its first row: CMPak Event# / S#"):
            files.kind_of(ofc(self.d / "t.xlsx", O_NOV, sheet="Sheet1", head=files.OFC_COLS[:-1]))

    def test_older_month_leaves_out_what_comes_after_it(self):
        old = [("A-B", 2025, "November", dt.datetime(2025, 11, 2), 5), ("Z", 2026, "September", dt.datetime(2026, 9, 1), 5, "Non OFC"),
               ("Z", 2026, "September", dt.datetime(2026, 9, 1), 6), ("A-B", 2026, "October", dt.datetime(2026, 10, 2), 5)]
        ofc(self.data / "o.xlsx", old)
        name, notes = files.install("ofc", ofc(self.d / "n.xlsx", [("NEW", 2026, "September", dt.datetime(2026, 9, 3), 1)], "Sheet1"), "Sep-26", True)
        rows = files.read("ofc", self.data / name)["Data"][1]
        # 2025 stays, the Non OFC fault stays (the shared file has fiber cuts only), October is out
        self.assertEqual([(r[0], r[1], r[2]) for r in rows], [("A-B", 2025, "November"), ("Z", 2026, "September"), ("NEW", 2026, "September")])
        self.assertIn("fiber cuts only", " ".join(notes))
        self.assertTrue((self.data / "o.xlsx").exists())

    def test_one_file_stands_alone_and_the_notes_say_what_is_missing(self):
        per, notes = self.check(o=[("A", 2026, "August", dt.datetime(2026, 8, 1), 1)])
        text = " ".join(notes)
        self.assertEqual(per, {"ofc": "Aug-26"})
        for part in ("no 2025 rows", "no data for Jan-26", "compared Jul vs Aug", "Q3 has 2 of 3 months (Jul, Aug)",
                     "Customer complaints (Central-RCTO) stays on Nov-26; Grid Excellence KPI workbook stays on Nov-26"):
            self.assertIn(part, text)

    def test_every_file_keeps_its_own_month(self):
        per, notes = self.check(NOV, [("A", 2026, "October", dt.datetime(2026, 10, 1), 1)], "Sep-26")
        self.assertEqual(per, {"complaints": "Nov-26", "ofc": "Oct-26", "grid": "Sep-26"})
        text = " ".join(notes)
        for part in ("compared Oct vs Nov", "compared Q3 vs Oct", "compared Q2 vs Q3 (monthly averages): Q3 is complete"):
            self.assertIn(part, text)
        self.assertNotIn("Not shared", text)

    def test_the_new_month_can_come_file_by_file(self):
        self.assertEqual(self.check(o=[("A", 2026, "December", dt.datetime(2026, 12, 1), 1)])[0], {"ofc": "Dec-26"})

    def test_january_to_march_can_be_shown(self):
        for i, (mon, text) in enumerate((("January", "has only Jan"), ("February", "compared Jan vs Feb"), ("March", "compared Feb vs Mar")), 1):
            per, notes = self.check(o=[("A", 2026, mon, dt.datetime(2026, i, 1), 1)])
            self.assertEqual(per, {"ofc": f"{mon[:3]}-26"})
            self.assertIn(text, " ".join(notes))
        with self.assertRaisesMessage(BadFile, "oldest month"):
            self.check(grid="Jan-26")

    def test_new_month_only_is_added_to_the_old_months(self):
        # another column order, and one new column
        src = complaints(self.d / "n.xlsx", [("Sahiwal", 3, "2026/12/01 05:00:00", "x")], head=("City", "SN", "ACCEPTTIME", "Extra"))
        name, notes = files.install("complaints", src, "Dec-26")
        head, rows, _ = files.read("complaints", self.data / name)["CRR - NOMC"]
        self.assertEqual(head, ["City", "SN", "ACCEPTTIME", "Extra"])
        self.assertEqual([r[:2] for r in rows], [("Lahore", 1), ("Multan", 2), ("Sahiwal", 3)])
        self.assertIn("Oct-26, Nov-26 kept", notes[0])
        self.assertTrue((self.data / "c.xlsx").exists())

    def test_whole_year_file_replaces_its_months_without_doubles(self):
        src = complaints(self.d / "n.xlsx", [(1, "2026/10/05 01:00:00", "L"), (2, "2026/11/05 01:00:00", "M"), (3, "2026/12/05 01:00:00", "S")])
        name, notes = files.install("complaints", src, "Dec-26")
        self.assertEqual([r[0] for r in files.read("complaints", self.data / name)["CRR - NOMC"][1]], [1, 2, 3])
        self.assertEqual(notes, [])

    def test_ofc_keeps_the_same_month_of_last_year(self):
        name, _ = files.install("ofc", ofc(self.d / "n.xlsx", [("C-D", 2026, "November", dt.datetime(2026, 11, 9), 1)]), "Nov-26")
        rows = files.read("ofc", self.data / name)["Data"][1]
        self.assertEqual([(r[0], r[1], r[2]) for r in rows], [("A-B", 2025, "November"), ("A-B", 2026, "October"), ("C-D", 2026, "November")])

    def test_a_missing_column_is_refused(self):
        with self.assertRaisesMessage(BadFile, "City"):
            files.install("complaints", complaints(self.d / "n.xlsx", [(3, "2026/12/01 05:00:00")], head=("SN", "ACCEPTTIME")), "Dec-26")

    def test_a_skipped_month_and_a_new_year_are_refused(self):
        with self.assertRaisesMessage(BadFile, "another year needs a code change"):
            self.check([(3, "2027/01/01 05:00:00", "L")])
        self.state["period"] = "Oct-26"
        with self.assertRaisesMessage(BadFile, "Share Nov-26 first"):
            self.check([(3, "2026/12/01 05:00:00", "L")])

    def test_unknown_and_double_files_are_refused(self):
        c = complaints(self.d / "a.xlsx", NOV)
        with self.assertRaisesMessage(BadFile, "Its sheets are: Sheet1"):
            pipeline.collect([c, book(self.d / "z.xlsx", {"Sheet1": [("a",)]})])
        with self.assertRaisesMessage(BadFile, "Two files"):
            pipeline.collect([c, complaints(self.d / "a2.xlsx", NOV)])


class Compare(SimpleTestCase):
    def test_the_rule(self):
        name = lambda m: sources.compare(m)[2:]  # noqa: E731
        self.assertEqual([name(m) for m in range(4, 13)], [("Q1", "Apr"), ("Apr", "May"), ("Q1", "Q2"), ("Q2", "Jul"), ("Jul", "Aug"), ("Q2", "Q3"),
                                                           ("Q3", "Oct"), ("Oct", "Nov"), ("Q3", "Q4")])
        self.assertEqual(sources.compare(9)[:2], ([4, 5, 6], [7, 8, 9]))
        self.assertEqual(sources.compare(10)[:2], ([7, 8, 9], [10]))
        self.assertEqual(sources.mean_of([1, 2, 3, 6], [2, 3, 4]), 11 / 3)
        self.assertIsNone(sources.mean_of([1, None, 3], [1, 2, 3]))       # a missing month gives no comparison, not a wrong one


class Gaps(SimpleTestCase):
    def test_a_quarter_with_a_missing_month_has_no_change_value(self):
        from dashboard.metrics import _pct
        self.assertEqual([_pct(None, 5.0), _pct(5, None), _pct(5, 0), _pct(6, 5)], [None, None, None, 20.0])


ALL = ("complaints", "ofc", "grid", "ctr")


class Steps(SimpleTestCase):
    def test_a_file_runs_only_the_steps_that_read_it(self):
        name = lambda *k: [s[0] for s in pipeline.steps(k)]  # noqa: E731
        self.assertEqual(name("ctr"), ["ctr"])
        self.assertEqual(name("alarms"), ["alarms"])
        self.assertEqual(name("land"), ["alarms"])
        m = {"complaints": "Nov-26", "ofc": "Nov-26", "grid": "Nov-26"}
        with mock.patch.object(sources, "latest", lambda: {"months": m}), mock.patch.object(sources, "months", lambda: m):
            self.assertEqual(name("ofc"), ["rcto", "cross", "map"])
        with mock.patch.object(sources, "latest", lambda: {"months": m}):
            with mock.patch.object(sources, "months", lambda: {**m, "ofc": "Aug-26"}):     # test: the Grid page's map stays
                self.assertEqual(name("ofc"), ["rcto", "cross"])
            with mock.patch.object(sources, "months", lambda: {**m, "grid": "Aug-26"}):    # test: the history of every month stays
                self.assertNotIn("standing", name("grid"))

    def go(self, fail=()):
        order = []
        with mock.patch.object(pipeline, "run_one", side_effect=lambda n, *a: (order.append(n), n not in fail)[1]):
            return pipeline.run_steps(pipeline.steps(ALL), "", lambda t: None), order

    def test_every_step_runs_after_the_ones_it_needs(self):
        (ok, done, _), order = self.go()
        self.assertTrue(ok)
        self.assertEqual(len(done), 9)
        for name, _t, _c, needs in pipeline.steps(ALL):
            for n in needs:
                self.assertLess(order.index(n), order.index(name))

    def test_nothing_new_starts_after_a_failure(self):
        (ok, _, started), _ = self.go(("grid",))
        self.assertFalse(ok)
        self.assertEqual(started, {"grid"})


class Update(SimpleTestCase):
    """The bookkeeping of an update; the files and the build steps are stand-ins."""

    def setUp(self):
        t = tempfile.TemporaryDirectory()
        self.addCleanup(t.cleanup)
        self.base = Path(t.name)
        (self.base / "monthly_update").mkdir()
        self.file = self.base / "monthly_update" / "sources.json"
        self.file.write_text(json.dumps({"period": "Nov-26", "files": {k: f"{k}.xlsx" for k in ALL}}))
        for m in (mock.patch.object(sources, "BASE", self.base), mock.patch.object(sources, "FILE", self.file), mock.patch.object(sources, "DATA", self.base),
                  mock.patch.object(pipeline, "INBOX", self.base / "inbox"), mock.patch.object(pipeline, "verify", return_value=[]),
                  mock.patch.object(files, "install", side_effect=self.install)):
            m.start()
            self.addCleanup(m.stop)

    def install(self, kind, src, period, test=False):
        name = f"{kind} {period}{' test' if test else ''}.xlsx"
        (self.base / name).write_text("copy made by the update")
        return name, []

    def go(self, per, ok=True):
        self.log = []
        with mock.patch.object(pipeline, "collect", return_value={k: Path(k) for k in per}), mock.patch.object(pipeline, "check", return_value=(per, [])), \
                mock.patch.object(pipeline, "run_steps", return_value=(ok, set(), {"rcto"})):
            return pipeline.update(["x"] if per else [], self.log.append)

    def test_a_failed_build_puts_the_old_files_back(self):
        old = self.file.read_text()
        self.assertFalse(self.go({"ofc": "Dec-26"}, ok=False))
        self.assertEqual(self.file.read_text(), old)
        self.assertFalse((self.base / "ofc Dec-26.xlsx").exists())

    def test_only_the_shared_file_moves_and_back_restores_it(self):
        self.assertTrue(self.go({"ofc": "Aug-26"}))
        self.assertEqual(sources.months(), {"complaints": "Nov-26", "ofc": "Aug-26", "grid": "Nov-26"})
        self.assertEqual((sources.period(), sources.month_no("ofc"), sources.testing()), ("Nov-26", 8, True))
        self.assertTrue(self.go({"complaints": "Sep-26"}))                # a second test keeps the first one
        self.assertEqual(sources.months(), {"complaints": "Sep-26", "ofc": "Aug-26", "grid": "Nov-26"})
        self.assertTrue(self.go({}))
        self.assertEqual(sources.months(), {k: "Nov-26" for k in sources.KINDS})
        self.assertFalse(sources.testing())
        self.assertFalse(list(self.base.glob("*test*")))                  # the test copies are gone

    def test_an_update_that_was_cut_off_is_put_back_by_the_next_one(self):
        old = self.file.read_text()
        with mock.patch.object(pipeline, "restore", side_effect=KeyboardInterrupt), self.assertRaises(KeyboardInterrupt):
            self.go({"ofc": "Aug-26"}, ok=False)                         # dies before the old data is back
        self.assertNotEqual(self.file.read_text(), old)
        self.assertTrue((self.base / "inbox" / "unfinished").exists())
        self.assertTrue(self.go({"complaints": "Sep-26"}))
        self.assertIn("cut off", " ".join(self.log))
        self.assertEqual(sources.months(), {"complaints": "Sep-26", "ofc": "Nov-26", "grid": "Nov-26"})
        self.assertFalse((self.base / "inbox" / "unfinished").exists())

    def test_rebuild_keeps_files_and_months(self):
        old = self.file.read_text()
        with mock.patch.object(pipeline, "run_steps", return_value=(True, set(), set())) as run:
            self.assertTrue(pipeline.update([], lambda t: None, rebuild=["ofc"]))
        self.assertEqual([s[0] for s in run.call_args[0][0]], ["rcto", "cross", "map"])
        self.assertEqual(self.file.read_text(), old)

    def test_a_new_month_of_one_file_is_no_test(self):
        self.assertTrue(self.go({"ofc": "Dec-26"}))
        self.assertEqual((sources.period(), sources.months()["grid"], sources.testing()), ("Dec-26", "Nov-26", False))


class Weekly(SimpleTestCase):
    def test_the_huawei_files_are_recognised_and_keep_their_name(self):
        with tempfile.TemporaryDirectory() as t, mock.patch.object(files, "DATA", Path(t) / "data"):
            (Path(t) / "data").mkdir()
            for kind, name, tabs in (("alarms", "Alarms_Week_52_2026.xlsx", {"Sheet1": ["New/Repeat", "Alarm ID", "Category"]}),
                                     ("land", "Land_Week_52_2026.xlsx", {"PL": ["Grid ID"], "TNL": ["Grid ID"]})):
                p = Path(t) / name
                files.write({s: (h, []) for s, h in tabs.items()}, p)
                self.assertEqual(files.kind_of(p), kind)
                self.assertEqual(files.install(kind, p, "Nov-26")[0], name)
        from cross_analysis.tools.build_alarms import week_of
        self.assertEqual(week_of("Alarms_Week_52_2026.xlsx"), (2026, 52))
        self.assertEqual(week_of("alarms week 7 20261221-101010.xlsx"), (2026, 7))
        self.assertEqual(week_of("alarms.xlsx", dt.datetime(2026, 12, 16)), (2026, 51))


class Page(TestCase):
    def test_the_time_of_an_update_counts_from_its_start(self):
        log = Path("uploads/20261221-124117/update.log")
        self.assertEqual(views.start(log), dt.datetime(2026, 12, 21, 12, 41, 17).timestamp())

    def test_only_staff_can_open_it(self):
        U = get_user_model()
        self.assertEqual(self.client.get("/update/").status_code, 302)
        self.client.force_login(U.objects.create_user("u", password="x"))
        self.assertEqual(self.client.get("/update/").status_code, 404)
        self.assertNotContains(self.client.get("/"), 'href="/update/"')
        self.client.force_login(U.objects.create_user("s", password="x", is_staff=True))
        with mock.patch.object(sources, "path", return_value=Path(__file__)):
            self.assertContains(self.client.get("/update/"), sources.period())
            self.assertContains(self.client.get("/"), 'href="/update/"')          # the button on the home page
            self.assertEqual(self.client.post("/update/").status_code, 400)
            with tempfile.TemporaryDirectory() as t, mock.patch.object(pipeline, "INBOX", Path(t)):
                state = lambda: self.client.get("/update/status/").json()["state"]  # noqa: E731
                self.assertEqual(state(), "idle")
                log = Path(t) / "uploads" / "1" / "update.log"           # the log on the disk, so a restarted server still knows
                log.parent.mkdir(parents=True)
                for text, want in (("1/4  Checking", "running"), ("DONE. x", "done"), ("CommandError: x", "failed"), ("The update was NOT done.", "failed")):
                    log.write_text(text)
                    self.assertEqual(state(), want)
                log.write_text("1/4  Checking")
                os.utime(log, (time.time() - 60,) * 2)
                self.assertEqual(state(), "failed")                        # stopped half way: no lock, no last line
                with pipeline.Lock():
                    self.assertEqual(state(), "running")
            with mock.patch.dict("os.environ", {"VERCEL": "1"}):
                self.assertEqual(self.client.get("/update/").status_code, 404)
                self.assertNotContains(self.client.get("/"), 'href="/update/"')
