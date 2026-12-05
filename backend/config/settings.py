"""Configuração do Guarda. Tudo sensível vem do ambiente; nada de segredo no repositório."""
import os
from pathlib import Path

import dj_database_url

BASE_DIR = Path(__file__).resolve().parent.parent


def _bool(nome: str, padrao: bool = False) -> bool:
    return os.environ.get(nome, "1" if padrao else "0").strip().lower() in {"1", "true", "sim", "yes"}


# "local" (dev e notebook da demo) ou "publicado" (servidor). Publicado nunca aceita modo offline.
GUARDA_AMBIENTE = os.environ.get("GUARDA_AMBIENTE", "local")
DEMO_OFFLINE = _bool("DEMO_OFFLINE")
DEBUG = _bool("DEBUG")

SECRET_KEY = os.environ.get("SECRET_KEY") or ("dev-inseguro-nao-usar" if GUARDA_AMBIENTE == "local" else "")
if GUARDA_AMBIENTE == "publicado":
    from django.core.exceptions import ImproperlyConfigured

    if len(SECRET_KEY) < 40:
        raise ImproperlyConfigured("SECRET_KEY ausente ou curta demais no ambiente publicado.")
    DEBUG = False
GUARDA_CHAVE_CIFRAGEM = os.environ.get("GUARDA_CHAVE_CIFRAGEM", "")
GUARDA_SENHA_DEMO = os.environ.get("GUARDA_SENHA_DEMO", "")
GUARDA_TOTP_AGENTE = os.environ.get("GUARDA_TOTP_AGENTE", "")
# Só na demo: vazio = a guarnição usa o mesmo autenticador do agente
GUARDA_TOTP_GUARNICAO = os.environ.get("GUARDA_TOTP_GUARNICAO", "") or GUARDA_TOTP_AGENTE

ALLOWED_HOSTS = [h for h in os.environ.get("ALLOWED_HOSTS", "localhost,127.0.0.1").split(",") if h]
CSRF_TRUSTED_ORIGINS = [o for o in os.environ.get("CSRF_TRUSTED_ORIGINS", "").split(",") if o]

INSTALLED_APPS = [
    "daphne",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.staticfiles",
    "django_otp",
    "django_otp.plugins.otp_totp",
    "axes",
    "apps.contas",
    "apps.seguranca",
    "apps.casos",
    "apps.proximidade",
    "apps.tempo_real",
    "apps.demo",
]

AUTH_USER_MODEL = "contas.Usuario"

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django_otp.middleware.OTPMiddleware",
    "apps.contas.middleware.InatividadePainelMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    "apps.seguranca.middleware.CabecalhosSegurancaMiddleware",
    "axes.middleware.AxesMiddleware",
]

ROOT_URLCONF = "config.urls"
ASGI_APPLICATION = "config.asgi.application"
WSGI_APPLICATION = None

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {"context_processors": ["django.template.context_processors.request"]},
    }
]

DATABASES = {
    "default": dj_database_url.parse(
        os.environ.get("DATABASE_URL", f"sqlite:///{BASE_DIR / 'db.sqlite3'}"), conn_max_age=60
    )
}
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

REDIS_URL = os.environ.get("REDIS_URL", "")
if REDIS_URL:
    CHANNEL_LAYERS = {"default": {"BACKEND": "channels_redis.core.RedisChannelLayer", "CONFIG": {"hosts": [REDIS_URL]}}}
    CACHES = {"default": {"BACKEND": "django.core.cache.backends.redis.RedisCache", "LOCATION": REDIS_URL}}
else:
    CHANNEL_LAYERS = {"default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}}
    CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}

LANGUAGE_CODE = "pt-br"
TIME_ZONE = "America/Bahia"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"

# Cookies e transporte. No modo offline (rede local sem HTTPS) o Secure e o HSTS ficam desligados:
# exceção consciente, só aceitável com dados fictícios, e barrada em "publicado" pelo check guarda.E001.
_HTTPS = not DEMO_OFFLINE
SESSION_COOKIE_SECURE = _HTTPS
CSRF_COOKIE_SECURE = _HTTPS
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = "Lax"
CSRF_COOKIE_SAMESITE = "Lax"
SECURE_HSTS_SECONDS = 31536000 if _HTTPS and GUARDA_AMBIENTE == "publicado" else 0
SECURE_HSTS_INCLUDE_SUBDOMAINS = SECURE_HSTS_SECONDS > 0
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SECURE_SSL_REDIRECT = _HTTPS and GUARDA_AMBIENTE == "publicado"
SECURE_REDIRECT_EXEMPT = [r"^api/saude$"]
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = "no-referrer"
X_FRAME_OPTIONS = "DENY"

# Logs sem dado pessoal: só nível e mensagem; nada de corpo de requisição.
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "handlers": {"console": {"class": "logging.StreamHandler"}},
    "root": {"handlers": ["console"], "level": "WARNING"},
}

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator", "OPTIONS": {"min_length": 12}},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

# Login: sem cadastro aberto; só contas semeadas. Bloqueio após 5 erros por 15 min.
AUTHENTICATION_BACKENDS = ["axes.backends.AxesStandaloneBackend", "django.contrib.auth.backends.ModelBackend"]
AXES_FAILURE_LIMIT = 5
AXES_COOLOFF_TIME = 0.25  # horas
AXES_LOCKOUT_PARAMETERS = ["username"]
AXES_RESET_ON_SUCCESS = True
AXES_LOCKOUT_CALLABLE = "apps.contas.bloqueio.resposta_bloqueio"
SESSION_COOKIE_AGE = 12 * 3600  # celulares; o painel expira antes por inatividade
OTP_TOTP_ISSUER = "Guarda (demo)"
