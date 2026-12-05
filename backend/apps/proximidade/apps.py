from django.apps import AppConfig


class ProximidadeConfig(AppConfig):
    """Única app que toca posições. Nada sai daqui com coordenada, exceto a área aproximada para o painel."""

    name = "apps.proximidade"
    default_auto_field = "django.db.models.BigAutoField"
