"""Comunicação ao Judiciário montada a partir da linha do tempo. O envio é sempre simulado.

Regra de tom: evento técnico entra como "não confirmado" até uma pessoa confirmá-lo.
"""
from datetime import datetime, timedelta

from django.db import transaction
from django.db.models import Max, Q
from django.utils import timezone

from .agenda import Conflito
from .models import ComunicacaoJudiciario, Evento, Medida

TARJA = "MODELO FICTÍCIO · DEMONSTRAÇÃO · SEM VALOR"
MESES = ("janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro",
         "novembro", "dezembro")
JANELA_PRE_SELECAO = timedelta(days=7)
_QUALIFICA = Q(tipo=Evento.Tipo.VIOLACAO_CONFIRMADA) | Q(tipo=Evento.Tipo.VISITA, visita_descumprimento=True)
_PRE_SELECIONAVEIS = [Evento.Tipo.VISITA, Evento.Tipo.VIOLACAO_CONFIRMADA, Evento.Tipo.EVENTO_TECNICO,
                      Evento.Tipo.RELATO, Evento.Tipo.EMERGENCIA]
ENVIADA = ComunicacaoJudiciario.Situacao.ENVIADA
RASCUNHO = ComunicacaoJudiciario.Situacao.RASCUNHO


def _ultimo_envio(medida: Medida) -> datetime | None:
    return medida.comunicacoes.filter(situacao=ENVIADA).aggregate(m=Max("enviada_em"))["m"]


def a_preparar() -> list[dict]:
    itens = []
    for medida in Medida.objects.filter(situacao=Medida.Situacao.ACOMPANHANDO).select_related("protegida", "guarnicao"):
        qs = medida.eventos.filter(_QUALIFICA)
        desde = _ultimo_envio(medida)
        if desde is not None:
            qs = qs.filter(ocorrido_em__gt=desde)
        evento = qs.select_related("autor__guarnicao").order_by("-ocorrido_em", "-id").first()
        if evento is None:
            continue
        itens.append({
            "medida": medida, "evento": evento,
            "motivo": "violacao" if evento.tipo == Evento.Tipo.VIOLACAO_CONFIRMADA else "descumprimento",
            "rascunho": medida.comunicacoes.filter(situacao=RASCUNHO).first(),
        })
    return sorted(itens, key=lambda i: i["evento"].ocorrido_em, reverse=True)


def proximo_numero_oficio(ano: int) -> str:
    numeros = ComunicacaoJudiciario.objects.filter(numero_oficio__endswith=f"/{ano}").values_list("numero_oficio", flat=True)
    maior = max((int(n.split("/")[0]) for n in numeros), default=0)
    return f"{maior + 1:03d}/{ano}"


@transaction.atomic
def abrir_rascunho(medida: Medida, usuario, agora: datetime) -> ComunicacaoJudiciario:
    """Pega o rascunho aberto da medida ou cria um, já com os eventos recentes marcados."""
    medida = Medida.objects.select_for_update().get(id=medida.id)
    existente = medida.comunicacoes.filter(situacao=RASCUNHO).first()
    if existente:
        return existente
    com = ComunicacaoJudiciario.objects.create(
        medida=medida, autor=usuario, criada_em=agora,
        numero_oficio=proximo_numero_oficio(timezone.localtime(agora).year),
        texto="Solicitamos a apreciação de Vossa Excelência quanto ao possível descumprimento da medida protetiva, "
              "conforme registros abaixo.",
    )
    desde = max(filter(None, [_ultimo_envio(medida), agora - JANELA_PRE_SELECAO]))
    eventos = medida.eventos.filter(tipo__in=_PRE_SELECIONAVEIS, ocorrido_em__gt=desde).exclude(
        tipo=Evento.Tipo.EVENTO_TECNICO, avaliacao="descartado")
    com.eventos.set(eventos)
    return com


def atualizar_rascunho(com: ComunicacaoJudiciario, eventos_ids: list[int], texto: str) -> None:
    if com.situacao == ENVIADA:
        raise Conflito("Esta comunicação já foi registrada como enviada.")
    ids = set(eventos_ids)
    eventos = list(com.medida.eventos.filter(id__in=ids))
    if len(eventos) != len(ids):
        raise ValueError("Há evento que não é deste caso.")
    com.eventos.set(eventos)
    com.texto = texto.strip()[:4000]
    com.save(update_fields=["texto"])


