"""Porta do painel da equipe de acompanhamento. Exige 2FA; toda leitura de caso e toda escrita ficam na auditoria."""
from collections import Counter
from datetime import datetime, timedelta
from typing import Literal

from django.core.exceptions import ObjectDoesNotExist
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from ninja import Router, Schema
from ninja.responses import Status
from pydantic import field_validator

from apps.contas.auth import AuthPainel
from apps.seguranca.auditoria import registrar_acesso
from apps.seguranca.models import RegistroAcesso

from .agenda import agenda_do_dia, concluir_pelo_painel, dias_atraso
from .api_submetida import ReeducacaoOut
from .comunicacoes import a_preparar
from .indicadores import recorrencia, tempo_ate_providencia_min
from .models import (
    EncontroReeducacao,
    Evento,
    Guarnicao,
    Medida,
    RotaGuarnicao,
    VisitaPlanejada,
)
from .reeducacao import resumo_reeducacao
from .resumo_ia import resumir
from .sinais import calcular_sinais

router = Router(auth=AuthPainel(), tags=["painel"])

PENDENTES_NOVOS = [Evento.Tipo.EVENTO_TECNICO, Evento.Tipo.EMERGENCIA]


class CasoItemOut(Schema):
    id: int
    numero: str
    vara: str
    prioridade: str
    bairro: str
    nome_protegida: str
    evento_novo: bool
    recorrencia: bool


class PessoaPainelOut(Schema):
    nome: str
    bairro: str


class CasoOut(Schema):
    id: int
    numero: str
    vara: str
    raio_m: int
    prioridade: str
    protegida: PessoaPainelOut
    submetida: PessoaPainelOut
    recorrencia: bool
    aparelhos: list[dict]
    situacao: str
    frequencia_visita_dias: int | None
    guarnicao: str | None
    local_visita: str


class AreaOut(Schema):
    lat: float
    lon: float
    raio_m: int


class VisitaDetalheOut(Schema):
    encontrada: bool
    procurou: bool | None
    relato_procura: str
    descumprimento: bool | None
    encaminhamentos: list[str]
    guarnicao: str | None


class ItemLinhaOut(Schema):
    id: int
    tipo: str
    rotulo: str
    ocorrido_em: datetime
    recebido_em: datetime
    texto: str
    origem_relato: str | None
    confianca: str
    retroativo: bool
    relogio_suspeito: bool
    area: AreaOut | None
    avaliacao: str
    resposta_protegida: str | None
    autor: str | None
    visita: VisitaDetalheOut | None = None
    quem_aproximou: str | None = None
    quem_afastou: str | None = None
    encerrado_em: datetime | None = None


class SinalOut(Schema):
    chave: str
    titulo: str
    detalhe: str
    datas: list[datetime]


class ImparcialOut(Schema):
    submetida_entrou: int
    protegida_entrou: int
    afastou_apos_aviso: int


class ResumoOut(Schema):
    texto: str
    origem: Literal["ia", "automatico"]


class SinaisOut(Schema):
    nivel: Literal["atencao", "observar", "sem_sinais"]
    sinais: list[SinalOut]
    contagem_30d: int
    imparcial: ImparcialOut
    aviso: str
    resumo: ResumoOut


class PresencaIn(Schema):
    presenca: Literal["presente", "ausente"]


