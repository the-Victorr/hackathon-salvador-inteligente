from django.db import connection

from apps.casos.agenda import mudar_situacao


def test_mudar_situacao_liga_e_desliga_ativa(medida):
    mudar_situacao(medida, "recebida")
    medida.refresh_from_db()
    assert (medida.situacao, medida.ativa) == ("recebida", False)
    mudar_situacao(medida, "acompanhando")
    medida.refresh_from_db()
    assert (medida.situacao, medida.ativa) == ("acompanhando", True)
    mudar_situacao(medida, "encerrada")
    medida.refresh_from_db()
    assert (medida.situacao, medida.ativa) == ("encerrada", False)


def test_local_visita_cifrado_no_banco(medida):
    medida.local_visita = "Casa da mãe · Centro"
    medida.save()
    with connection.cursor() as c:
        c.execute("select local_visita from casos_medida where id=%s", [medida.id])
        assert "Casa da mãe" not in c.fetchone()[0]
    medida.refresh_from_db()
    assert medida.local_visita == "Casa da mãe · Centro"


def test_medida_recebida_nao_aparece_para_a_protegida(client_protegida, medida):
    mudar_situacao(medida, "recebida")
    assert client_protegida.get("/api/protegida/minha-medida").status_code == 404


# ---------------- agenda ----------------
from datetime import datetime, timedelta  # noqa: E402

import pytest  # noqa: E402
from django.utils import timezone  # noqa: E402

from apps.casos.agenda import (  # noqa: E402
    Conflito, agenda_do_dia, concluir_pelo_painel, criar_extra, descrever_motivo, dias_atraso, iniciar_acompanhamento,
    puxar_visita_por_alerta, reatribuir, registrar_visita, resumo_7_dias,
)
from apps.casos.models import Evento, Medida, VisitaPlanejada  # noqa: E402
from conftest import _pessoa  # noqa: E402

AGORA = "2026-11-18T18:00:00Z"  # 15:00 em Salvador


def _local(dia, hhmm):
    h, m = map(int, hhmm.split(":"))
    return timezone.make_aware(datetime.combine(dia, datetime.min.time()).replace(hour=h, minute=m))


_seq = iter(range(100, 999))


def _outra(prioridade, g, freq=7):
    n = next(_seq)
    return Medida.objects.create(numero=f"0{n}", vara="1ª Vara Fictícia", prioridade=prioridade, guarnicao=g,
                                 frequencia_visita_dias=freq, protegida=_pessoa(f"P{n} Exemplo", "Centro"),
                                 submetida=_pessoa(f"S{n} Modelo", "Caji"))


def _visita(m, dia, **kw):
    return VisitaPlanejada.objects.create(medida=m, data=dia, guarnicao=kw.pop("guarnicao", m.guarnicao), **kw)


def test_iniciar_cria_primeira_visita_hoje(medida, guarnicoes):
    mudar_situacao(medida, "recebida")
    hoje = timezone.localdate()
    v = iniciar_acompanhamento(medida, prioridade="baixa", frequencia_dias=15, guarnicao=guarnicoes[1],
                               local_visita="Casa · Caji", dia=hoje)
    medida.refresh_from_db()
    assert (v.data, v.motivo, v.situacao, v.guarnicao) == (hoje, "rotina", "pendente", guarnicoes[1])
    assert (medida.situacao, medida.ativa, medida.prioridade) == ("acompanhando", True, "baixa")
    assert (medida.frequencia_visita_dias, medida.guarnicao, medida.local_visita) == (15, guarnicoes[1], "Casa · Caji")


def test_iniciar_duas_vezes_da_conflito_e_uma_visita(medida, guarnicoes):
    mudar_situacao(medida, "recebida")
    hoje = timezone.localdate()
    iniciar_acompanhamento(medida, prioridade="alta", frequencia_dias=2, guarnicao=guarnicoes[0], local_visita="x", dia=hoje)
    with pytest.raises(Conflito):
        iniciar_acompanhamento(medida, prioridade="alta", frequencia_dias=2, guarnicao=guarnicoes[0], local_visita="x", dia=hoje)
    assert VisitaPlanejada.objects.filter(medida=medida).count() == 1


