from conftest import SENHA, _json


def test_sem_cadastro_aberto(client):
    assert client.post("/api/cadastro").status_code == 404


def test_senha_errada_401(client, ana):
    assert _json(client, "/api/entrar", {"usuario": "ana", "senha": "errada"}).status_code == 401


def test_painel_sem_otp_bloqueado(client, agente):
    _json(client, "/api/entrar", {"usuario": "agente", "senha": SENHA})
    assert client.get("/api/painel/ping").status_code == 401


def test_otp_errado_nao_entra(client, agente):
    _json(client, "/api/entrar", {"usuario": "agente", "senha": SENHA})
    assert _json(client, "/api/entrar/otp", {"codigo": "000000"}).status_code == 401
    assert client.get("/api/painel/ping").status_code == 401


def test_painel_com_otp_entra(client_painel):
    assert client_painel.get("/api/painel/ping").status_code == 200


def test_axes_bloqueia_apos_5_erros(client, ana):
    for _ in range(5):
        _json(client, "/api/entrar", {"usuario": "ana", "senha": "errada"})
    assert _json(client, "/api/entrar", {"usuario": "ana", "senha": SENHA}).status_code == 429


def test_eu_rotulo_protegida(client_protegida):
    assert client_protegida.get("/api/eu").json()["rotulo_identidade"] == "Você é: Ana, protegida (fictícia)"


def test_eu_rotulo_submetida(client_submetida):
    assert client_submetida.get("/api/eu").json()["rotulo_identidade"] == (
        "Você é: Carlos, pessoa submetida à medida (fictício)"
    )


def test_sair(client_protegida):
    client_protegida.post("/api/sair")
    assert client_protegida.get("/api/protegida/ping").status_code == 401


def test_csrf_entrega_cookie(client, db):
    r = client.get("/api/csrf")
    assert r.status_code == 200 and "csrftoken" in r.cookies


def test_login_exige_csrf_no_navegador(db, ana):
    from django.test import Client

    c = Client(enforce_csrf_checks=True)
    assert c.post("/api/entrar", {"usuario": "ana", "senha": SENHA}, content_type="application/json").status_code == 403
    c.get("/api/csrf")
    token = c.cookies["csrftoken"].value
    r = c.post("/api/entrar", {"usuario": "ana", "senha": SENHA}, content_type="application/json", headers={"X-CSRFToken": token})
    assert r.status_code == 200


def test_guarnicao_sem_otp_nao_entra(client, guarnicao_user):
    r = _json(client, "/api/entrar", {"usuario": "guarnicao1", "senha": SENHA})
    assert r.json()["precisa_otp"] is True
    assert client.get("/api/guarnicao/ping").status_code == 401
    assert client.get("/api/eu").status_code == 401


def test_guarnicao_com_otp_entra_e_rotulo(client_guarnicao):
    eu = client_guarnicao.get("/api/eu").json()
    assert eu["papel"] == "guarnicao" and eu["precisa_otp"] is False
    assert eu["rotulo_identidade"] == "Você é: Guarnição Lilás 1, guarnição da equipe de acompanhamento (fictícia)"
