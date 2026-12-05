import secrets

from django.core.cache import cache

INTERVALO_AVISO_SUBMETIDA_S = 120
ATRASO_MAXIMO_S = 3.0
_aleatorio = secrets.SystemRandom()


def pode_avisar_submetida(medida_id: int) -> bool:
    """No máximo 1 aviso a cada 120 s por medida (dificulta 'triangular' a mulher andando em volta)."""
    return cache.add(f"aviso_submetida:{medida_id}", 1, timeout=INTERVALO_AVISO_SUBMETIDA_S)


def atraso_aleatorio() -> float:
    return _aleatorio.uniform(0, ATRASO_MAXIMO_S)
