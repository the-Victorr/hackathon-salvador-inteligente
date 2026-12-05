from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import pytest

from apps.casos import resumo_ia
from apps.casos.models import Evento
from apps.casos.sinais import AVISO, calcular_sinais
from apps.seguranca.models import RegistroAcesso

BAHIA = ZoneInfo("America/Bahia")
AGORA = datetime(2026, 12, 5, 15, 0, tzinfo=BAHIA)
LONGE = [(-12.90, -38.30), (-12.95, -38.40), (-13.00, -38.50), (-12.85, -38.35), (-12.97, -38.45)]


def _tec(medida, dias, hora=10, area=(-12.9783, -38.4554), **extra):
    quando = (AGORA - timedelta(days=dias)).replace(hour=hora)
    return Evento.objects.create(medida=medida, tipo="evento_tecnico", ocorrido_em=quando,
                                 area_lat=area[0], area_lon=area[1], area_raio_m=150, **extra)


def _chaves(medida):
    return {s["chave"] for s in calcular_sinais(medida, AGORA)["sinais"]}


@pytest.mark.django_db
def test_sem_eventos_sem_sinais(medida):
    r = calcular_sinais(medida, AGORA)
    assert r["nivel"] == "sem_sinais" and r["sinais"] == [] and r["contagem_30d"] == 0
    assert r["aviso"] == AVISO


@pytest.mark.django_db
def test_reiteracao_com_tres_em_30_dias(medida):
    for i, d in enumerate([25, 18, 3]):
        _tec(medida, d, hora=8 + 4 * i, area=LONGE[i])
    _tec(medida, 40, area=LONGE[3])  # fora da janela
    assert "reiteracao" in _chaves(medida)
    sinal = [s for s in calcular_sinais(medida, AGORA)["sinais"] if s["chave"] == "reiteracao"][0]
    assert sinal["detalhe"] == "3 aproximações em 30 dias" and len(sinal["datas"]) == 3


@pytest.mark.django_db
def test_aproximacao_iniciada_por_ela_nao_conta_contra_ele(medida):
    _tec(medida, 20, hora=8, area=LONGE[0])
    _tec(medida, 10, hora=14, area=LONGE[1])
    _tec(medida, 2, hora=20, area=LONGE[2], quem_aproximou="protegida")
    r = calcular_sinais(medida, AGORA)
    assert "reiteracao" not in {s["chave"] for s in r["sinais"]}
    assert r["imparcial"]["protegida_entrou"] == 1


@pytest.mark.django_db
def test_escalada(medida):
    _tec(medida, 20, hora=8, area=LONGE[0])
    _tec(medida, 5, hora=14, area=LONGE[1])
    _tec(medida, 2, hora=20, area=LONGE[2])
    assert "escalada" in _chaves(medida)


@pytest.mark.django_db
def test_sem_escalada_quando_estavel(medida):
    _tec(medida, 20, hora=8, area=LONGE[0])
    _tec(medida, 16, hora=12, area=LONGE[1])
    _tec(medida, 5, hora=16, area=LONGE[2])
    _tec(medida, 2, hora=20, area=LONGE[3])
    assert "escalada" not in _chaves(medida)


@pytest.mark.django_db
def test_mesma_area_ate_300m(medida):
    _tec(medida, 20, hora=8, area=(-12.9783, -38.4554))
    _tec(medida, 10, hora=14, area=(-12.9800, -38.4560))  # ~200 m
    assert "mesma_area" in _chaves(medida)


@pytest.mark.django_db
def test_areas_distantes_nao_viram_sinal(medida):
    _tec(medida, 20, hora=8, area=LONGE[0])
    _tec(medida, 10, hora=14, area=LONGE[1])
    assert "mesma_area" not in _chaves(medida)


@pytest.mark.django_db
def test_horario_recorrente_na_faixa_local(medida):
    for i, d in enumerate([25, 15, 8]):
        _tec(medida, d, hora=18, area=LONGE[i])
    sinal = [s for s in calcular_sinais(medida, AGORA)["sinais"] if s["chave"] == "horario"][0]
    assert sinal["detalhe"] == "3 aproximações entre 18h e 20h"