def test_ordem_alerta_manual_atrasada_rotina_por_risco(guarnicoes):
    g1 = guarnicoes[0]
    hoje = timezone.localdate()
    baixa = _visita(_outra("baixa", g1), hoje)
    alta = _visita(_outra("alta", g1), hoje)
    manual = _visita(_outra("baixa", g1), hoje, motivo="extra_manual", nota="pedido")
    atrasada = _visita(_outra("media", g1), hoje - timedelta(days=2))
    alerta = _visita(_outra("baixa", g1), hoje, motivo="extra_alerta")
    feita = _visita(_outra("alta", g1), hoje, situacao="feita", concluida_em=timezone.now())
    assert [v.id for v in agenda_do_dia(hoje, g1)] == [alerta.id, manual.id, atrasada.id, alta.id, baixa.id, feita.id]


def test_concluidas_vao_para_o_fim_pela_hora(guarnicoes):
    g1 = guarnicoes[0]
    hoje = timezone.localdate()
    agora = timezone.now()
    tarde = _visita(_outra("alta", g1), hoje, situacao="feita", concluida_em=agora)
    cedo = _visita(_outra("alta", g1), hoje, situacao="nao_encontrada", concluida_em=agora - timedelta(hours=2))
    pendente = _visita(_outra("baixa", g1), hoje)
    assert [v.id for v in agenda_do_dia(hoje, g1)] == [pendente.id, cedo.id, tarde.id]


def test_atrasada_entra_na_agenda_de_hoje_com_dias(guarnicoes):
    g1 = guarnicoes[0]
    hoje = timezone.localdate()
    atrasada = _visita(_outra("media", g1), hoje - timedelta(days=3))
    _visita(_outra("media", g1), hoje - timedelta(days=1), situacao="feita", concluida_em=timezone.now() - timedelta(days=1))
    _visita(_outra("media", g1), hoje + timedelta(days=1))
    agenda = agenda_do_dia(hoje, g1)
    assert [v.id for v in agenda] == [atrasada.id]
    assert dias_atraso(agenda[0], hoje) == 3


def test_agenda_filtra_por_guarnicao(guarnicoes):
    g1, g2, _ = guarnicoes
    hoje = timezone.localdate()
    v1 = _visita(_outra("alta", g1), hoje)
    v2 = _visita(_outra("alta", g2), hoje)
    assert [v.id for v in agenda_do_dia(hoje, g1)] == [v1.id]
    assert {v.id for v in agenda_do_dia(hoje)} == {v1.id, v2.id}


def test_agenda_ignora_medida_recebida(guarnicoes):
    m = _outra("alta", guarnicoes[0])
    _visita(m, timezone.localdate())
    mudar_situacao(m, "recebida")
    assert agenda_do_dia(timezone.localdate()) == []


def test_descrever_motivo(guarnicoes, freezer):
    freezer.move_to(AGORA)
    g1 = guarnicoes[0]
    hoje = timezone.localdate()
    agora = timezone.now()
    m = _outra("alta", g1)
    tecnico = Evento.objects.create(medida=m, tipo="evento_tecnico", ocorrido_em=_local(hoje - timedelta(days=1), "18:40"))
    v = _visita(m, hoje, motivo="extra_alerta", evento_origem=tecnico)
    assert descrever_motivo(v, agora) == "Aproximação detectada ontem, 18:40, aguardando avaliação"
    tecnico.avaliacao = "descartado"
    tecnico.save()
    assert descrever_motivo(v, agora) == "Aproximação detectada ontem, 18:40"
    relato = Evento.objects.create(medida=m, tipo="relato", ocorrido_em=_local(hoje, "07:15"))
    v.evento_origem = relato
    assert descrever_motivo(v, agora) == "Relato da assistida hoje, 07:15"
    antigo = Evento.objects.create(medida=m, tipo="emergencia", ocorrido_em=_local(hoje - timedelta(days=5), "09:05"))
    v.evento_origem = antigo
    assert descrever_motivo(v, agora) == f"Pedido de ajuda {(hoje - timedelta(days=5)):%d/%m}, 09:05"
    assert descrever_motivo(_visita(m, hoje), agora) == "Rotina · risco alto"
    assert descrever_motivo(_visita(m, hoje, motivo="extra_manual", nota="pedido da assistida"), agora) == (
        "Extra pela equipe: pedido da assistida"
    )
    assert descrever_motivo(_visita(m, hoje - timedelta(days=2), nota="Não encontrada em 16/11"), agora) == (
        "Atrasada 2 dias · Não encontrada em 16/11"
    )
    assert descrever_motivo(_visita(m, hoje - timedelta(days=1)), agora) == "Atrasada 1 dia"


