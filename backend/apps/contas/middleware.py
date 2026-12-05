from django.contrib.auth import logout
from django.http import JsonResponse
from django.utils import timezone

LIMITE_INATIVIDADE_S = 900
CHAVE = "painel_ultimo_uso"
# Áreas com 2FA expiram por inatividade: prefixo da API -> papel
AREAS_COM_INATIVIDADE = {"/api/painel/": "painel", "/api/guarnicao/": "guarnicao"}


def marcar_uso(request) -> None:
    request.session[CHAVE] = timezone.now().timestamp()


class InatividadePainelMiddleware:
    """Sessões do painel e da guarnição expiram com 15 min sem ação da pessoa (GET automático não renova)."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        usuario = getattr(request, "user", None)
        papel = next((p for prefixo, p in AREAS_COM_INATIVIDADE.items() if request.path.startswith(prefixo)), None)
        if papel and usuario and usuario.is_authenticated and usuario.papel == papel:
            ultimo = request.session.get(CHAVE)
            agora = timezone.now().timestamp()
            if ultimo is None or agora - ultimo > LIMITE_INATIVIDADE_S:
                logout(request)
                return JsonResponse({"detail": "Sessão expirada por inatividade."}, status=401)
            if request.method != "GET" or request.headers.get("X-Acao-Usuario") == "1":
                marcar_uso(request)
        return self.get_response(request)
