import json

from django.utils import timezone
from ninja import Router
from ninja.responses import Status

from .ingestao import AssinaturaInvalida, ingerir_lote
from .models import Aparelho

router = Router(tags=["aparelho"])


@router.post("/posicoes", auth=None, response={200: dict, 400: dict, 401: dict})
def posicoes(request):
    """Autenticação pelo próprio aparelho: identificador + assinatura HMAC do lote. Sem sessão."""
    try:
        aparelho = Aparelho.objects.get(id=int(request.headers.get("X-Aparelho", "0")))
        lote = json.loads(request.body)
        r = ingerir_lote(aparelho, lote, request.headers.get("X-Assinatura", ""), timezone.now())
    except (Aparelho.DoesNotExist, ValueError, AssinaturaInvalida):
        return Status(401, {"detail": "Aparelho ou assinatura inválidos."})
    except (KeyError, TypeError):
        return Status(400, {"detail": "Lote malformado."})
    from apps.tempo_real.despacho import notificar_eventos

    notificar_eventos(r.eventos)
    return {"aceitas": r.aceitas, "duplicadas": r.duplicadas}
