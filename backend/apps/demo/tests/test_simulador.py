from datetime import timedelta

import pytest
from django.utils import timezone

from apps.casos.indicadores import recorrencia
from apps.casos.models import Evento, Medida
from apps.demo.models import DemoEstado, FilaOffline
from apps.demo.semente import hash_semente, semear
from apps.demo.simulador import aplicar, avancar, carregar_trajeto, iniciar_cenario, mudar_falha

HASH_ESPERADO = "8b5a838601bda8bf"


@pytest.fixture
def demo(db, despachos, settings):
    settings.GUARDA_SENHA_DEMO = "senha-demo-teste"
    settings.GUARDA_TOTP_AGENTE = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP"
    semear(limpar=True)
    return despachos


@pytest.fixture
def rodar_cenario(demo, freezer):
    def _rodar(cenario, velocidade=20, falhas=(), extra_s=5):
        agora = timezone.now()
        iniciar_cenario(cenario, velocidade, agora)
        duracao = carregar_trajeto(cenario)["duracao_s"]
        t_real = 0.0
        pendentes = sorted(falhas, key=lambda f: f[2])
        ligadas = []
        while True:
            for ator, tipo, liga, desliga in list(pendentes):
                if t_real >= liga:
                    mudar_falha(ator, tipo, True, timezone.now())
                    pendentes.remove((ator, tipo, liga, desliga))
                    ligadas.append((ator, tipo, desliga))
            for ator, tipo, desliga in list(ligadas):
                if t_real >= desliga:
                    mudar_falha(ator, tipo, False, timezone.now())
                    ligadas.remove((ator, tipo, desliga))
            estado = DemoEstado.carregar()
            aplicar(avancar(estado, 0.5, timezone.now()), estado, timezone.now())
            estado.save()
            freezer.tick(timedelta(seconds=0.5))
            t_real += 0.5
            if estado.t_sim >= duracao and not pendentes and not ligadas:
                extra_s -= 0.5
                if extra_s <= 0:
                    return
            assert t_real < 1200, "cenário não terminou"

    return _rodar


def test_avancar_respeita_velocidade_longe_do_encontro(demo):
    iniciar_cenario("A", 20, timezone.now())
    estado = DemoEstado.carregar()
    avancar(estado, 0.5, timezone.now())
    assert estado.t_sim == 10


def test_pausado_nao_avanca_mas_emite(demo):
    iniciar_cenario("A", 20, timezone.now())
    estado = DemoEstado.carregar()
    estado.pausado = True
    amostras = avancar(estado, 0.5, timezone.now())
    assert estado.t_sim == 0 and {a.ator for a in amostras} == {"protegida", "submetida"}


def test_sem_cenario_nao_emite(demo):
    assert avancar(DemoEstado.carregar(), 0.5, timezone.now()) == []


def test_cenario_A_gera_um_evento_tecnico_ao_vivo(rodar_cenario):
    rodar_cenario("A")
    evs = Evento.objects.filter(tipo="evento_tecnico", medida__numero="0012", recebido_em__gte=timezone.now() - timedelta(hours=1))
    assert evs.count() == 1 and not evs[0].retroativo and evs[0].avisado_submetida


def test_cenario_A_avisa_os_dois_celulares(rodar_cenario, demo):
    rodar_cenario("A")
    tipos = {d.payload["tipo"] for d in demo}
    assert {"aviso_aproximacao", "aviso_afastamento", "evento"} <= tipos


def test_cenario_R_offline_gera_retroativo(rodar_cenario, demo):
    rodar_cenario("R", falhas=[("submetida", "sem_internet", 5, 150)])
    ev = Evento.objects.get(tipo="evento_tecnico", medida__numero="0012", recebido_em__gte=timezone.now() - timedelta(hours=1))
    assert ev.retroativo and "sem conexão" in ev.texto
    assert not any(d.payload["tipo"] in ("aviso_aproximacao", "aviso_afastamento") for d in demo)
    assert FilaOffline.objects.count() == 0


def test_indisponivel_cria_lacuna(rodar_cenario):
    rodar_cenario("C", falhas=[("submetida", "indisponivel", 5, 200)])
    assert Evento.objects.filter(tipo="lacuna", medida__numero="0012").exists()


def test_gps_impreciso_baixa_confianca(rodar_cenario):
    rodar_cenario("A", falhas=[("protegida", "gps_impreciso", 0, 120)])
    ev = Evento.objects.filter(tipo="evento_tecnico", medida__numero="0012").latest("recebido_em")
    assert ev.confianca == "baixa"


def test_cenario_B_marca_recorrencia(rodar_cenario):
    rodar_cenario("B")
    assert recorrencia(Medida.objects.get(numero="0012"), timezone.now())


def test_semente_deterministica_48_casos(demo):
    assert Medida.objects.count() == 48
    primeiro = hash_semente()
    semear(limpar=True)
    assert hash_semente() == primeiro == HASH_ESPERADO


def test_semente_mantem_usuarios_e_sessoes(demo):
    from apps.contas.models import Usuario

    ids = set(Usuario.objects.values_list("id", flat=True))
    semear(limpar=True)
    assert set(Usuario.objects.values_list("id", flat=True)) == ids


