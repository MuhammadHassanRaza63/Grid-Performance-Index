from pathlib import Path

from django.core.management.base import BaseCommand, CommandError

from standing.ingestion.models import ImportBatch
from standing.ingestion.runner import run_batch


class Command(BaseCommand):   # named import_standing: grid_report already has an import_workbook command
    help = "Import a KPI workbook (.xlsb/.xlsx): Tracker sheet -> sites + monthly KPIs, ops sheets -> issues."

    def add_arguments(self, parser):
        parser.add_argument("path")
        parser.add_argument("--no-tracker", action="store_true", help="Skip the Tracker sheet")
        parser.add_argument("--no-ops", action="store_true", help="Skip operational tracker sheets")

    def handle(self, path, no_tracker, no_ops, **opts):
        p = Path(path)
        if not p.exists():
            raise CommandError(f"File not found: {p}")
        batch = ImportBatch.objects.create(file_name=p.name, import_tracker=not no_tracker, import_ops=not no_ops)
        batch = run_batch(batch.pk, path=str(p))
        self.stdout.write(batch.log)
        if batch.status != ImportBatch.SUCCESS:
            raise CommandError(f"Import failed (batch #{batch.pk})")
        t = batch.stats.get("tracker", {})
        self.stdout.write(self.style.SUCCESS(
            f"Batch #{batch.pk} OK: {t.get('sites', 0):,} sites, {t.get('kpi_values', 0):,} KPI values, "
            f"{sum(v.get('rows', 0) for v in batch.stats.get('ops', {}).values())} issues"
        ))
        if t.get("unmapped_columns"):
            self.stdout.write(f"Columns not mapped (kept out of the DB): {len(t['unmapped_columns'])}")
