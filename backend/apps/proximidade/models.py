from django.conf import settings
from django.db import models

from apps.casos.models import Medida
from apps.seguranca.campos import FloatCifrado, TextoCifrado


class Aparelho(models.Model):
    usuario = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="aparelhos")
    chave = TextoCifrado()  # segredo HMAC do aparelho
    ultimo_seq = models.PositiveIntegerField(default=0)
    ultimo_t_aparelho = models.DateTimeField(null=True, blank=True)
    ultimo_contato = models.DateTimeField(null=True, blank=True)


class Posicao(models.Model):
    aparelho = models.ForeignKey(Aparelho, on_delete=models.CASCADE, related_name="posicoes")
    seq = models.PositiveIntegerField()
    lat = FloatCifrado()
    lon = FloatCifrado()
    precisao_m = models.FloatField()
    horario_aparelho = models.DateTimeField(db_index=True)
    recebido_em = models.DateTimeField()
    relogio_suspeito = models.BooleanField(default=False)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["aparelho", "seq"], name="posicao_unica_por_seq")]


class EstadoMedida(models.Model):
    medida = models.OneToOneField(Medida, on_delete=models.CASCADE, related_name="estado_proximidade")
    dentro_desde = models.DateTimeField(null=True, blank=True)
    ativo = models.BooleanField(default=False)
