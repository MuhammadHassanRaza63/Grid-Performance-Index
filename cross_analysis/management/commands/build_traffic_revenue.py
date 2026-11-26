from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from cross_analysis.traffic_revenue import build_traffic_revenue, save_traffic_revenue


class Command(BaseCommand):
    help = "Build Traffic & Revenue dashboard data from the Grid Excellence .xlsb Tracker sheet."

    def add_arguments(self, parser):
        default_data = Path(__file__).resolve().parents[2] / "data"
        parser.add_argument(
            "--workbook",
            default=str(getattr(settings, "TRAFFIC_REVENUE_XLSB_FILE", default_data / "Network KPI Reports - Grid Excellence v1.1.xlsb")),
        )
        parser.add_argument(
            "--out",
            default=str(getattr(settings, "TRAFFIC_REVENUE_DATA_FILE", default_data / "traffic_revenue.json")),
        )

    def handle(self, *args, **options):
        workbook = Path(options["workbook"])
        if not workbook.exists():
            raise CommandError(f"Traffic & Revenue source workbook not found: {workbook}")
        try:
            payload = build_traffic_revenue(workbook)
            save_traffic_revenue(payload, options["out"])
        except Exception as exc:
            raise CommandError(f"Could not build Traffic & Revenue data: {exc}") from exc

        summary = payload["summary"]
        self.stdout.write(self.style.SUCCESS(
            f"Built {options['out']}: {summary['analysed_sites']:,} analysed sites "
            f"({summary['excluded_sites']:,} excluded from {summary['tracker_sites']:,} Tracker rows)."
        ))
