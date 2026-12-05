from django.conf import settings
from ninja import NinjaAPI

from apps.casos.api_protegida import router as protegida
from apps.casos.api_submetida import router as submetida
from apps.casos.api_guarnicao import router as guarnicao
from apps.casos.api_painel import router as painel
from apps.casos.api_painel_rotina import router as rotina
from apps.contas.api import router as contas
from apps.demo.api_apresentador import router as demo
from apps.proximidade.api import router as aparelho

_docs = settings.DEBUG and settings.GUARDA_AMBIENTE == "local"
api = NinjaAPI(title="Guarda", docs_url="/docs" if _docs else None, openapi_url="/openapi.json" if _docs else None)


@api.get("/saude", auth=None)
def saude(request):
    return {"ok": True}


api.add_router("/", contas)
api.add_router("/protegida", protegida)
api.add_router("/submetida", submetida)
api.add_router("/painel/demo", demo)
api.add_router("/painel/rotina", rotina)
api.add_router("/painel", painel)
api.add_router("/guarnicao", guarnicao)
api.add_router("/aparelho", aparelho)
