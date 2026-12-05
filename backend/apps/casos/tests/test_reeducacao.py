import json
from datetime import timedelta

import pytest
from django.utils import timezone

from apps.casos.models import CheckinReeducacao, EncontroReeducacao
from apps.seguranca.models import RegistroAcesso
from conftest import _json

PONTO = (-12.985, -38.48)  # mesmo centro de referência fictício da semente


def _com_ponto(medida, quando, presenca="pendente"):
    return EncontroReeducacao.objects.create(medida=medida, inicio=quando, tema="Encontro", local="Centro (fictício)",
                                             ponto_lat=PONTO[0], ponto_lon=PONTO[1], presenca=presenca)


def _encontros(medida, presencas, futuros=2):
    agora = timezone.now()
    out = []
    for k, p in enumerate(presencas):
        out.append(EncontroReeducacao.objects.create(medida=medida, inicio=agora - timedelta(weeks=len(presencas) - k),
                                                     tema=f"Tema {k}", local="Centro (fictício)", presenca=p))
    for k in range(futuros):
        out.append(EncontroReeducacao.objects.create(medida=medida, inicio=agora + timedelta(weeks=k + 1),
                                                     tema=f"Futuro {k}", local="Centro (fictício)"))
    return out


@pytest.fixture
def com_encontros(medida, outra_medida):
    _encontros(outra_medida, ["ausente"], futuros=1)
    return _encontros(medida, ["presente", "presente", "ausente", "presente"])


def test_submetida_ve_so_os_proprios_encontros(client_submetida, com_encontros):
    r = client_submetida.get("/api/submetida/reeducacao")
    assert r.status_code == 200
    corpo = r.json()
    assert corpo["realizados"] == 3 and corpo["previstos_ate_hoje"] == 4 and corpo["total"] == 6
    assert corpo["adesao_pct"] == 75
    assert corpo["proximo"]["tema"] == "Futuro 0"
    assert {e["tema"] for e in corpo["encontros"]} == {f"Tema {k}" for k in range(4)} | {"Futuro 0", "Futuro 1"}


def test_reeducacao_da_submetida_nada_da_protegida(client_submetida, com_encontros, medida):
    corpo = json.dumps(client_submetida.get("/api/submetida/reeducacao").json(), ensure_ascii=False)
    assert medida.protegida.nome not in corpo and medida.protegida.bairro not in corpo


def test_sem_encontros_vem_vazio(client_submetida, medida):
    corpo = client_submetida.get("/api/submetida/reeducacao").json()
    assert corpo == {"realizados": 0, "previstos_ate_hoje": 0, "total": 0, "adesao_pct": None, "proximo": None,
                     "encontros": []}


def test_painel_ve_adesao_e_audita(client_painel, com_encontros, medida):
    corpo = client_painel.get(f"/api/painel/casos/{medida.id}/reeducacao").json()
    assert corpo["adesao_pct"] == 75
    assert RegistroAcesso.objects.filter(acao="ver_reeducacao", alvo_id=str(medida.id)).exists()


def test_painel_marca_presenca_e_adesao_muda(client_painel, com_encontros, medida):
    faltou = com_encontros[2]
    r = _json(client_painel, f"/api/painel/reeducacao/{faltou.id}/presenca", {"presenca": "presente"})
    assert r.status_code == 200 and r.json()["adesao_pct"] == 100
    faltou.refresh_from_db()
    assert faltou.presenca == "presente"
    assert RegistroAcesso.objects.filter(acao="marcar_presenca_reeducacao", alvo_id=str(medida.id)).exists()


def test_nao_marca_presenca_em_encontro_futuro(client_painel, com_encontros):
    futuro = com_encontros[-1]
    r = _json(client_painel, f"/api/painel/reeducacao/{futuro.id}/presenca", {"presenca": "presente"})
    assert r.status_code == 409


def test_presenca_de_encontro_inexistente_e_404(client_painel, com_encontros):
    assert _json(client_painel, "/api/painel/reeducacao/999999/presenca", {"presenca": "ausente"}).status_code == 404


