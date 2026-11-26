from pathlib import Path

from django.core.management.base import BaseCommand

from chat_agent import loader, views
from chat_agent.db import get_engine


class Command(BaseCommand):
    help = "Load the chatbot's data sources (chat_agent/data) into the project database."

    def add_arguments(self, parser):
        parser.add_argument(
            "--data-dir",
            default=str(Path(__file__).resolve().parents[2] / "data"),
            help="Folder holding data files and `grid chatbot data` CSV folder (default: chat_agent/data)",
        )

    def handle(self, *args, **opts):
        counts = loader.load_all(get_engine(), opts["data_dir"], log=self.stdout.write)
        get_engine.cache_clear()
        views.SCHEMA_AND_VALUES_CACHE.clear()
        views.LAST_CONVERSATION_CONTEXT["last_user_query"] = ""
        views.LAST_CONVERSATION_CONTEXT["last_sql_query"] = ""
        views.LAST_CONVERSATION_CONTEXT["last_tables"] = []
        views.LAST_CONVERSATION_CONTEXT["last_cols"] = []
        views.LAST_CONVERSATION_CONTEXT["last_rows"] = []
        self.stdout.write(self.style.SUCCESS(f"Done: {len(counts)} tables loaded and caches cleared."))