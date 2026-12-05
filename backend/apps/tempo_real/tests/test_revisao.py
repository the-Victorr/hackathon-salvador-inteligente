"""Achados da revisão final: despacho só depois do commit e falha de envio não derruba a requisição."""
import pytest
from django.db import transaction

from apps.casos.models import Evento
from apps.tempo_real import despacho


@pytest.fixture
def enviados(monkeypatch):
    registro = []
    monkeypatch.setattr(despacho, "_enviar", lambda g, p: registro.append(g))
    monkeypatch.setattr(despacho, "atraso_aleatorio", lambda: 0.0)
    return registro


def test_rollback_nao_despacha(medida, enviados, django_capture_on_commit_callbacks):
    with django_capture_on_commit_callbacks(execute=True):
        with pytest.raises(RuntimeError), transaction.atomic():
            ev = Evento.objects.create(medida=medida, tipo="evento_tecnico", texto="x")
            despacho.notificar_evento(ev)
            raise RuntimeError("tick falhou")
    assert enviados == []


def test_commit_despacha(medida, enviados, django_capture_on_commit_callbacks):
    with django_capture_on_commit_callbacks(execute=True):
        with transaction.atomic():
            ev = Evento.objects.create(medida=medida, tipo="evento_tecnico", texto="x")
            despacho.notificar_evento(ev)
    assert "painel" in enviados


def test_falha_de_envio_nao_quebra(medida, monkeypatch):
    def explode(g, p):
        raise ConnectionError("redis fora")

    monkeypatch.setattr(despacho, "_enviar", explode)
    despacho.despachar("painel", {"tipo": "x"})  # não pode levantar exceção
