from django.conf import settings
from django.core.checks import Error, register


@register()
def guarda_checks(app_configs=None, **kwargs):
    erros = []
    if getattr(settings, "GUARDA_AMBIENTE", "local") == "publicado" and getattr(settings, "DEMO_OFFLINE", False):
        erros.append(
            Error("DEMO_OFFLINE=1 é proibido no ambiente publicado.", id="guarda.E001",
                  hint="O modo offline desliga HTTPS e cookies Secure; use só no notebook da demo.")
        )
    if not getattr(settings, "GUARDA_CHAVE_CIFRAGEM", ""):
        erros.append(Error("GUARDA_CHAVE_CIFRAGEM não definida.", id="guarda.E002",
                           hint="Gere com: python -c 'from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())'"))
    return erros
