from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from grid_report.tools.build_multiyear_data import build as build_multiyear
from grid_report.tools.build_report_data import build


class Command(BaseCommand):
    help = (
        "Import the monthly Network KPI Report into grid_report/data/. "
        "Accepts .xlsb / .xlsx, or the .json export of the workbook (which also rebuilds the 3-year data)."
    )

    def add_arguments(self, parser):
        parser.add_argument("workbook", type=str, help="Path to the .xlsb / .xlsx workbook or its .json export")

    def handle(self, *args, **options):
        src = Path(options["workbook"])
        if not src.exists():
            raise CommandError(f"File not found: {src}")

        data_dir = Path(settings.BASE_DIR) / "grid_report" / "data"
        out = data_dir / "report.json"
        payload = build(src, out)
        self.stdout.write(
            self.style.SUCCESS(
                f"OK: {len(payload['grids'])} grids, {len(payload['districts'])} districts, "
                f"period {payload['meta']['now']} -> {out}"
            )
        )

        if src.suffix.lower() == ".json":
            my_out = data_dir / "multiyear.json"
            my = build_multiyear(src, my_out)
            self.stdout.write(
                self.style.SUCCESS(
                    f"OK: 3-year data, {my['total_sites']} sites, {my['labels'][0]} to {my['labels'][-1]} -> {my_out}"
                )
            )
        else:
            self.stdout.write(
                self.style.WARNING("3-year data (multiyear.json) is built from the .json export only; it was not changed.")
            )
