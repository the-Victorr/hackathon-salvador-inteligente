"""Pendências menores da revisão final."""
from datetime import timedelta

from django.test import Client
from django.utils import timezone

from apps.casos.models import Evento
from conftest import SENHA


def _tecnico(medida, segundos_atras, **kw):
    t = timezone.now() - timedelta(seconds=segundos_atras)
    return Evento.objects.create(medida=medida, tipo="evento_tecnico", ocorrido_em=t, recebido_em=t, texto="x", **kw)


def test_estado_protegida_ignora_aviso_velho(client_protegida, medida):
    _tecnico(medida, 180)
    assert client_protegida.get("/api/protegida/estado").json()["aviso_pendente"] is None


def test_estado_protegida_mostra_aviso_recente(client_protegida, medida):
    ev = _tecnico(medida, 30)
    assert client_protegida.get("/api/protegida/estado").json()["aviso_pendente"]["id"] == ev.id


def test_estado_submetida_entrega_uma_vez_so(client_submetida, medida):
    _tecnico(medida, 30, avisado_submetida=True)
    assert client_submetida.get("/api/submetida/estado").json()["aviso"] is not None
    assert client_submetida.get("/api/submetida/estado").json() == {"aviso": None}


def test_estado_submetida_respeita_o_atraso_aleatorio(client_submetida, medida):
    _tecnico(medida, 1, avisado_submetida=True)  # aviso ainda dentro da janela de atraso (0–3 s)
    assert client_submetida.get("/api/submetida/estado").json() == {"aviso": None}


def test_sair_exige_csrf(ana):
    c = Client(enforce_csrf_checks=True)
    c.get("/api/csrf")
    token = c.cookies["csrftoken"].value
    c.post("/api/entrar", {"usuario": "ana", "senha": SENHA}, content_type="application/json", headers={"X-CSRFToken": token})
    assert c.post("/api/sair").status_code == 403
    assert c.get("/api/protegida/ping").status_code == 200
    assert c.post("/api/sair", headers={"X-CSRFToken": c.cookies["csrftoken"].value}).status_code == 200