def _registrar(v, usuario, **kw):
    dados = dict(encontrada=True, procurou=False, relato_procura="", descumprimento=False, encaminhamentos=[],
                 observacoes="", agora=timezone.now())
    dados.update(kw)
    return registrar_visita(v, usuario, **dados)


def test_registrar_encontrada_agenda_proxima_pela_frequencia(acomp, guarnicao_user):
    hoje = timezone.localdate()
    v = _visita(acomp, hoje)
    ev = _registrar(v, guarnicao_user, procurou=True, relato_procura="Esteve na porta", descumprimento=True,
                    encaminhamentos=["creas"], observacoes="  Orientada  ")
    v.refresh_from_db()
    assert (ev.tipo, ev.autor, ev.texto, ev.visita_relato_procura) == ("visita", guarnicao_user, "Orientada", "Esteve na porta")
    assert (ev.visita_encontrada, ev.visita_procurou, ev.visita_descumprimento, ev.visita_encaminhamentos) == (
        True, True, True, ["creas"])
    assert (v.situacao, v.registro_id) == ("feita", ev.id) and v.concluida_em is not None
    proxima = VisitaPlanejada.objects.get(medida=acomp, situacao="pendente")
    assert (proxima.data, proxima.motivo, proxima.guarnicao) == (hoje + timedelta(days=2), "rotina", acomp.guarnicao)


def test_registrar_nao_encontrada_volta_amanha_com_nota(acomp, guarnicao_user):
    hoje = timezone.localdate()
    v = _visita(acomp, hoje)
    ev = _registrar(v, guarnicao_user, encontrada=False, procurou=True, descumprimento=True, encaminhamentos=["cras"])
    v.refresh_from_db()
    assert v.situacao == "nao_encontrada"
    assert (ev.visita_encontrada, ev.visita_procurou, ev.visita_descumprimento, ev.visita_encaminhamentos) == (
        False, None, None, [])
    proxima = VisitaPlanejada.objects.get(medida=acomp, situacao="pendente")
    assert (proxima.data, proxima.nota) == (hoje + timedelta(days=1), f"Não encontrada em {hoje:%d/%m}")


def test_registrar_duas_vezes_da_conflito_e_um_evento(acomp, guarnicao_user):
    v = _visita(acomp, timezone.localdate())
    _registrar(v, guarnicao_user)
    with pytest.raises(Conflito):
        _registrar(VisitaPlanejada.objects.get(id=v.id), guarnicao_user)
    assert Evento.objects.filter(medida=acomp, tipo="visita").count() == 1


def test_descumprimento_nao_cria_violacao(acomp, guarnicao_user):
    _registrar(_visita(acomp, timezone.localdate()), guarnicao_user, descumprimento=True)
    assert not Evento.objects.filter(tipo="violacao_confirmada").exists()


def test_proxima_nao_duplica_quando_ja_ha_futura(acomp, guarnicao_user):
    hoje = timezone.localdate()
    _visita(acomp, hoje + timedelta(days=5))
    _registrar(_visita(acomp, hoje), guarnicao_user)
    assert VisitaPlanejada.objects.filter(medida=acomp, situacao="pendente").count() == 1


def test_concluir_pelo_painel_fecha_pendentes_e_agenda_uma(acomp, agente):
    hoje = timezone.localdate()
    _visita(acomp, hoje)
    _visita(acomp, hoje - timedelta(days=2))
    ev = concluir_pelo_painel(acomp, agente, "Visita feita pela equipe", timezone.now())
    assert (ev.tipo, ev.texto, ev.visita_encontrada) == ("visita", "Visita feita pela equipe", None)
    assert VisitaPlanejada.objects.filter(medida=acomp, situacao="feita").count() == 2
    assert list(VisitaPlanejada.objects.filter(medida=acomp, situacao="pendente").values_list("data", flat=True)) == [
        hoje + timedelta(days=2)]


