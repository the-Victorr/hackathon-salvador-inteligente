from datetime import timedelta


def test_inatividade_15_min(client_painel, freezer):
    freezer.tick(timedelta(seconds=901))
    assert client_painel.get("/api/painel/ping").status_code == 401


def test_leitura_sem_acao_nao_renova(client_painel, freezer):
    freezer.tick(timedelta(seconds=600))
    assert client_painel.get("/api/painel/ping").status_code == 200
    freezer.tick(timedelta(seconds=301))
    assert client_painel.get("/api/painel/ping").status_code == 401


def test_renovar_mantem_sessao(client_painel, freezer):
    freezer.tick(timedelta(seconds=840))
    assert client_painel.post("/api/painel/sessao/renovar").status_code == 200
    freezer.tick(timedelta(seconds=840))
    assert client_painel.get("/api/painel/ping").status_code == 200


def test_acao_do_usuario_renova(client_painel, freezer):
    freezer.tick(timedelta(seconds=840))
    client_painel.get("/api/painel/ping", headers={"X-Acao-Usuario": "1"})
    freezer.tick(timedelta(seconds=840))
    assert client_painel.get("/api/painel/ping").status_code == 200


def test_celular_nao_expira_em_15_min(client_protegida, freezer):
    freezer.tick(timedelta(hours=2))
    assert client_protegida.get("/api/protegida/ping").status_code == 200


def test_guarnicao_expira_em_15_min(client_guarnicao, freezer):
    freezer.tick(timedelta(seconds=600))
    assert client_guarnicao.get("/api/guarnicao/ping").status_code == 200
    freezer.tick(timedelta(seconds=301))
    assert client_guarnicao.get("/api/guarnicao/ping").status_code == 401


def test_guarnicao_acao_renova(client_guarnicao, freezer):
    freezer.tick(timedelta(seconds=840))
    client_guarnicao.get("/api/guarnicao/ping", headers={"X-Acao-Usuario": "1"})
    freezer.tick(timedelta(seconds=840))
    assert client_guarnicao.get("/api/guarnicao/ping").status_code == 200