@pytest.mark.django_db
def test_procurou_e_pediu_ajuda(medida, agente):
    Evento.objects.create(medida=medida, tipo="visita", autor=agente, ocorrido_em=AGORA - timedelta(days=3),
                          visita_encontrada=True, visita_procurou=True)
    _tec(medida, 1, resposta_protegida="ajuda")
    r = calcular_sinais(medida, AGORA)
    assert {"procurou", "pediu_ajuda"} <= {s["chave"] for s in r["sinais"]}
    assert r["nivel"] == "atencao"


@pytest.mark.django_db
def test_nivel_observar_com_um_sinal(medida, agente):
    Evento.objects.create(medida=medida, tipo="visita", autor=agente, ocorrido_em=AGORA - timedelta(days=3),
                          visita_encontrada=True, visita_procurou=True)
    assert calcular_sinais(medida, AGORA)["nivel"] == "observar"


@pytest.mark.django_db
def test_quadro_imparcial(medida):
    _tec(medida, 9, quem_aproximou="submetida", quem_afastou="submetida")
    _tec(medida, 3, quem_aproximou="submetida", quem_afastou="protegida")
    assert calcular_sinais(medida, AGORA)["imparcial"] == {
        "submetida_entrou": 2, "protegida_entrou": 0, "afastou_apos_aviso": 1}


# ---------- resumo ----------
SINAIS = {
    "nivel": "atencao", "contagem_30d": 5, "aviso": AVISO,
    "sinais": [{"chave": "reiteracao", "titulo": "Aproximações repetidas", "detalhe": "5 em 30 dias", "datas": []},
               {"chave": "mesma_area", "titulo": "Mesma área", "detalhe": "4 a até 300 m", "datas": []}],
    "imparcial": {"submetida_entrou": 5, "protegida_entrou": 0, "afastou_apos_aviso": 4},
}


@pytest.fixture(autouse=True)
def _limpa_cache():
    resumo_ia._cache.clear()


def test_resumo_automatico_sem_chave(monkeypatch):
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    monkeypatch.setattr(resumo_ia, "_chamar_claude", lambda c: pytest.fail("não deveria chamar a IA"))
    r = resumo_ia.resumir(SINAIS)
    assert r["origem"] == "automatico"
    assert r["texto"].startswith("5 aproximações em 30 dias, com aproximações repetidas e mesma área.")


def test_resumo_por_ia_manda_so_o_agregado_e_usa_cache(monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "chave-de-teste")
    enviados = []
    monkeypatch.setattr(resumo_ia, "_chamar_claude", lambda c: enviados.append(c) or "Resumo da IA.")
    assert resumo_ia.resumir(SINAIS) == {"texto": "Resumo da IA.", "origem": "ia"}
    assert resumo_ia.resumir(SINAIS)["origem"] == "ia"
    assert len(enviados) == 1
    assert "datas" not in enviados[0] and "chave" not in enviados[0]


def test_resumo_cai_no_automatico_se_a_ia_falhar(monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "chave-de-teste")

    def falha(_):
        raise TimeoutError("sem rede")

    monkeypatch.setattr(resumo_ia, "_chamar_claude", falha)
    assert resumo_ia.resumir(SINAIS)["origem"] == "automatico"


# ---------- endpoint ----------
def test_endpoint_sinais_audita_e_devolve_resumo(client_painel, caso_completo, monkeypatch):
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    r = client_painel.get(f"/api/painel/casos/{caso_completo.id}/sinais")
    assert r.status_code == 200
    corpo = r.json()
    assert set(corpo) == {"nivel", "sinais", "contagem_30d", "imparcial", "aviso", "resumo"}
    assert corpo["aviso"] == AVISO and corpo["resumo"]["origem"] == "automatico"
    assert RegistroAcesso.objects.filter(acao="ver_sinais", alvo_id=str(caso_completo.id)).exists()


def test_submetida_nao_alcanca_sinais(client_submetida, medida):
    assert client_submetida.get(f"/api/painel/casos/{medida.id}/sinais").status_code in (401, 403)