def test_criar_extra_e_conflitos(acomp, outra_medida):
    hoje = timezone.localdate()
    v = criar_extra(acomp, guarnicao=None, nota="pedido da assistida", dia=hoje)
    assert (v.motivo, v.guarnicao, v.nota, v.data) == ("extra_manual", acomp.guarnicao, "pedido da assistida", hoje)
    with pytest.raises(Conflito):
        criar_extra(acomp, guarnicao=None, nota="de novo", dia=hoje)
    mudar_situacao(outra_medida, "recebida")
    with pytest.raises(Conflito):
        criar_extra(outra_medida, guarnicao=acomp.guarnicao, nota="x", dia=hoje)


def test_reatribuir(acomp, guarnicoes):
    v = _visita(acomp, timezone.localdate())
    assert reatribuir(v, guarnicoes[1]) == guarnicoes[0]
    v.refresh_from_db()
    assert v.guarnicao == guarnicoes[1]
    v.situacao = "feita"
    v.save()
    with pytest.raises(Conflito):
        reatribuir(v, guarnicoes[2])


def test_puxar_por_alerta_promove_pendente_existente_e_nao_duplica(acomp):
    hoje = timezone.localdate()
    rotina = _visita(acomp, hoje)
    ev = Evento.objects.create(medida=acomp, tipo="evento_tecnico")
    v = puxar_visita_por_alerta(ev, hoje)
    assert v.id == rotina.id and (v.motivo, v.evento_origem) == ("extra_alerta", ev)
    outro = Evento.objects.create(medida=acomp, tipo="evento_tecnico")
    assert puxar_visita_por_alerta(outro, hoje) is None
    assert VisitaPlanejada.objects.filter(medida=acomp).count() == 1


def test_puxar_por_alerta_cria_quando_nao_ha_e_ignora_sem_guarnicao(acomp, outra_medida):
    hoje = timezone.localdate()
    v = puxar_visita_por_alerta(Evento.objects.create(medida=acomp, tipo="evento_tecnico"), hoje)
    assert (v.data, v.motivo, v.guarnicao) == (hoje, "extra_alerta", acomp.guarnicao)
    assert puxar_visita_por_alerta(Evento.objects.create(medida=outra_medida, tipo="evento_tecnico"), hoje) is None


def test_resumo_7_dias_conta_por_tipo(acomp):
    agora = timezone.now()
    for tipo, dias in (("evento_tecnico", 2), ("relato", 1), ("visita", 3), ("visita", 6), ("visita", 10), ("lacuna", 1)):
        Evento.objects.create(medida=acomp, tipo=tipo, ocorrido_em=agora - timedelta(days=dias))
    assert resumo_7_dias(acomp, agora) == {"alertas": 1, "relatos": 1, "visitas": 2}


def test_atrasada_registrada_continua_na_agenda_como_concluida(acomp, guarnicao_user):
    hoje = timezone.localdate()
    v = _visita(acomp, hoje - timedelta(days=2))
    _registrar(v, guarnicao_user)
    agenda = agenda_do_dia(hoje, acomp.guarnicao)
    assert v.id in [x.id for x in agenda]
    assert next(x for x in agenda if x.id == v.id).situacao == "feita"


def test_nao_encontrada_antecipa_a_proxima_para_amanha(acomp, guarnicao_user):
    hoje = timezone.localdate()
    futura = _visita(acomp, hoje + timedelta(days=6))
    _registrar(_visita(acomp, hoje, motivo="extra_alerta"), guarnicao_user, encontrada=False)
    futura.refresh_from_db()
    assert (futura.data, futura.nota) == (hoje + timedelta(days=1), f"Não encontrada em {hoje:%d/%m}")
    assert VisitaPlanejada.objects.filter(medida=acomp, situacao="pendente").count() == 1
