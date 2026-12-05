import pytest
from conftest import _json
from django.utils import timezone

from apps.casos.models import Evento
from apps.demo.models import DemoEstado
from apps.demo.semente import semear


@pytest.fixture
def semeado(db, despachos, settings):
    settings.GUARDA_SENHA_DEMO = "senha-demo-teste"
    settings.GUARDA_TOTP_AGENTE = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP"
    semear(limpar=True)
    return despachos


def test_iniciar_e_estado(client_apresentador, semeado):
    r = _json(client_apresentador, "/api/painel/demo/iniciar", {"cenario": "A", "velocidade": 20})
    assert r.status_code == 200
    d = client_apresentador.get("/api/painel/demo/estado").json()
    assert d["cenario"] == "A" and d["velocidade"] == 20 and d["pausado"] is False


def test_velocidade_invalida(client_apresentador, semeado):
    assert _json(client_apresentador, "/api/painel/demo/iniciar", {"cenario": "A", "velocidade": 7}).status_code == 422


def test_pausar_retomar(client_apresentador, semeado):
    _json(client_apresentador, "/api/painel/demo/iniciar", {"cenario": "A", "velocidade": 1})
    _json(client_apresentador, "/api/painel/demo/pausar")
    assert DemoEstado.carregar().pausado
    _json(client_apresentador, "/api/painel/demo/retomar")
    assert not DemoEstado.carregar().pausado


def test_falha(client_apresentador, semeado):
    _json(client_apresentador, "/api/painel/demo/iniciar", {"cenario": "A", "velocidade": 1})
    _json(client_apresentador, "/api/painel/demo/falha", {"ator": "submetida", "tipo": "sem_internet", "ativa": True})
    assert DemoEstado.carregar().falhas["submetida"] == ["sem_internet"]


def test_reiniciar_volta_ao_inicio_e_avisa(client_apresentador, semeado):
    inicio = timezone.now()
    _json(client_apresentador, "/api/painel/demo/iniciar", {"cenario": "B", "velocidade": 20})
    Evento.objects.create(medida_id=Evento.objects.first().medida_id, tipo="relato", texto="x")
    _json(client_apresentador, "/api/painel/demo/reiniciar")
    assert Evento.objects.filter(recebido_em__gte=inicio).count() == 0
    assert DemoEstado.carregar().cenario is None
    assert any(d.payload == {"tipo": "reiniciar"} for d in semeado)


def test_agente_sem_apresentador_nao_controla(client_painel_comum, semeado):
    r = _json(client_painel_comum, "/api/painel/demo/iniciar", {"cenario": "A", "velocidade": 1})
    assert r.status_code == 401


def test_semear_se_vazio_nao_apaga(semeado):
    from django.core.management import call_command

    from apps.casos.models import Medida

    m = Medida.objects.first()
    m.prioridade = "alta"
    m.save()
    call_command("semear_demo", "--se-vazio")
    m.refresh_from_db()
    assert m.prioridade == "alta"


def test_semear_trava_demoestado_primeiro(semeado, monkeypatch):
    """Mesma ordem de travas do tick do simulador (DemoEstado primeiro), para não haver deadlock."""
    from apps.demo import semente
    from apps.demo.models import DemoEstado

    chamadas = []
    original = DemoEstado.carregar.__func__

    def espiao(cls, travar=False):
        chamadas.append(travar)
        return original(cls, travar)

    monkeypatch.setattr(DemoEstado, "carregar", classmethod(espiao))
    semente.semear(limpar=True)
    assert chamadas and chamadas[0] is True
