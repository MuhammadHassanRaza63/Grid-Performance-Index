from django.conf import settings
from django.core.management.base import BaseCommand
from dashboard import ingest, central_snapshot, integrated_snapshot, quality, snapshot, metrics
from dashboard.models import Snapshot
from monthly_update import sources


class Command(BaseCommand):
    help = ("Append the months after the availability file (Nov-26 ...) from the Grid Excellence Tracker to every site, "
            "then recompute the Complaints & Fiber snapshots (CPM and the CRR / CRS / TAT sets).")

    def add_arguments(self, parser):
        parser.add_argument("--complaints", default=str(sources.path("complaints")))

    def handle(self, *args, **opts):
        got = ingest.extend_availability()
        self.stdout.write(f"Months added from the Grid Tracker: {got or 'none'}")
        refresh_all(opts["complaints"], self.stdout.write)
        self.stdout.write(self.style.SUCCESS("Snapshots refreshed"))


def refresh_all(complaint_file, log=print):
    """The snapshot part of load_integrated (no file is re-imported)."""
    log("Recomputing the RCTO dashboard snapshot...")
    snapshot.refresh()
    sheets = quality.read(complaint_file)
    site_frame, ofc_26, ofc_25 = snapshot._sites(), snapshot._ofc(2026), snapshot._ofc(2025)
    for name, frame in quality.complaint_sets(sheets).items():
        payload = metrics.compute(frame, site_frame, ofc_26, ofc_25, settings.CUTS_TARGET, settings.CUTS_TARGET_SOURCE)
        payload["dataset"] = quality.set_meta(name, frame)
        Snapshot.objects.update_or_create(key=f"dashboard_{name}", defaults={"payload": payload})
        log(f"  set {name}: {payload['complaints']['labels'][-1]}")
    log("Recomputing the complaint hub and the integrated BI...")
    central_snapshot.refresh()
    integrated_snapshot.refresh()