def test_semente_hoje(demo):
    from apps.casos.agenda import agenda_do_dia, dias_atraso
    from apps.casos.comunicacoes import a_preparar
    from apps.casos.models import ComunicacaoJudiciario

    hoje = timezone.localdate()
    agenda = agenda_do_dia(hoje)
    assert len(agenda) == 11
    assert sum(v.situacao != "pendente" for v in agenda) == 6
    assert sum(dias_atraso(v, hoje) > 0 for v in agenda) == 1
    assert sum(v.motivo == "extra_alerta" for v in agenda) == 1
    assert all(v.medida.numero != "0012" for v in agenda)
    assert all(v.registro_id for v in agenda if v.situacao != "pendente")
    assert a_preparar() == []
    assert ComunicacaoJudiciario.objects.filter(situacao="enviada").count() == 1


def test_semente_situacoes(demo):
    from collections import Counter

    assert Counter(Medida.objects.values_list("situacao", flat=True)) == {"acompanhando": 40, "recebida": 5, "encerrada": 3}
    assert not Medida.objects.filter(situacao="recebida", ativa=True).exists()
    assert sorted(Medida.objects.filter(situacao="recebida").values_list("numero", flat=True)) == [
        "0044", "0045", "0046", "0047", "0048"]
    assert not Evento.objects.filter(medida__situacao="recebida").exists()


def test_semente_guarnicoes_e_usuarios(demo):
    from django_otp.plugins.otp_totp.models import TOTPDevice

    from apps.casos.models import Guarnicao

    assert list(Guarnicao.objects.values_list("nome", flat=True)) == ["Guarnição Lilás 1", "Guarnição Lilás 2", "Guarnição Lilás 3"]
    g1 = Guarnicao.objects.get(nome="Guarnição Lilás 1")
    assert g1.usuario.username == "guarnicao1" and g1.usuario.papel == "guarnicao"
    assert TOTPDevice.objects.filter(user=g1.usuario, confirmed=True).exists()
    assert Guarnicao.objects.get(nome="Guarnição Lilás 3").usuario is None
    m = Medida.objects.get(numero="0012")
    assert (m.guarnicao, m.local_visita, m.situacao) == (g1, "Casa da mãe · Brotas", "acompanhando")
    assert not Medida.objects.filter(situacao="acompanhando", guarnicao__isnull=True).exists()


def test_cenario_A_puxa_visita_extra_na_lilas_1(rodar_cenario, demo):
    from apps.casos.models import VisitaPlanejada

    rodar_cenario("A")
    v = VisitaPlanejada.objects.get(medida__numero="0012", motivo="extra_alerta")
    assert (v.guarnicao.nome, v.situacao, v.data) == ("Guarnição Lilás 1", "pendente", timezone.localdate())
    assert v.evento_origem.tipo == "evento_tecnico"
    g1 = v.guarnicao.usuario_id
    assert any(d.grupo == f"u.{g1}" and d.payload["tipo"] == "agenda" for d in demo)


def test_cenario_C_nao_puxa_visita(rodar_cenario):
    from apps.casos.models import VisitaPlanejada

    rodar_cenario("C")
    assert not VisitaPlanejada.objects.filter(medida__numero="0012", motivo="extra_alerta").exists()


def test_cenario_R_retroativo_nao_puxa_visita(rodar_cenario):
    from apps.casos.models import VisitaPlanejada

    rodar_cenario("R", falhas=[("submetida", "sem_internet", 5, 150)])
    assert not VisitaPlanejada.objects.filter(medida__numero="0012", motivo="extra_alerta").exists()


def test_reiniciar_apaga_extras_e_comunicacoes(rodar_cenario):
    from apps.casos.comunicacoes import abrir_rascunho
    from apps.casos.models import ComunicacaoJudiciario, VisitaPlanejada

    rodar_cenario("A")
    abrir_rascunho(Medida.objects.get(numero="0012"), None, timezone.now())
    semear(limpar=True)
    assert not ComunicacaoJudiciario.objects.filter(situacao="rascunho").exists()
    assert not VisitaPlanejada.objects.filter(medida__numero="0012").exists()


def test_trajetos_dentro_do_recorte_do_mapa():
    for c in "ABCR":
        for pontos in carregar_trajeto(c)["atores"].values():
            for _, lat, lon, _ in pontos:
                assert -13.02 <= lat <= -12.86 and -38.54 <= lon <= -38.30


def test_semente_recusa_senha_fraca(db, settings):
    from django.core.exceptions import ValidationError

    settings.GUARDA_SENHA_DEMO = "123456"
    with pytest.raises(ValidationError):
        semear(limpar=True)


def test_carregar_estado_resiste_a_corrida_com_o_simulador(db, monkeypatch):
    """O simulador (outro processo) pode criar o estado entre a busca e a criação: não pode dar erro 500."""
    DemoEstado.objects.create(pk=1)
    monkeypatch.setattr(DemoEstado.objects, "filter", lambda *a, **k: DemoEstado.objects.none())
    assert DemoEstado.carregar().pk == 1
    assert DemoEstado.carregar(travar=True).pk == 1


def test_cenario_B_registro_imparcial_aponta_ele(rodar_cenario):
    rodar_cenario("B")
    ev = Evento.objects.filter(tipo="evento_tecnico", medida__numero="0012").latest("ocorrido_em")
    assert ev.quem_aproximou == "submetida"
    assert ev.encerrado_em is not None and ev.quem_afastou == "submetida"