class TextoIn(Schema):
    texto: str
    evento_id: int | None = None

    @field_validator("texto")
    @classmethod
    def nao_vazio(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Descreva o que foi feito.")
        return v.strip()[:2000]


class AvaliacaoIn(Schema):
    decisao: Literal["confirmar", "descartar"]
    texto: str

    @field_validator("texto")
    @classmethod
    def nao_vazio(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Registre o motivo da avaliação.")
        return v.strip()[:2000]


class PrioridadeIn(Schema):
    prioridade: Literal["alta", "media", "baixa"]


def _item_caso(m: Medida, agora) -> dict:
    return {
        "id": m.id, "numero": m.numero, "vara": m.vara, "prioridade": m.prioridade, "bairro": m.protegida.bairro,
        "nome_protegida": m.protegida.nome,
        "evento_novo": m.eventos.filter(tipo__in=PENDENTES_NOVOS, avaliacao="pendente").exists(),
        "recorrencia": recorrencia(m, agora),
    }


def nome_guarnicao(usuario) -> str | None:
    if usuario is None:
        return None
    try:
        return usuario.guarnicao.nome
    except ObjectDoesNotExist:
        return None


def _detalhe_visita(e: Evento) -> dict | None:
    if e.tipo != Evento.Tipo.VISITA or e.visita_encontrada is None:
        return None
    return {"encontrada": e.visita_encontrada, "procurou": e.visita_procurou, "relato_procura": e.visita_relato_procura,
            "descumprimento": e.visita_descumprimento, "encaminhamentos": e.visita_encaminhamentos,
            "guarnicao": nome_guarnicao(e.autor)}


def _item_linha(e: Evento) -> dict:
    area = {"lat": e.area_lat, "lon": e.area_lon, "raio_m": e.area_raio_m} if e.area_lat is not None else None
    return {
        "visita": _detalhe_visita(e),
        "id": e.id, "tipo": e.tipo, "rotulo": e.get_tipo_display(), "ocorrido_em": e.ocorrido_em,
        "recebido_em": e.recebido_em, "texto": e.texto, "origem_relato": e.origem_relato, "confianca": e.confianca,
        "retroativo": e.retroativo, "relogio_suspeito": e.relogio_suspeito, "area": area, "avaliacao": e.avaliacao,
        "resposta_protegida": e.resposta_protegida, "autor": e.autor.username if e.autor else None,
        "quem_aproximou": e.quem_aproximou, "quem_afastou": e.quem_afastou, "encerrado_em": e.encerrado_em,
    }


def aparelhos_do_caso(medida: Medida) -> list[dict]:
    """Preenchido pela app de proximidade (último contato de cada aparelho). Sem posições."""
    from apps.proximidade.consultas import (
        ultimo_contato_por_papel,  # import tardio: proximidade é opcional aqui
    )

    return ultimo_contato_por_papel(medida)


@router.get("/ping")
def ping(request):
    return {"ok": True}


@router.post("/sessao/renovar")
def renovar(request):
    return {"ok": True}


@router.get("/casos", response=list[CasoItemOut])
def casos(request, bairro: str | None = None, prioridade: str | None = None, vara: str | None = None):
    qs = Medida.objects.filter(ativa=True).select_related("protegida")
    if prioridade:
        qs = qs.filter(prioridade=prioridade)
    if vara:
        qs = qs.filter(vara=vara)
    agora = timezone.now()
    itens = [_item_caso(m, agora) for m in qs]
    if bairro:
        itens = [i for i in itens if i["bairro"] == bairro]
    return itens


@router.get("/casos/{medida_id}", response=CasoOut)
def caso(request, medida_id: int):
    m = get_object_or_404(Medida.objects.select_related("protegida", "submetida", "guarnicao"), id=medida_id)
    registrar_acesso(request.user, "abrir_caso", m)
    return {
        "situacao": m.situacao, "frequencia_visita_dias": m.frequencia_visita_dias,
        "guarnicao": m.guarnicao.nome if m.guarnicao else None, "local_visita": m.local_visita,
        "id": m.id, "numero": m.numero, "vara": m.vara, "raio_m": m.raio_m, "prioridade": m.prioridade,
        "protegida": {"nome": m.protegida.nome, "bairro": m.protegida.bairro},
        "submetida": {"nome": m.submetida.nome, "bairro": m.submetida.bairro},
        "recorrencia": recorrencia(m, timezone.now()), "aparelhos": aparelhos_do_caso(m),
    }


@router.patch("/casos/{medida_id}")
def mudar_prioridade(request, medida_id: int, dados: PrioridadeIn):
    m = get_object_or_404(Medida, id=medida_id)
    m.prioridade = dados.prioridade
    m.save(update_fields=["prioridade"])
    registrar_acesso(request.user, "mudar_prioridade", m)
    return {"ok": True, "prioridade": m.prioridade}


@router.get("/casos/{medida_id}/linha-do-tempo", response=list[ItemLinhaOut])
def linha_do_tempo(request, medida_id: int):
    m = get_object_or_404(Medida, id=medida_id)
    registrar_acesso(request.user, "ver_linha_do_tempo", m)
    return [_item_linha(e) for e in m.eventos.select_related("autor__guarnicao").order_by("ocorrido_em", "id")]


@router.get("/casos/{medida_id}/sinais", response=SinaisOut)
def sinais_do_caso(request, medida_id: int):
    m = get_object_or_404(Medida, id=medida_id)
    registrar_acesso(request.user, "ver_sinais", m)
    sinais = calcular_sinais(m, timezone.now())
    return {**sinais, "resumo": resumir(sinais)}


@router.get("/casos/{medida_id}/reeducacao", response=ReeducacaoOut)
def reeducacao_do_caso(request, medida_id: int):
    m = get_object_or_404(Medida, id=medida_id)
    registrar_acesso(request.user, "ver_reeducacao", m)
    return resumo_reeducacao(m, timezone.now())


@router.post("/reeducacao/{encontro_id}/presenca", response={200: ReeducacaoOut, 409: dict})
def marcar_presenca(request, encontro_id: int, dados: PresencaIn):
    encontro = get_object_or_404(EncontroReeducacao.objects.select_related("medida"), id=encontro_id)
    agora = timezone.now()
    if encontro.inicio >= agora:
        return Status(409, {"detail": "Esse encontro ainda não aconteceu."})
    encontro.presenca = dados.presenca
    encontro.save(update_fields=["presenca"])
    registrar_acesso(request.user, "marcar_presenca_reeducacao", encontro.medida)
    return resumo_reeducacao(encontro.medida, agora)


@router.post("/casos/{medida_id}/visitas", response={201: ItemLinhaOut})
def registrar_visita(request, medida_id: int, dados: TextoIn):
    from apps.tempo_real.despacho import notificar_agenda

    m = get_object_or_404(Medida.objects.select_related("guarnicao"), id=medida_id)
    e = concluir_pelo_painel(m, request.user, dados.texto, timezone.now())
    registrar_acesso(request.user, "registrar_visita", m)
    notificar_agenda([m.guarnicao], m.id)
    return Status(201, _item_linha(e))


@router.post("/casos/{medida_id}/providencias", response={201: ItemLinhaOut})
def registrar_providencia(request, medida_id: int, dados: TextoIn):
    m = get_object_or_404(Medida, id=medida_id)
    referente = None
    if dados.evento_id is not None:
        referente = get_object_or_404(Evento, id=dados.evento_id, medida=m)
        if referente.tipo == Evento.Tipo.EMERGENCIA and referente.avaliacao == "pendente":
            referente.avaliacao = "confirmado"
            referente.save(update_fields=["avaliacao"])
    e = Evento.objects.create(medida=m, tipo=Evento.Tipo.PROVIDENCIA, autor=request.user, texto=dados.texto, referente=referente)
    registrar_acesso(request.user, "registrar_providencia", m)
    return Status(201, _item_linha(e))


@router.post("/eventos/{evento_id}/avaliacao", response={200: ItemLinhaOut, 409: dict})
def avaliar(request, evento_id: int, dados: AvaliacaoIn):
    with transaction.atomic():
        ev = get_object_or_404(Evento.objects.select_for_update(), id=evento_id, tipo=Evento.Tipo.EVENTO_TECNICO)
        if ev.avaliacao != "pendente":
            return Status(409, {"detail": "Este evento já foi avaliado."})
        return _avaliar(request, ev, dados)


def _avaliar(request, ev: Evento, dados: AvaliacaoIn) -> dict:
    if dados.decisao == "confirmar":
        ev.avaliacao = "confirmado"
        Evento.objects.create(
            medida=ev.medida, tipo=Evento.Tipo.VIOLACAO_CONFIRMADA, autor=request.user, texto=dados.texto, referente=ev
        )
    else:
        ev.avaliacao = "descartado"
        Evento.objects.create(medida=ev.medida, tipo=Evento.Tipo.PROVIDENCIA, autor=request.user,
                              texto=f"Evento descartado: {dados.texto}", referente=ev)
    ev.save(update_fields=["avaliacao"])
    registrar_acesso(request.user, f"avaliar_{dados.decisao}", ev.medida)
    return _item_linha(ev)


def _resumo_guarnicao(g: Guarnicao, agenda: list[VisitaPlanejada], dia) -> dict:
    dela = [v for v in agenda if v.guarnicao_id == g.id]
    pend = [v for v in dela if v.situacao == VisitaPlanejada.Situacao.PENDENTE]
    atrasos = [dias_atraso(v, dia) for v in pend if dias_atraso(v, dia) > 0]
    return {"id": g.id, "nome": g.nome, "feitas": len(dela) - len(pend), "total": len(dela),
            "extras_pendentes": sum(v.motivo != VisitaPlanejada.Motivo.ROTINA for v in pend),
            "atrasadas": len(atrasos), "maior_atraso": max(atrasos, default=0)}


@router.get("/hoje")
def hoje(request):
    dia = timezone.localdate()
    inicio = timezone.make_aware(datetime.combine(dia, datetime.min.time()))
    agenda = agenda_do_dia(dia)
    pendentes = [v for v in agenda if v.situacao == VisitaPlanejada.Situacao.PENDENTE]
    rota = RotaGuarnicao.objects.filter(data=dia).first()
    do_dia = Evento.objects.filter(ocorrido_em__gte=inicio)
    abertas = Evento.objects.filter(tipo=Evento.Tipo.EMERGENCIA, avaliacao="pendente").select_related("medida")
    return {
        "visitas_planejadas": len(agenda),
        "visitas_feitas": len(agenda) - len(pendentes),
        "extras_alerta": sum(v.motivo == VisitaPlanejada.Motivo.EXTRA_ALERTA for v in pendentes),
        "atrasadas": sum(dias_atraso(v, dia) > 0 for v in pendentes),
        "por_guarnicao": [_resumo_guarnicao(g, agenda, dia) for g in Guarnicao.objects.all()],
        "medidas_aguardando": Medida.objects.filter(situacao=Medida.Situacao.RECEBIDA).count(),
        "comunicacoes_a_preparar": [{"numero": i["medida"].numero, "motivo": i["motivo"]} for i in a_preparar()],
        "rota": rota.pontos if rota else [],
        "eventos_tecnicos": do_dia.filter(tipo=Evento.Tipo.EVENTO_TECNICO).count(),
        "relatos": do_dia.filter(tipo=Evento.Tipo.RELATO).count(),
        "emergencias_abertas": [
            {"id": e.id, "medida_id": e.medida_id, "numero": e.medida.numero, "ocorrido_em": e.ocorrido_em} for e in abertas
        ],
    }


@router.get("/indicadores")
def indicadores(request):
    trinta = timezone.now() - timedelta(days=30)
    return {
        "assistidas_ativas": Medida.objects.filter(ativa=True).count(),
        "visitas_realizadas_30d": Evento.objects.filter(tipo=Evento.Tipo.VISITA, ocorrido_em__gte=trinta).count(),
        "eventos_por_tipo": dict(Counter(Evento.objects.filter(ocorrido_em__gte=trinta).values_list("tipo", flat=True))),
        "tempo_ate_providencia_min": tempo_ate_providencia_min(timedelta(days=30)),
    }


@router.get("/auditoria")
def auditoria(request, caso: int | None = None):
    qs = RegistroAcesso.objects.select_related("usuario")
    if caso is not None:
        qs = qs.filter(alvo_tipo="medida", alvo_id=str(caso))
    return [{"usuario": r.usuario.username, "acao": r.acao, "em": r.em} for r in qs[:200]]
