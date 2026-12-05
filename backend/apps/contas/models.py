from django.contrib.auth.models import AbstractUser
from django.db import models


class Usuario(AbstractUser):
    class Papel(models.TextChoices):
        PROTEGIDA = "protegida", "Protegida"
        SUBMETIDA = "submetida", "Pessoa submetida à medida"
        PAINEL = "painel", "Agente do painel"
        GUARNICAO = "guarnicao", "Guarnição"

    papel = models.CharField(max_length=16, choices=Papel.choices)
    apresentador = models.BooleanField(default=False)
    # Reservado para login gov.br (OpenID Connect) no futuro. Sem uso nesta etapa.
    identidade_externa = models.CharField(max_length=128, null=True, blank=True, unique=True)


class Pessoa(models.Model):
    """Pessoa de um caso (fictícia na demo). Pode ou não ter login."""

    from apps.seguranca.campos import TextoCifrado as _TextoCifrado

    nome = _TextoCifrado()
    bairro = models.CharField(max_length=64)
    endereco = _TextoCifrado(blank=True, default="")
    usuario = models.OneToOneField(Usuario, null=True, blank=True, on_delete=models.SET_NULL, related_name="pessoa")

    def __str__(self):
        return f"Pessoa {self.pk}"
