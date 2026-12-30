from django.apps import AppConfig


class OpexConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "standing.opex"
    label = "standing_opex"
    verbose_name = "Fuel & CP"
