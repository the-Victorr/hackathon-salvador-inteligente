from apps.contas.models import Usuario
from apps.seguranca.auditoria import registrar_acesso
from apps.seguranca.models import RegistroAcesso


def test_registrar_acesso_grava_quem_o_que_quando(db):
    agente = Usuario.objects.create_user("agente_t", password="x", papel="painel")
    alvo = Usuario.objects.create_user("alvo_t", password="x", papel="protegida")
    registrar_acesso(agente, "abrir_caso", alvo)
    r = RegistroAcesso.objects.get()
    assert (r.usuario, r.acao, r.alvo_tipo, r.alvo_id) == (agente, "abrir_caso", "usuario", str(alvo.id))
    assert r.em is not None
