from datetime import timedelta

import pytest
from django.utils import timezone

from apps.casos.agenda import Conflito
from apps.casos.comunicacoes import (
    TARJA, a_preparar, abrir_rascunho, atualizar_rascunho, documento, linha_documento, proximo_numero_oficio,
    registrar_envio,
)
from apps.casos.models import ComunicacaoJudiciario, Evento


def _visita_descumprimento(medida, autor, quando=None):
    t = quando or timezone.now()
    return Evento.objects.create(medida=medida, tipo="visita", autor=autor, ocorrido_em=t, visita_encontrada=True,
                                 visita_procurou=True, visita_relato_procura="Esteve na porta",
                                 visita_descumprimento=True, texto="Orientada")


def test_visita_com_descumprimento_entra_a_preparar(medida, agente, outra_medida):
    ev = _visita_descumprimento(medida, agente)
    Evento.objects.create(medida=outra_medida, tipo="visita", visita_encontrada=True, visita_descumprimento=False)
    itens = a_preparar()
    assert [(i["medida"].id, i["motivo"], i["evento"].id, i["rascunho"]) for i in itens] == [
        (medida.id, "descumprimento", ev.id, None)]


def test_violacao_confirmada_entra_a_preparar(medida, agente):
    Evento.objects.create(medida=medida, tipo="violacao_confirmada", autor=agente, texto="Confirmado")
    assert [i["motivo"] for i in a_preparar()] == ["violacao"]


def test_medida_encerrada_nao_entra(medida, agente):
    from apps.casos.agenda import mudar_situacao

    _visita_descumprimento(medida, agente)
    mudar_situacao(medida, "encerrada")
    assert a_preparar() == []


def test_depois_do_envio_sai_e_volta_com_evento_novo(medida, agente):
    _visita_descumprimento(medida, agente, timezone.now() - timedelta(hours=2))
    com = abrir_rascunho(medida, agente, timezone.now())
    assert a_preparar()[0]["rascunho"] == com
    registrar_envio(com, agente, timezone.now())
    assert a_preparar() == []
    _visita_descumprimento(medida, agente, timezone.now() + timedelta(minutes=5))
    assert len(a_preparar()) == 1


def test_abrir_rascunho_duas_vezes_mesmo_rascunho_e_numero(medida, agente):
    a = abrir_rascunho(medida, agente, timezone.now())
    b = abrir_rascunho(medida, agente, timezone.now())
    assert a.id == b.id and ComunicacaoJudiciario.objects.count() == 1


def test_rascunho_ja_vem_com_eventos_recentes(medida, agente):
    agora = timezone.now()
    visita = _visita_descumprimento(medida, agente)
    tecnico = Evento.objects.create(medida=medida, tipo="evento_tecnico", area_raio_m=150)
    Evento.objects.create(medida=medida, tipo="evento_tecnico", avaliacao="descartado")
    Evento.objects.create(medida=medida, tipo="lacuna")
    Evento.objects.create(medida=medida, tipo="relato", ocorrido_em=agora - timedelta(days=9))
    com = abrir_rascunho(medida, agente, agora)
    assert set(com.eventos.values_list("id", flat=True)) == {visita.id, tecnico.id}


def test_numero_oficio_segue_o_maior_do_ano(medida, agente):
    ano = timezone.localdate().year
    ComunicacaoJudiciario.objects.create(medida=medida, numero_oficio=f"041/{ano}", situacao="enviada")
    ComunicacaoJudiciario.objects.create(medida=medida, numero_oficio=f"099/{ano - 1}", situacao="enviada")
    assert proximo_numero_oficio(ano) == f"042/{ano}"
    assert proximo_numero_oficio(ano + 1) == f"001/{ano + 1}"


def test_tecnico_pendente_vira_nao_confirmada(medida):
    ev = Evento.objects.create(medida=medida, tipo="evento_tecnico", area_raio_m=150)
    linha = linha_documento(ev)
    assert linha["titulo"] == "aproximação detectada pelo sistema, não confirmada"
    assert linha["texto"] == "área aproximada de 150 m."


def test_tecnico_confirmado_e_descartado(medida):
    ev = Evento.objects.create(medida=medida, tipo="evento_tecnico", area_raio_m=150, avaliacao="confirmado")
    assert linha_documento(ev)["titulo"] == "aproximação detectada pelo sistema e confirmada pela equipe"
    ev.avaliacao = "descartado"
    assert linha_documento(ev)["titulo"] == "aproximação detectada pelo sistema, descartada pela equipe"


