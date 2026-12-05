import pytest


@pytest.mark.parametrize("porta", ["/api/submetida/ping", "/api/painel/ping"])
def test_protegida_nao_abre_outras_portas(client_protegida, porta):
    assert client_protegida.get(porta).status_code in (401, 403)


@pytest.mark.parametrize("porta", ["/api/protegida/ping", "/api/painel/ping"])
def test_submetida_nao_abre_outras_portas(client_submetida, porta):
    assert client_submetida.get(porta).status_code in (401, 403)


@pytest.mark.parametrize("porta", ["/api/protegida/ping", "/api/submetida/ping"])
def test_painel_nao_abre_portas_dos_celulares(client_painel, porta):
    assert client_painel.get(porta).status_code in (401, 403)


def test_cada_um_abre_a_sua(client_protegida, client_submetida, client_painel):
    assert client_protegida.get("/api/protegida/ping").status_code == 200
    assert client_submetida.get("/api/submetida/ping").status_code == 200
    assert client_painel.get("/api/painel/ping").status_code == 200


def test_anonimo_nao_abre_nada(client, db):
    for porta in ["/api/protegida/ping", "/api/submetida/ping", "/api/painel/ping", "/api/guarnicao/ping", "/api/eu"]:
        assert client.get(porta).status_code == 401


@pytest.mark.parametrize("porta", ["/api/protegida/ping", "/api/submetida/ping", "/api/painel/ping"])
def test_guarnicao_nao_abre_outras_portas(client_guarnicao, porta):
    assert client_guarnicao.get(porta).status_code in (401, 403)


@pytest.mark.parametrize("cliente", ["client_painel", "client_protegida", "client_submetida"])
def test_outros_nao_abrem_porta_da_guarnicao(request, cliente):
    assert request.getfixturevalue(cliente).get("/api/guarnicao/ping").status_code in (401, 403)


def test_guarnicao_abre_a_sua(client_guarnicao):
    assert client_guarnicao.get("/api/guarnicao/ping").status_code == 200
