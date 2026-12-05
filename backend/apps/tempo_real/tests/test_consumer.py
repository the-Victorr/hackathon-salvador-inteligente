import pytest
from asgiref.sync import sync_to_async
from channels.layers import get_channel_layer
from channels.testing import WebsocketCommunicator
from django.test import Client

from config.asgi import application

pytestmark = pytest.mark.django_db(transaction=True)


def _cookie(client: Client) -> bytes:
    return f"sessionid={client.cookies['sessionid'].value}".encode()


async def _conectar(client):
    com = WebsocketCommunicator(application, "/ws/", headers=[(b"cookie", _cookie(client)), (b"origin", b"http://localhost")])
    ok, _ = await com.connect()
    return com, ok


@pytest.fixture
def clientes(django_db_setup, django_db_blocker):
    from conftest import SENHA, TOTP_TESTE
    from apps.contas.models import Pessoa, Usuario
    from apps.contas.totp import codigo_atual, garantir_totp

    with django_db_blocker.unblock():
        out = {}
        for nome, papel in (("ana", "protegida"), ("carlos", "submetida"), ("agente", "painel"), ("guarnicao1", "guarnicao"),
                            ("guarnicao2", "guarnicao")):
            u = Usuario.objects.create_user(nome, password=SENHA, papel=papel)
            Pessoa.objects.create(nome=nome.title(), bairro="Centro", usuario=u)
            c = Client()
            c.post("/api/entrar", {"usuario": nome, "senha": SENHA}, content_type="application/json")
            if papel in ("painel", "guarnicao") and nome != "guarnicao2":
                garantir_totp(u, TOTP_TESTE)
                c.post("/api/entrar/otp", {"codigo": codigo_atual(TOTP_TESTE)}, content_type="application/json")
            out[nome] = (u, c)
        return out


async def test_consumer_recebe_so_o_proprio_grupo(clientes):
    (ana, ca), (_, cc) = clientes["ana"], clientes["carlos"]
    wa, ok_a = await _conectar(ca)
    wc, ok_c = await _conectar(cc)
    assert ok_a and ok_c
    await get_channel_layer().group_send(f"u.{ana.id}", {"type": "enviar", "payload": {"tipo": "teste"}})
    assert await wa.receive_json_from() == {"tipo": "teste"}
    assert await wc.receive_nothing()
    await wa.disconnect()
    await wc.disconnect()


async def test_painel_recebe_grupo_painel(clientes):
    _, cp = clientes["agente"]
    wp, ok = await _conectar(cp)
    assert ok
    await get_channel_layer().group_send("painel", {"type": "enviar", "payload": {"tipo": "evento"}})
    assert (await wp.receive_json_from())["tipo"] == "evento"
    await wp.disconnect()


async def test_anonimo_recusado(db):
    com = WebsocketCommunicator(application, "/ws/", headers=[(b"origin", b"http://localhost")])
    ok, _ = await com.connect()
    assert not ok


async def test_origem_estranha_recusada(clientes):
    _, ca = clientes["ana"]
    com = WebsocketCommunicator(application, "/ws/", headers=[(b"cookie", _cookie(ca)), (b"origin", b"http://malicioso.example")])
    ok, _ = await com.connect()
    assert not ok


async def test_ping_responde_pong(clientes):
    wa, _ = await _conectar(clientes["ana"][1])
    await wa.send_json_to({"tipo": "ping"})
    assert await wa.receive_json_from() == {"tipo": "pong"}
    await wa.disconnect()


async def test_mensagem_que_nao_e_ping_fecha(clientes):
    wa, _ = await _conectar(clientes["ana"][1])
    await wa.send_json_to({"tipo": "me_diga_onde_ela_esta"})
    saida = await wa.receive_output()
    assert saida["type"] == "websocket.close" and saida["code"] == 4400


async def test_painel_desconectado_quando_sessao_cai(clientes):
    _, cp = clientes["agente"]
    wp, ok = await _conectar(cp)
    assert ok
    await sync_to_async(cp.post)("/api/sair", headers={"X-CSRFToken": cp.cookies.get("csrftoken").value if cp.cookies.get("csrftoken") else ""})
    await wp.send_json_to({"tipo": "ping"})
    saida = await wp.receive_output()
    assert saida["type"] == "websocket.close" and saida["code"] == 4401


async def test_guarnicao_sem_otp_recusada(clientes):
    _, cg = clientes["guarnicao2"]  # entrou só com a senha
    _, ok = await _conectar(cg)
    assert not ok


async def test_guarnicao_ouve_o_proprio_grupo_e_nao_o_painel(clientes):
    g, cg = clientes["guarnicao1"]
    wg, ok = await _conectar(cg)
    assert ok
    await get_channel_layer().group_send("painel", {"type": "enviar", "payload": {"tipo": "evento"}})
    assert await wg.receive_nothing()
    await get_channel_layer().group_send(f"u.{g.id}", {"type": "enviar", "payload": {"tipo": "agenda"}})
    assert (await wg.receive_json_from())["tipo"] == "agenda"
    await wg.disconnect()
