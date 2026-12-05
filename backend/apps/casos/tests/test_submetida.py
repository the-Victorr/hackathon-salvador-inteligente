from conftest import _json

from apps.casos.models import Evento


def test_obrigacoes(client_submetida, medida):
    d = client_submetida.get("/api/submetida/obrigacoes").json()
    assert d["numero"] == "0012" and d["raio_m"] == 300 and len(d["obrigacoes"]) >= 3


def test_relato_marcado_com_origem(client_submetida, medida):
    _json(client_submetida, "/api/submetida/relatos", {"texto": "passei pelo shopping"})
    ev = Evento.objects.get(tipo="relato")
    assert ev.origem_relato == "submetida" and ev.medida == medida


def test_avisos_so_os_enviados(client_submetida, caso_completo):
    Evento.objects.create(medida=caso_completo, tipo="evento_tecnico", avisado_submetida=False, texto="nao enviado")
    assert len(client_submetida.get("/api/submetida/avisos").json()) == 1


def test_historico_usa_data_local(client_submetida, medida):
    from datetime import datetime, timezone as tz

    # 23:30 na Bahia = 02:30 UTC do dia seguinte
    Evento.objects.create(medida=medida, tipo="evento_tecnico", avisado_submetida=True,
                          ocorrido_em=datetime(2026, 11, 18, 2, 30, tzinfo=tz.utc), texto="x")
    assert client_submetida.get("/api/submetida/avisos").json() == [{"data": "2026-11-17"}]
