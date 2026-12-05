from django.apps import AppConfig


class SegurancaConfig(AppConfig):
    name = "apps.seguranca"
    default_auto_field = "django.db.models.BigAutoField"

    def ready(self):
        from . import checks  # noqa: F401  (registra os checks)