def test_linha_da_visita_da_guarnicao(medida, agente):
    ev = _visita_descumprimento(medida, agente)
    assert linha_documento(ev)["titulo"] == "visita da guarnição"
    assert linha_documento(ev)["texto"] == (
        "assistida relata que ele procurou ou ameaçou: Esteve na porta; sinais de descumprimento registrados; Orientada.")
    ev.visita_relato_procura, ev.texto = "Esteve na porta hoje cedo.", "Orientada."
    assert linha_documento(ev)["texto"] == (
        "assistida relata que ele procurou ou ameaçou: Esteve na porta hoje cedo; sinais de descumprimento registrados; Orientada.")
    simples = Evento.objects.create(medida=medida, tipo="visita", texto="Visita de rotina")
    assert (linha_documento(simples)["titulo"], linha_documento(simples)["texto"]) == ("visita da equipe", "Visita de rotina")


def test_linhas_de_relato_e_quando(medida, freezer):
    freezer.move_to("2026-11-18T17:10:00Z")
    ev = Evento.objects.create(medida=medida, tipo="relato", origem_relato="protegida", texto="Vi ele")
    assert linha_documento(ev) == {"quando": "18/11, 14:10", "titulo": "relato da assistida", "texto": "Vi ele"}
    ev.origem_relato = "submetida"
    assert linha_documento(ev)["titulo"] == "relato da pessoa submetida"


def test_atualizar_com_evento_de_outra_medida_da_valueerror(medida, outra_medida, agente):
    com = abrir_rascunho(medida, agente, timezone.now())
    alheio = Evento.objects.create(medida=outra_medida, tipo="relato")
    with pytest.raises(ValueError):
        atualizar_rascunho(com, [alheio.id], "x")


def test_atualizar_grava_eventos_e_texto(medida, agente):
    com = abrir_rascunho(medida, agente, timezone.now())
    ev = Evento.objects.create(medida=medida, tipo="relato", texto="r")
    atualizar_rascunho(com, [ev.id], "  Solicitamos a apreciação.  ")
    com.refresh_from_db()
    assert list(com.eventos.values_list("id", flat=True)) == [ev.id] and com.texto == "Solicitamos a apreciação."


def test_enviar_sem_eventos_da_conflito(medida, agente):
    com = abrir_rascunho(medida, agente, timezone.now())
    with pytest.raises(Conflito):
        registrar_envio(com, agente, timezone.now())


def test_enviar_cria_providencia_e_bloqueia_edicao(medida, agente):
    _visita_descumprimento(medida, agente)
    com = abrir_rascunho(medida, agente, timezone.now())
    prov = registrar_envio(com, agente, timezone.now())
    com.refresh_from_db()
    assert com.situacao == "enviada" and com.enviada_em is not None
    assert prov.tipo == "providencia"
    assert prov.texto == f"Comunicação ao Judiciário registrada (simulação): Ofício nº {com.numero_oficio} (fictício)."
    with pytest.raises(Conflito):
        atualizar_rascunho(com, [], "x")
    with pytest.raises(Conflito):
        registrar_envio(com, agente, timezone.now())


def test_documento_tem_tarja_e_referencia(medida, agente, freezer):
    freezer.move_to("2026-11-18T17:00:00Z")
    _visita_descumprimento(medida, agente)
    agente.first_name = "Agente"
    agente.save()
    doc = documento(abrir_rascunho(medida, agente, timezone.now()))
    assert doc["tarja"] == TARJA == "MODELO FICTÍCIO · DEMONSTRAÇÃO · SEM VALOR"
    assert doc["referencia"] == "Ref.: Medida Protetiva de Urgência nº 0012/2026"
    assert doc["oficio"] == "Ofício nº 001/2026 (fictício)"
    assert doc["local_data"] == "Salvador, 18 de novembro de 2026"
    assert doc["destino"] == "À 1ª Vara Fictícia de Violência Doméstica"
    assert doc["responsavel"] == "Responsável: Agente (fictício), equipe de acompanhamento."
    assert doc["orgao"] == "POLÍCIA MILITAR DA BAHIA (FICTÍCIO)" and len(doc["linhas"]) == 1


def test_visita_sem_ocorrencia_nao_fica_vazia_no_oficio(medida):
    nao = Evento.objects.create(medida=medida, tipo="visita", visita_encontrada=False)
    assert linha_documento(nao)["texto"] == "assistida não encontrada no local."
    tranquila = Evento.objects.create(medida=medida, tipo="visita", visita_encontrada=True, visita_procurou=False,
                                      visita_descumprimento=False)
    assert linha_documento(tranquila)["texto"] == "sem relato de procura ou ameaça e sem sinais de descumprimento."
