"""As settings são lidas do ambiente na importação; por isso os testes sobem um processo novo."""
import os
import subprocess
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[3]
CHAVE = "3UTyIm051JjNjx0J8EOYHvekQeStoYvGwKsStnZFZGg="


def _rodar(codigo: str, **env) -> subprocess.CompletedProcess:
    ambiente = {k: v for k, v in os.environ.items() if not k.startswith(("GUARDA_", "DEMO_", "DATABASE_URL", "REDIS_URL"))}
    ambiente.update({"DJANGO_SETTINGS_MODULE": "config.settings", "GUARDA_CHAVE_CIFRAGEM": CHAVE, "SECRET_KEY": "x" * 50, **env})
    return subprocess.run([sys.executable, "-c", codigo], cwd=BACKEND, env=ambiente, capture_output=True, text=True)


def test_offline_desliga_secure_e_hsts():
    r = _rodar(
        "from django.conf import settings as s; print(s.SESSION_COOKIE_SECURE, s.CSRF_COOKIE_SECURE, s.SECURE_HSTS_SECONDS)",
        DEMO_OFFLINE="1", GUARDA_AMBIENTE="local",
    )
    assert r.stdout.split() == ["False", "False", "0"], r.stderr


def test_publicado_liga_secure_e_hsts():
    r = _rodar(
        "from django.conf import settings as s; print(s.SESSION_COOKIE_SECURE, s.SECURE_HSTS_SECONDS > 0, s.SECURE_SSL_REDIRECT)",
        DEMO_OFFLINE="0", GUARDA_AMBIENTE="publicado", ALLOWED_HOSTS="guarda.exemplo",
    )
    assert r.stdout.split() == ["True", "True", "True"], r.stderr


def test_publicado_com_offline_nao_sobe():
    r = _rodar(
        "import django; django.setup(); from django.core.management import call_command; call_command('check')",
        DEMO_OFFLINE="1", GUARDA_AMBIENTE="publicado", ALLOWED_HOSTS="guarda.exemplo",
    )
    assert r.returncode != 0 and "guarda.E001" in r.stderr


def test_publicado_sem_secret_key_nao_sobe():
    r = _rodar(
        "import django; django.setup()",
        GUARDA_AMBIENTE="publicado", SECRET_KEY="", ALLOWED_HOSTS="guarda.exemplo",
    )
    assert r.returncode != 0
