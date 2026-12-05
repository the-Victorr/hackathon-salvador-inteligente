import json
from datetime import timedelta

import pytest
from django.utils import timezone

from apps.casos.models import EncontroReeducacao
from apps.seguranca.models import RegistroAcesso
from conftest import _json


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
