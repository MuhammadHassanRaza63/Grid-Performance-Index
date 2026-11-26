from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from cross_analysis.ceo_overview import csv_to_records, save_tracker_json

DATA_DIR = Path(__file__).resolve().parents[2] / "data"


class Command(BaseCommand):
    help = "Convert tracker.csv into cross_analysis/data/tracker.json (used by the CEO overview plots)."

    def add_arguments(self, parser):
        parser.add_argument("csv_path", nargs="?", default=str(DATA_DIR / "tracker.csv"))
        parser.add_argument("--out", default=str(getattr(settings, "TRACKER_JSON_FILE", DATA_DIR / "tracker.json")))

    def handle(self, *args, **opts):
        src = Path(opts["csv_path"])
        if not src.exists():
            raise CommandError(f"CSV not found: {src}")
        records = csv_to_records(src)
        out = save_tracker_json(records, opts["out"])
        self.stdout.write(self.style.SUCCESS(f"{len(records)} rows -> {out} ({out.stat().st_size / 1e6:.1f} MB)"))