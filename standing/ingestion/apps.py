from django.apps import AppConfig


class IngestionConfig(AppConfig):
    name = "standing.ingestion"
    label = "ingestion"
    default_auto_field = "django.db.models.BigAutoField"