def _texto_visita(e: Evento) -> str:
    if e.visita_encontrada is False:
        return "; ".join(p.rstrip(".") for p in ["assistida não encontrada no local", e.texto.strip()] if p) + "."
    partes = []
    if e.visita_procurou:
        partes.append("assistida relata que ele procurou ou ameaçou" + (f": {e.visita_relato_procura}" if e.visita_relato_procura else ""))
    if e.visita_descumprimento:
        partes.append("sinais de descumprimento registrados")
    if e.texto:
        partes.append(e.texto)
    partes = [p.strip().rstrip(".;").strip() for p in partes if p.strip()]
    if not partes:
        return "sem relato de procura ou ameaça e sem sinais de descumprimento."
    return "; ".join(partes) + "."


def linha_documento(e: Evento) -> dict:
    quando = f"{timezone.localtime(e.ocorrido_em):%d/%m, %H:%M}"
    T = Evento.Tipo
    if e.tipo == T.VISITA:
        if e.visita_encontrada is not None:
            return {"quando": quando, "titulo": "visita da guarnição", "texto": _texto_visita(e)}
        return {"quando": quando, "titulo": "visita da equipe", "texto": e.texto}
    if e.tipo == T.EVENTO_TECNICO:
        titulo = {"confirmado": "aproximação detectada pelo sistema e confirmada pela equipe",
                  "descartado": "aproximação detectada pelo sistema, descartada pela equipe"}.get(
            e.avaliacao, "aproximação detectada pelo sistema, não confirmada")
        return {"quando": quando, "titulo": titulo, "texto": f"área aproximada de {e.area_raio_m or 150} m."}
    if e.tipo == T.RELATO:
        quem = "relato da pessoa submetida" if e.origem_relato == "submetida" else "relato da assistida"
        return {"quando": quando, "titulo": quem, "texto": e.texto}
    titulos = {T.VIOLACAO_CONFIRMADA: "violação confirmada pela equipe", T.EMERGENCIA: "pedido de ajuda pelo aplicativo",
               T.PROVIDENCIA: "providência da equipe", T.LACUNA: "período sem dados do aparelho"}
    return {"quando": quando, "titulo": titulos.get(e.tipo, e.get_tipo_display().lower()), "texto": e.texto}


def documento(com: ComunicacaoJudiciario) -> dict:
    medida = com.medida
    data = timezone.localtime(com.enviada_em or timezone.now()).date()
    autor = com.autor
    nome = (autor.first_name or autor.username) if autor else "Equipe"
    return {
        "tarja": TARJA,
        "orgao": "POLÍCIA MILITAR DA BAHIA (FICTÍCIO)",
        "unidade": "Unidade de Proteção à Mulher (fictícia)",
        "oficio": f"Ofício nº {com.numero_oficio} (fictício)",
        "local_data": f"Salvador, {data.day} de {MESES[data.month - 1]} de {data.year}",
        "destino": f"À {medida.vara}",
        "referencia": f"Ref.: Medida Protetiva de Urgência nº {medida.numero}/2026",
        "texto": com.texto,
        "linhas": [linha_documento(e) for e in com.eventos.order_by("ocorrido_em", "id")],
        "responsavel": f"Responsável: {nome} (fictício), equipe de acompanhamento.",
    }


@transaction.atomic
def registrar_envio(com: ComunicacaoJudiciario, usuario, agora: datetime) -> Evento:
    com = ComunicacaoJudiciario.objects.select_for_update().get(id=com.id)
    if com.situacao == ENVIADA:
        raise Conflito("Esta comunicação já foi registrada como enviada.")
    if not com.eventos.exists():
        raise Conflito("Escolha ao menos um evento.")
    com.situacao, com.enviada_em = ENVIADA, agora
    com.save(update_fields=["situacao", "enviada_em"])
    return Evento.objects.create(
        medida=com.medida, tipo=Evento.Tipo.PROVIDENCIA, autor=usuario, ocorrido_em=agora, recebido_em=agora,
        texto=f"Comunicação ao Judiciário registrada (simulação): Ofício nº {com.numero_oficio} (fictício).",
    )
