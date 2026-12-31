"""End-to-end tests: synthetic Tracker workbook -> import -> analytics -> API -> scope."""
import json
import tempfile
from datetime import date
from pathlib import Path

from django.contrib.auth.models import User
from django.core.cache import cache
from django.test import TestCase
from openpyxl import Workbook

from standing.core.models import Grid, SubRegion, UserScope
from standing.ingestion.models import ImportBatch
from standing.ingestion.readers import month_from_header, to_date
from standing.ingestion.runner import run_batch
from standing.kpis.models import SiteKPIMonthly
from standing.network.models import Site
from standing.opex.models import FuelCPMonthly, FuelCPSummary
from standing.ops.models import Issue

HEADER = ["Site", "Classification", "Revenue Group", "Region", "Sub-Region", "Grid", "DG Status", "BB Type", "HUB / Single",
          "City", "District", "Terrain", date(2026, 10, 1), date(2026, 11, 1), "Oct-26 LS", "Nov-26 LS", date(2026, 11, 1)]
GROUP_ROW = [None] * 12 + ["Cell Avail%/d", "Cell Avail%/d", "Load Shedding/d", "Load Shedding/d", "Revenue*30/mo"]
SITES = [
    [101, "Gold", "PGS", "Central-A", "Central-1", "C1001", "Operational DG", "Li-ion BB", "Single", "Lahore", "Lahore", "Urban", 99.5, 99.0, 3.0, 2.0, 900000],
    [102, "Silver", "SB", "Central-A", "Central-1", "C1001", None, "Li-ion BB", "Core Location", "Lahore", "Lahore", "Urban", 90.0, 94.0, 5.0, 4.0, 400000],
    [103, "P+", "Platinum+", "Central-B", "Central-4", "C4001", None, "AGM", "Single", "Okara", "Okara", "Rural", 97.0, 97.5, 1.0, 1.0, 1600000],
]


def make_workbook(path, sites=SITES):
    wb = Workbook()
    ws = wb.active
    ws.title = "Tracker"
    ws.append(GROUP_ROW)
    ws.append([])
    ws.append(HEADER)
    for r in sites:
        ws.append(r)
    v = wb.create_sheet("VSWR")
    v.append(["Site", "Ne name", "Device Name", "Alarm title", "SubRegion", "Grid", "Occurrence Notify Time (NT)", "Aging", "Status", "Issue Category", "Detailed RCA", "Action Plan", "Timeline"])
    v.append([101, "LHR101", None, "VSWR abnormal", "Central-1", "C1001", "2026-11-22 04:34:15", 3, "Pending", None, None, None, None])
    v.append([103, "OKR103", None, "VSWR abnormal", "Central-4", "C4001", "2026-11-20 10:00:00", 5, "Resolved", None, None, None, None])
    e = wb.create_sheet("E-Band Availability")
    e.append(["Link Name", "Sites", "SubRegion", "Grid", "Outage", "Link Availability", "Remarks <99%", "FOPs Remarks", "Wayout/Timeline"])
    e.append(["101-102_MW_P", 101, "Central-1", "C1001", 269.2, 0.973, "Degraded", None, None])
    e.append(["103-101_MW_P", 103, "Central-4", "C4001", 0, 1, None, None, None])
    wb.save(path)


class ReaderTests(TestCase):
    def test_month_headers(self):
        self.assertEqual(month_from_header(46327.0), (date(2026, 11, 1), ""))
        self.assertEqual(month_from_header("June-25 LS"), (date(2025, 6, 1), "LS"))
        self.assertEqual(month_from_header("Oct-26 BTSA (For DG Sites)")[1], "BTSA (For DG Sites)")
        self.assertEqual(month_from_header("YTD-25 Voice (Jan-Nov)"), (None, ""))
        self.assertEqual(to_date(38107.0), date(2004, 4, 30))


class ImportAndApiTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.path = Path(cls.tmp.name) / "book.xlsx"
        make_workbook(cls.path)
        batch = ImportBatch.objects.create(file_name="book.xlsx")
        cls.batch = run_batch(batch.pk, path=str(cls.path))
        cls.admin = User.objects.create_superuser("admin", "a@example.com", "pw-123456!")

    def setUp(self):
        cache.clear()
        self.client.force_login(self.admin)

    def test_import_counts(self):
        self.assertEqual(self.batch.status, ImportBatch.SUCCESS, self.batch.log)
        self.assertEqual(Site.objects.count(), 3)
        self.assertEqual(SiteKPIMonthly.objects.filter(kpi__code="cell_avail").count(), 6)
        self.assertEqual(SiteKPIMonthly.objects.filter(kpi__code="ls_hours", month=date(2026, 11, 1)).count(), 3)
        s = Site.objects.get(site_id=102)
        self.assertEqual(s.grid.code, "C1001")
        self.assertEqual(s.grid.sub_region.name, "Central-1")
        self.assertEqual(Issue.objects.filter(issue_type="vswr").count(), 2)
        self.assertFalse(Issue.objects.get(issue_type="vswr", site_code=103).is_open)
        eband = {i.reference: i for i in Issue.objects.filter(issue_type="eband")}
        self.assertTrue(eband["101-102_MW_P"].is_open)
        self.assertFalse(eband["103-101_MW_P"].is_open)
        self.assertEqual(eband["103-101_MW_P"].status, "Healthy")

    def test_reimport_is_idempotent_and_deactivates_missing(self):
        path = Path(self.tmp.name) / "book2.xlsx"
        make_workbook(path, SITES[:2])
        b = run_batch(ImportBatch.objects.create(file_name="book2.xlsx").pk, path=str(path))
        self.assertEqual(b.status, ImportBatch.SUCCESS, b.log)
        self.assertEqual(SiteKPIMonthly.objects.filter(kpi__code="cell_avail").count(), 4)
        self.assertFalse(Site.objects.get(site_id=103).is_active)
        self.assertEqual(Issue.objects.count(), 4)

    def test_dashboard_values(self):
        d = self.client.get("/standing/api/dashboard/").json()
        self.assertEqual(d["summary"]["sites"], 3)
        self.assertEqual(d["summary"]["core_locations"], 1)
        cell = next(k for k in d["kpis"] if k["code"] == "cell_avail")
        self.assertEqual(cell["latest"], "2026-11-01")
        self.assertAlmostEqual(cell["groups"]["All"]["last_month"], (99.0 + 94.0 + 97.5) / 3)
        self.assertAlmostEqual(cell["groups"]["All"]["ytd"], (99.5 + 99.0 + 90 + 94 + 97 + 97.5) / 6)
        self.assertAlmostEqual(cell["groups"]["SB"]["last_month"], 94.0)
        # SB site 102 is below 95 both months -> chronic only with 3 months, so 0 here
        self.assertEqual(d["summary"]["chronic"], 0)

    def test_revenue_bands_seeded_and_exposed(self):
        from standing.kpis.services import kpi_catalog
        rev = next(k for k in kpi_catalog() if k["code"] == "revenue")
        self.assertEqual([b["label"] for b in rev["bands"]], ["P+", "Platinum", "Gold", "Silver", "Bronze", "LRS"])
        by = {b["label"]: (b["min"], b["max"]) for b in rev["bands"]}
        self.assertEqual(by["P+"], (1_500_000, None))
        self.assertEqual(by["Gold"], (650_000, 1_000_000))
        self.assertEqual(by["LRS"], (None, 200_000))

    def test_classification_groups_put_lrs_under_sb(self):
        Site.objects.filter(site_id=102).update(classification="LRS")
        d = self.client.get("/standing/api/dashboard/").json()
        cls = next(b for b in d["breakdowns"] if b["field"] == "classification")
        groups = {g["name"]: g for g in cls["groups"]}
        self.assertEqual([i["value"] for i in groups["SB"]["items"]], ["Silver", "Bronze", "LRS"])
        self.assertEqual([i["value"] for i in groups["PGS"]["items"]], ["P+", "Platinum", "Gold", "Strategic"])
        self.assertEqual(groups["SB"]["total"], 1)
        self.assertEqual(groups["PGS"]["total"], 2)
        self.assertEqual(self.client.get("/standing/api/sites/?classification=Silver,Bronze,LRS").json()["count"], 1)

    def test_dashboard_filter(self):
        d = self.client.get("/standing/api/dashboard/?sub_region=Central-4").json()
        self.assertEqual(d["summary"]["sites"], 1)

    def test_sites_list_sort_and_csv(self):
        d = self.client.get("/standing/api/sites/?sort=-k_cell_avail").json()
        self.assertEqual([r["site_id"] for r in d["results"]], [101, 103, 102])
        d = self.client.get("/standing/api/sites/?q=Okara").json()
        self.assertEqual(d["count"], 1)
        d = self.client.get("/standing/api/sites/?dg_status=__blank__").json()
        self.assertEqual(d["count"], 2)
        r = self.client.get("/standing/api/sites/?format=csv")
        body = b"".join(r.streaming_content).decode("utf-8")
        self.assertIn("site_id", body.splitlines()[0])
        self.assertEqual(len(body.strip().splitlines()), 4)

    def test_site_detail_and_grids(self):
        d = self.client.get("/standing/api/sites/102/").json()
        self.assertEqual(d["revenue_group"], "SB")
        self.assertTrue(any(k["code"] == "cell_avail" for k in d["kpis"]))
        g = self.client.get("/standing/api/grids/").json()
        # C4001 = 97.5 vs C1001 = (99 + 94) / 2 = 96.5
        self.assertEqual([r["grid"] for r in g["results"]], ["C4001", "C1001"])
        self.assertAlmostEqual(g["results"][1]["kpis"]["cell_avail"], 96.5)
        self.assertEqual(self.client.get("/standing/api/sites/999/").status_code, 404)

    def test_fuel_cp_api_and_page(self):
        period = date(2026, 11, 1)
        FuelCPSummary.objects.create(
            period=period, area="NWD", segment="combined",
            fuel_ltrs_site=180, fuel_ltrs_site_post=175, fuel_ltrs_site_delta_pct=0.028,
        )
        FuelCPSummary.objects.create(
            period=period, area="Central-1", segment="combined",
            fuel_ltrs_site=20, fuel_ltrs_site_post=19, fuel_ltrs_site_delta_pct=0.052,
        )
        for month in range(1, 12):
            FuelCPMonthly.objects.create(
                month=date(2026, month, 1), area="Central-1", segment="combined",
                fuel_ltrs_site=month * 2,
                cp_units_kwh_site=month * 3,
                fuel_pkr_site=month * 4,
                cp_units_pkr_site=month * 5,
            )
        FuelCPMonthly.objects.create(
            month=date(2025, 11, 1), area="Central-1", segment="combined",
            fuel_ltrs_site=11, cp_units_kwh_site=22, fuel_pkr_site=33, cp_units_pkr_site=44,
        )
        response = self.client.get("/cross/api/fuel-cp/?area=Central-1&metric=fuel_ltrs_site")
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["selected_area"], "Central-1")
        self.assertEqual(payload["summary"][0]["metrics"]["fuel_ltrs_site"]["delta_pct"], 5.2)
        self.assertEqual(payload["trend"][-2:], [
            {"month": "2026-10-01", "value": 20.0},
            {"month": "2026-11-01", "value": 22.0},
        ])
        self.assertEqual(len(payload["trends"]["fuel_ltrs_site"]), 11)
        self.assertEqual(payload["trends"]["fuel_ltrs_site"][0], {"month": "2026-01-01", "value": 2.0})
        self.assertEqual(payload["trends"]["cp_units_kwh_site"][-1], {"month": "2026-11-01", "value": 33.0})
        self.assertEqual(payload["trends"]["fuel_pkr_site"][-1]["value"], 44.0)
        self.assertEqual(payload["trends"]["cp_units_pkr_site"][-1]["value"], 55.0)
        self.assertAlmostEqual(payload["impacts"]["fuel_ltrs_site"]["yoy_pct"], 100.0)
        self.assertAlmostEqual(payload["impacts"]["fuel_ltrs_site"]["mom_pct"], 10.0)
        self.assertAlmostEqual(payload["impacts"]["cp_units_pkr_site"]["yoy_pct"], 25.0)
        self.assertAlmostEqual(payload["impacts"]["cp_units_pkr_site"]["mom_pct"], 10.0)
        self.assertEqual(self.client.get("/cross/api/fuel-cp/?area=NWD").json()["trend"], [])
        fuel_page = self.client.get("/cross/fuel-cp/")
        self.assertEqual(fuel_page.status_code, 302)
        self.assertEqual(fuel_page["Location"], "/cross/#fuel-cp")
        traffic_page = self.client.get("/cross/traffic-revenue/")
        self.assertEqual(traffic_page.status_code, 302)
        self.assertEqual(traffic_page["Location"], "/cross/#traffic-revenue")
        cross_page = self.client.get("/cross/")
        self.assertContains(cross_page, 'id="fuel-cp-template"')
        self.assertContains(cross_page, 'id="fuelAreaChart"')
        self.assertContains(cross_page, 'id="cpAreaChart"')
        self.assertContains(cross_page, 'id="trend-cp_units_pkr_site"')
        self.assertContains(cross_page, 'id="metricSelect"')
        self.assertContains(cross_page, "All metrics")
        self.assertContains(cross_page, "liter/site")
        self.assertContains(cross_page, "(NOV-26)")
        self.assertContains(cross_page, "Pre vs Post Jan–Nov Impact (%)")
        self.assertNotContains(cross_page, 'id="periodLabel"')
        self.assertNotContains(cross_page, "WORKBOOK ·")
        self.assertContains(cross_page, "Fuel consumption by sub-region")
        self.assertContains(cross_page, "CP consumption by sub-region")
        self.assertContains(cross_page, "cross_analysis/js/trev_tab.js")
        self.assertContains(cross_page, "cross/data/peer360.js")

    def test_peer360_data_is_served_from_the_protected_data_route(self):
        response = self.client.get("/cross/data/peer360.js")
        self.assertEqual(response.status_code, 200)
        prefix = b"window.PEER_DATA = "
        self.assertTrue(response.content.startswith(prefix))
        payload = json.loads(response.content[len(prefix):].rstrip(b";\r\n"))
        self.assertEqual(payload["month"], "Nov-26")
        self.assertTrue(payload["sites"])

    def test_fuel_cp_api_respects_user_scope(self):
        period = date(2026, 11, 1)
        FuelCPSummary.objects.create(period=period, area="NWD", segment="combined", fuel_ltrs_site=180)
        FuelCPSummary.objects.create(period=period, area="Central-1", segment="combined", fuel_ltrs_site=20)
        FuelCPMonthly.objects.create(month=period, area="NWD", segment="combined", fuel_ltrs_site=180)
        FuelCPMonthly.objects.create(month=period, area="Central-1", segment="combined", fuel_ltrs_site=20)
        viewer = User.objects.create_user("scoped-viewer", password="pw-123456!")
        sub_region = SubRegion.objects.get(name="Central-1")
        scope = UserScope.objects.create(user=viewer)
        scope.sub_regions.add(sub_region)
        self.client.force_login(viewer)

        payload = self.client.get("/cross/api/fuel-cp/").json()
        self.assertEqual(payload["areas"], ["Central-1"])
        self.assertEqual(payload["summary"][0]["area"], "Central-1")
        self.assertNotIn("NWD", payload["areas"])

        scope.grids.add(Grid.objects.get(code="C1001"))
        response = self.client.get("/cross/api/fuel-cp/")
        self.assertEqual(response.status_code, 403)

    def test_pages_render(self):
        for url in ["/standing/", "/standing/sites/", "/standing/sites/101/", "/standing/grids/", "/cross/"]:
            self.assertEqual(self.client.get(url).status_code, 200, url)
        cross_page = self.client.get("/cross/")
        self.assertContains(cross_page, "cross_analysis/js/fuel_cp.js")
        self.assertContains(cross_page, "cross_analysis/js/lte_perf.js")
        self.assertContains(cross_page, "peer_lte")
        standing_page = self.client.get("/standing/")
        self.assertContains(standing_page, "<title>Central Database · Standed Database</title>", html=False)
        self.assertNotContains(standing_page, "Standard Database")
        self.assertNotContains(standing_page, "Fuel &amp; CP")
        self.assertContains(self.client.get("/"), "Standard Database")
        # the upload page was retired; data is loaded with `manage.py import_standing`
        self.assertEqual(self.client.get("/standing/imports/").status_code, 404)
        self.assertEqual(self.client.get("/standing/api/imports/").status_code, 404)
        # the Operational issues page and its API were removed
        self.assertEqual(self.client.get("/standing/issues/").status_code, 404)
        self.assertEqual(self.client.get("/standing/api/issues/").status_code, 404)

    def test_login_required(self):
        self.client.logout()
        self.assertEqual(self.client.get("/standing/api/dashboard/").status_code, 302)
        r = self.client.get("/standing/grids/")
        self.assertEqual(r.status_code, 302)
        self.assertTrue(r["Location"].startswith("/login/?next="), r["Location"])
        self.assertEqual(self.client.get("/cross/api/fuel-cp/").status_code, 302)
        self.assertEqual(self.client.get("/cross/fuel-cp/").status_code, 302)
        self.assertEqual(self.client.get("/login/").status_code, 200)
        # the old Standed Database sign-in link opens the site-wide sign-in page
        self.assertEqual(self.client.get("/standing/login/?next=/standing/grids/")["Location"], "/login/?next=/standing/grids/")

    def test_site_wide_login(self):
        """Every page, the landing page too, sends a signed-out visitor to /login/ and back after sign-in."""
        self.client.logout()
        self.assertEqual(self.client.get("/")["Location"], "/login/")   # the site address opens the sign-in page
        login = self.client.get("/login/")
        self.assertContains(login, 'name="username"')
        self.assertContains(login, "web/img/landing-tower")     # the tower sign-in page
        self.assertContains(login, "Welcome back")
        for url in ["/dashboards/complaints/", "/grid/report/", "/cross/", "/cross/fuel-cp/", "/chat/", "/standing/"]:
            r = self.client.get(url)
            self.assertEqual(r.status_code, 302, url)
            self.assertEqual(r["Location"], "/login/?next=" + url, url)

    def test_site_data_needs_login(self):
        """Site-level data files are served to signed-in users only and never sit in the public static folder."""
        from django.contrib.staticfiles import finders
        for name in ["geo3d_data", "lte_data", "lte_q3"]:
            url = f"/cross/data/{name}.js"
            self.assertEqual(self.client.get(url).status_code, 200, url)
            self.assertIsNone(finders.find(f"cross_analysis/js/{name}.js"), name)
        self.assertIsNone(finders.find("cross_analysis/js/spatial_dashboard_data.js"))
        self.assertEqual(self.client.get("/cross/data/tracker.js").status_code, 404)
        self.assertEqual(self.client.get("/standing/")["Cache-Control"], "private, no-store")
        self.client.logout()
        self.assertEqual(self.client.get("/cross/data/geo3d_data.js").status_code, 302)
        # the ElevenLabs voice webhooks check their own secret and are not sent to the sign-in page
        self.assertNotEqual(self.client.get("/chat/voice/health/").status_code, 302)
        User.objects.create_user("someone", password="pw-123456!")
        page = self.client.get("/login/?next=/grid/report/")
        self.assertContains(page, 'action="?next=/grid/report/"')   # the landing page travels in the form URL
        r = self.client.post("/login/?next=/grid/report/", {"username": "someone", "password": "pw-123456!"})
        self.assertEqual(r["Location"], "/grid/report/")
        home = self.client.get("/")
        self.assertContains(home, "Sign out")                   # sign-out stays on the landing page only
        self.assertNotContains(home, 'class="lp-auth" href="/login/"')
        self.assertNotContains(self.client.get("/standing/"), "Sign out")   # not in the Standed Database
        self.client.logout()
        r = self.client.post("/login/", {"username": "someone", "password": "pw-123456!"})
        self.assertEqual(r["Location"], "/")                     # no ?next=: the landing page
        self.client.post("/logout/")
        self.assertEqual(self.client.get("/cross/").status_code, 302)

    def test_grid_count_leaves_out_dismantled_grids(self):
        from standing.network.models import DISMANTLED, Site, counted_grids
        before = counted_grids(Site.objects.all())
        grid = Site.objects.get(site_id=101).grid
        Site.objects.filter(grid=grid).update(coa_info=DISMANTLED)   # every site of the grid dismantled
        self.assertEqual(counted_grids(Site.objects.all()), before - 1)
        self.assertEqual(self.client.get("/standing/api/dashboard/").json()["summary"]["grids"], before - 1)
        self.assertNotIn(grid.code, [g["grid"] for g in self.client.get("/standing/api/grids/").json()["results"]])

    def test_user_scope(self):
        u = User.objects.create_user("viewer", password="pw-123456!")
        scope = UserScope.objects.create(user=u)
        scope.sub_regions.add(SubRegion.objects.get(name="Central-4"))
        self.client.force_login(u)
        d = self.client.get("/standing/api/sites/").json()
        self.assertEqual([r["site_id"] for r in d["results"]], [103])
        self.assertEqual(self.client.get("/standing/api/sites/101/").status_code, 404)
