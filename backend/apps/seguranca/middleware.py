CSP = (
    "default-src 'self'; img-src 'self' data: blob:; worker-src 'self' blob:; connect-src 'self'; "
    "style-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
)


class CabecalhosSegurancaMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        resposta = self.get_response(request)
        resposta.setdefault("Content-Security-Policy", CSP)
        resposta.setdefault("X-Robots-Tag", "noindex, nofollow")
        resposta.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
        return resposta
