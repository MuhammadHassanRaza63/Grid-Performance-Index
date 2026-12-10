from pathlib import Path

from django.core.management.base import BaseCommand

from chat_agent import grid_workbook, views
from chat_agent.db import get_engine

DEFAULT = Path(__file__).resolve().parents[2] / "data" / "Network KPIs Report - Grid Excellence Till Nov26.xlsb"


class Command(BaseCommand):
    help = "Rebuild the chatbot's Grid tables (tracker, grid scoring, fuel trend, fault sheets) from the Grid Excellence workbook."

    def add_arguments(self, parser):
        parser.add_argument("--xlsb", default=str(DEFAULT), help="Grid Excellence master workbook (.xlsb)")

    def handle(self, *args, **opts):
        self.stdout.write(f"Grid workbook: {Path(opts['xlsb']).name}")
        counts = grid_workbook.load(get_engine(), opts["xlsb"], log=self.stdout.write)
        get_engine.cache_clear()
        views.SCHEMA_AND_VALUES_CACHE.clear()
        self.stdout.write(self.style.SUCCESS(f"Done: {len(counts)} grid tables loaded."))
