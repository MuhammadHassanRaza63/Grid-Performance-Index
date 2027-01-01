from django.conf import settings
from django.core.management.base import BaseCommand
from django.db import transaction
from dashboard import ingest, ingest_central, central_snapshot, integrated_snapshot, quality, snapshot, metrics
from dashboard.models import Snapshot
from monthly_update import sources


class Command(BaseCommand):
    help = "Load all supplied RCTO/network workbooks and refresh the existing plus integrated dashboards."

    def add_arguments(self, parser):
        parser.add_argument("--complaints", default=str(sources.path("complaints")))
        parser.add_argument("--availability", default=str(sources.path("availability")))
        parser.add_argument("--ofc", default=str(sources.path("ofc")))

    @transaction.atomic   # all or nothing: the pages show the old data until everything is loaded, and a failure changes nothing
    def handle(self, *args, **opts):
        complaint_file = opts["complaints"]
        self.stdout.write("Loading CPM into the existing dashboard data model...")
        cpm_rows = ingest.load_complaints(complaint_file)
        self.stdout.write("Loading CPM / CRR / CRS / L-3 TAT into the complaint hub...")
        counts = ingest_central.load_central(complaint_file, log=self.stdout.write)

        self.stdout.write("Loading site availability and load shedding...")
        sites = ingest.load_availability(opts["availability"])
        self.stdout.write(f"Months after the availability file, from the Grid Tracker: {ingest.extend_availability() or 'none'}")
        self.stdout.write("Loading merged 2025-2026 OFC events...")
        ofc25 = ingest.load_ofc(opts["ofc"], 2025)
        ofc26 = ingest.load_ofc(opts["ofc"], 2026)

        self.stdout.write("Recomputing existing RCTO dashboard snapshots...")
        snapshot.refresh()
        sheets = quality.read(complaint_file)
        qdata = quality.build(complaint_file, sheets)
        Snapshot.objects.update_or_create(key=quality.KEY, defaults={"payload": qdata})
        site_frame, ofc_26, ofc_25 = snapshot._sites(), snapshot._ofc(2026), snapshot._ofc(2025)
        for name, frame in quality.complaint_sets(sheets).items():
            if frame.empty:   # a routing-team group with no rows in this tab
                Snapshot.objects.filter(key=f"dashboard_{name}").delete()
                continue
            payload = metrics.compute(frame, site_frame, ofc_26, ofc_25,
                                      settings.CUTS_TARGET, settings.CUTS_TARGET_SOURCE)
            payload["dataset"] = quality.set_meta(name, frame)
            Snapshot.objects.update_or_create(key=f"dashboard_{name}", defaults={"payload": payload})

        self.stdout.write("Recomputing the CPM / CRR / CRS / TAT complaint hub...")
        central_snapshot.refresh()
        self.stdout.write("Building integrated cross-source BI...")
        integrated_snapshot.refresh()
        self.stdout.write(self.style.SUCCESS(
            f"All dashboards refreshed | CPM legacy {cpm_rows:,} | sites {sites:,} | "
            f"OFC 2025 {ofc25:,} | OFC 2026 {ofc26:,} | "
            f"CPM {counts.get('CPM', 0):,} | CRR {counts.get('CRR', 0):,} | "
            f"CRS {counts.get('CRS', 0):,} | TAT {counts.get('TAT', 0):,}"
        ))
