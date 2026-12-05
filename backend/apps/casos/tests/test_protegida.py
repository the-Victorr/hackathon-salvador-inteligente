from conftest import _json

from apps.casos.models import Evento


def test_minha_medida(client_protegida, medida):
    d = client_protegida.get("/api/protegida/minha-medida").json()
    assert d["numero"] == "0012" and d["raio_m"] == 300 and d["situacao"] == "ativa"


def test_avisos_lista_so_tecnicos_ao_vivo(client_protegida, caso_completo):
    Evento.objects.create(medida=caso_completo, tipo="evento_tecnico", retroativo=True, texto="retro")
    avisos = client_protegida.get("/api/protegida/avisos").json()
    assert len(avisos) == 1 and set(avisos[0]) == {"id", "ocorrido_em", "confianca", "resposta"}


def test_responder_aviso(client_protegida, caso_completo):
    ev = Evento.objects.get(tipo="evento_tecnico")
    r = _json(client_protegida, f"/api/protegida/avisos/{ev.id}/resposta", {"resposta": "segura"})
    assert r.status_code == 200
    ev.refresh_from_db()
    assert ev.resposta_protegida == "segura"


def test_resposta_invalida(client_protegida, caso_completo):
    ev = Evento.objects.get(tipo="evento_tecnico")
    assert _json(client_protegida, f"/api/protegida/avisos/{ev.id}/resposta", {"resposta": "talvez"}).status_code == 422


def test_emergencia_cria_evento(client_protegida, medida):
    assert client_protegida.post("/api/protegida/emergencia").status_code == 201
    ev = Evento.objects.get(tipo="emergencia")
    assert ev.medida == medida and ev.avaliacao == "pendente"


def test_relato_da_protegida(client_protegida, medida):
    _json(client_protegida, "/api/protegida/relatos", {"texto": "Vi ele de longe"})
    itens = client_protegida.get("/api/protegida/relatos").json()
    assert [i["texto"] for i in itens] == ["Vi ele de longe"] and itens[0]["origem"] == "protegida"


def test_relato_vazio_recusado(client_protegida, medida):
    assert _json(client_protegida, "/api/protegida/relatos", {"texto": "   "}).status_code == 422


def test_emergencia_repetida_nao_duplica(client_protegida, medida):
    r1 = client_protegida.post("/api/protegida/emergencia")
    r2 = client_protegida.post("/api/protegida/emergencia")
    assert r1.status_code == r2.status_code == 201 and r1.json()["id"] == r2.json()["id"]
    assert Evento.objects.filter(tipo="emergencia").count() == 1