def test_presenca_so_aceita_presente_ou_ausente(client_painel, com_encontros):
    r = _json(client_painel, f"/api/painel/reeducacao/{com_encontros[0].id}/presenca", {"presenca": "pendente"})
    assert r.status_code == 422


def test_submetida_nao_marca_presenca(client_submetida, com_encontros):
    r = _json(client_submetida, f"/api/painel/reeducacao/{com_encontros[0].id}/presenca", {"presenca": "presente"})
    assert r.status_code in (401, 403)


# --- Check-in de presença (a própria pessoa submetida bate o ponto) ---

def _checkin(client, encontro_id, lat, lon, selfie=""):
    return _json(client, f"/api/submetida/reeducacao/{encontro_id}/checkin", {"lat": lat, "lon": lon, "selfie": selfie})


def test_checkin_no_local_e_na_hora_marca_presente(client_submetida, medida):
    e = _com_ponto(medida, timezone.now())
    r = _checkin(client_submetida, e.id, PONTO[0], PONTO[1])
    assert r.status_code == 200
    e.refresh_from_db()
    assert e.presenca == "presente"
    assert CheckinReeducacao.objects.filter(encontro=e, dentro=True).count() == 1


def test_checkin_longe_nao_marca_presente(client_submetida, medida):
    e = _com_ponto(medida, timezone.now())
    r = _checkin(client_submetida, e.id, -12.965, -38.48)  # ~2 km ao norte
    assert r.status_code == 200
    e.refresh_from_db()
    assert e.presenca == "pendente"
    c = CheckinReeducacao.objects.get(encontro=e)
    assert c.dentro is False and c.distancia_m > 200


def test_checkin_fora_da_janela_nao_marca_presente(client_submetida, medida):
    e = _com_ponto(medida, timezone.now() - timedelta(weeks=1))  # já passou da janela
    r = _checkin(client_submetida, e.id, PONTO[0], PONTO[1])
    assert r.status_code == 200
    e.refresh_from_db()
    assert e.presenca == "pendente"


def test_checkin_nunca_marca_ausente(client_submetida, medida):
    e = _com_ponto(medida, timezone.now() - timedelta(weeks=1))
    _checkin(client_submetida, e.id, -12.9, -38.4)  # longe e fora da janela
    e.refresh_from_db()
    assert e.presenca != "ausente"


def test_checkin_nao_rebaixa_presenca_ja_marcada(client_submetida, medida):
    e = _com_ponto(medida, timezone.now(), presenca="presente")
    _checkin(client_submetida, e.id, -12.9, -38.4)  # longe: não deveria mudar nada
    e.refresh_from_db()
    assert e.presenca == "presente"


def test_checkin_so_no_proprio_encontro(client_submetida, outra_medida):
    e = _com_ponto(outra_medida, timezone.now())
    assert _checkin(client_submetida, e.id, PONTO[0], PONTO[1]).status_code == 404


def test_checkin_sem_ponto_e_409(client_submetida, medida):
    e = EncontroReeducacao.objects.create(medida=medida, inicio=timezone.now(), tema="X", local="Y")
    assert _checkin(client_submetida, e.id, PONTO[0], PONTO[1]).status_code == 409


def test_checkin_recusa_coordenada_invalida(client_submetida, medida):
    e = _com_ponto(medida, timezone.now())
    assert _checkin(client_submetida, e.id, 999, -38.48).status_code == 422


def test_submetida_ve_ponto_e_janela_de_checkin(client_submetida, medida):
    _com_ponto(medida, timezone.now())
    enc = client_submetida.get("/api/submetida/reeducacao").json()["encontros"][0]
    assert enc["ponto_lat"] == PONTO[0] and enc["ponto_lon"] == PONTO[1]
    assert enc["checkin_aberto"] is True


def test_checkin_nao_vaza_dado_da_protegida(client_submetida, medida):
    e = _com_ponto(medida, timezone.now())
    corpo = json.dumps(_checkin(client_submetida, e.id, PONTO[0], PONTO[1]).json(), ensure_ascii=False)
    assert medida.protegida.nome not in corpo and medida.protegida.bairro not in corpo
