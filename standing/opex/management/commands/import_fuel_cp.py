from pathlib import Path

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from standing.ingestion.readers import WorkbookError
from standing.opex.models import FuelCPMonthly, FuelCPSummary
from standing.opex.readers import read_fuel_cp


class Command(BaseCommand):
    help = "Import aggregate Fuel & CP summaries and monthly trends from an .xlsb/.xlsx workbook."

    def add_arguments(self, parser):
        parser.add_argument("path", help="Path to the Fuel + CP workbook")

    def handle(self, path, **options):
        workbook = Path(path)
        if not workbook.is_file():
            raise CommandError(f"File not found: {workbook}")
        try:
            dataset = read_fuel_cp(workbook)
        except (ValueError, KeyError, WorkbookError) as exc:
            raise CommandError(f"Fuel & CP import failed: {exc}") from exc

        monthly = [FuelCPMonthly(**row) for row in dataset["monthly"]]
        summaries = [FuelCPSummary(**row) for row in dataset["summary"]]
        with transaction.atomic():
            FuelCPMonthly.objects.all().delete()
            FuelCPSummary.objects.all().delete()
            FuelCPMonthly.objects.bulk_create(monthly, batch_size=1000)
            FuelCPSummary.objects.bulk_create(summaries, batch_size=1000)

        self.stdout.write(self.style.SUCCESS(
            f"Imported {len(monthly):,} monthly rows and {len(summaries):,} summary rows "
            f"through {dataset['period']:%b-%y}."
        ))
