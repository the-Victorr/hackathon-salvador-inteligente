from django.conf import settings
from django.db import models


class RegistroAcesso(models.Model):
    """Trilha de auditoria: quem viu ou mudou o quê, e quando."""

    usuario = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="acessos")
    acao = models.CharField(max_length=48)
    alvo_tipo = models.CharField(max_length=32)
    alvo_id = models.CharField(max_length=64)
    em = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-em"]
        indexes = [models.Index(fields=["alvo_tipo", "alvo_id"])]
