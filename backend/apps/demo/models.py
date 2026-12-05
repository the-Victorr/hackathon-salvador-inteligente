from django.db import models


def _falhas_vazias():
    return {"protegida": [], "submetida": []}


def _seq_zerada():
    return {"protegida": 0, "submetida": 0}


class DemoEstado(models.Model):
    """Estado único do roteiro. O simulador lê e grava a cada tick; o apresentador muda pelo painel."""

    cenario = models.CharField(max_length=1, null=True, blank=True)
    velocidade = models.PositiveSmallIntegerField(default=1)
    pausado = models.BooleanField(default=False)
    t_sim = models.FloatField(default=0)
    falhas = models.JSONField(default=_falhas_vazias)
    seq = models.JSONField(default=_seq_zerada)  # contador do "aparelho" simulado

    @classmethod
    def carregar(cls, travar: bool = False) -> "DemoEstado":
        # get_or_create refaz a busca se outro processo (o simulador) criar o registro ao mesmo tempo
        qs = cls.objects.select_for_update() if travar else cls.objects
        obj, _ = qs.get_or_create(pk=1)
        return obj


class FilaOffline(models.Model):
    """Fila do aparelho simulado enquanto está 'sem internet'. No produto real, essa fila fica no celular."""

    aparelho = models.ForeignKey("proximidade.Aparelho", on_delete=models.CASCADE)
    amostra = models.JSONField()
    criada_em = models.DateTimeField(auto_now_add=True)
