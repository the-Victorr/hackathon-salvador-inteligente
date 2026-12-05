"""Campos cifrados com Fernet. O valor no banco nunca é legível; não há busca por conteúdo."""
from functools import lru_cache

from cryptography.fernet import Fernet
from django.conf import settings
from django.db import models


@lru_cache(maxsize=4)
def _fernet(chave: str) -> Fernet:
    return Fernet(chave.encode())


def cifrar(texto: str) -> str:
    return _fernet(settings.GUARDA_CHAVE_CIFRAGEM).encrypt(texto.encode()).decode()


def decifrar(token: str) -> str:
    return _fernet(settings.GUARDA_CHAVE_CIFRAGEM).decrypt(token.encode()).decode()


class TextoCifrado(models.TextField):
    def get_prep_value(self, value):
        if value is None:
            return None
        return cifrar(str(value))

    def from_db_value(self, value, expression, connection):
        return None if value is None else decifrar(value)


class FloatCifrado(models.TextField):
    def get_prep_value(self, value):
        if value is None:
            return None
        return cifrar(repr(float(value)))

    def from_db_value(self, value, expression, connection):
        return None if value is None else float(decifrar(value))

    def to_python(self, value):
        if value is None or isinstance(value, float):
            return value
        return float(value)
