from datetime import timedelta

from django.utils import timezone

from .models import Aparelho

LIMITE_INDISPONIVEL = timedelta(seconds=120)


def ultimo_contato_por_papel(medida) -> list[dict]:
    """Para o painel: só o último contato de cada aparelho. Nenhuma posição sai daqui."""
    agora = timezone.now()
    saida = []
    for papel, pessoa in (("protegida", medida.protegida), ("submetida", medida.submetida)):
        if pessoa.usuario_id is None:
            continue
        ultimo = (
            Aparelho.objects.filter(usuario_id=pessoa.usuario_id).exclude(ultimo_contato=None)
            .order_by("-ultimo_contato").values_list("ultimo_contato", flat=True).first()
        )
        saida.append({"papel": papel, "ultimo_contato": ultimo,
                      "indisponivel": ultimo is None or agora - ultimo > LIMITE_INDISPONIVEL})
    return saida
