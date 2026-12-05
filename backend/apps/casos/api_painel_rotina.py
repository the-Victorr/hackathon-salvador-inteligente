"""Rotina do painel: medidas recebidas, visitas do dia e comunicações ao Judiciário. Exige 2FA, audita escritas."""
from datetime import date, datetime

from django.shortcuts import get_object_or_404
from django.utils import timezone
from ninja import Router, Schema
from ninja.responses import Status
from pydantic import Field, field_validator

from apps.contas.auth import AuthPainel
from apps.seguranca.auditoria import registrar_acesso

from . import agenda as ag
from . import comunicacoes as com_svc
from .api_painel import ItemLinhaOut, _item_linha, nome_guarnicao
from .models import ComunicacaoJudiciario, Guarnicao, Medida, VisitaPlanejada

router = Router(auth=AuthPainel(), tags=["painel-rotina"])


def _notificar(guarnicoes, medida_id=None):
    from apps.tempo_real.despacho import notificar_agenda

    notificar_agenda(guarnicoes, medida_id)


def _texto_obrigatorio(v: str, limite: int, msg: str) -> str:
    if not v.strip():
        raise ValueError(msg)
    return v.strip()[:limite]


class IniciarIn(Schema):
    prioridade: str = Field(pattern="^(alta|media|baixa)$")
    frequencia_visita_dias: int = Field(ge=1, le=60)
    guarnicao_id: int
    local_visita: str

    @field_validator("local_visita")
    @classmethod
    def local(cls, v: str) -> str:
        return _texto_obrigatorio(v, 200, "Informe o local de visita combinado.")


class ReatribuirIn(Schema):
    guarnicao_id: int


class ExtraIn(Schema):
    medida_id: int
    guarnicao_id: int | None = None
    nota: str

    @field_validator("nota")
    @classmethod
    def nota_ok(cls, v: str) -> str:
        return _texto_obrigatorio(v, 160, "Diga o motivo da visita extra.")


class ComunicacaoIn(Schema):
    eventos: list[int]
    texto: str = Field(max_length=4000)


class VisitaPainelOut(Schema):
    id: int
    medida_id: int
    numero: str
    nome_protegida: str
    bairro: str
    motivo: str
    motivo_texto: str
    nota: str
    prioridade: str
    frequencia_visita_dias: int | None
    situacao: str
    dias_atraso: int
    concluida_em: datetime | None
    guarnicao_id: int | None


class ComunicacaoOut(Schema):
    id: int
    numero_oficio: str
    situacao: str
    medida_id: int
    numero: str
    nome_protegida: str
    eventos: list[int]
    texto: str
    disponiveis: list[ItemLinhaOut]
    documento: dict


@router.get("/guarnicoes")
def guarnicoes(request):
    return [{"id": g.id, "nome": g.nome, "viatura": g.viatura} for g in Guarnicao.objects.all()]


@router.get("/medidas-recebidas")
def medidas_recebidas(request):
    qs = Medida.objects.filter(situacao=Medida.Situacao.RECEBIDA).select_related("protegida").order_by("recebida_em", "id")
    return [{"id": m.id, "numero": m.numero, "vara": m.vara, "nome_protegida": m.protegida.nome,
             "bairro": m.protegida.bairro, "recebida_em": m.recebida_em} for m in qs]


@router.post("/medidas/{medida_id}/iniciar", response={200: dict, 409: dict})
def iniciar(request, medida_id: int, dados: IniciarIn):
    m = get_object_or_404(Medida, id=medida_id)
    g = get_object_or_404(Guarnicao, id=dados.guarnicao_id)
    try:
        v = ag.iniciar_acompanhamento(m, prioridade=dados.prioridade, frequencia_dias=dados.frequencia_visita_dias,
                                      guarnicao=g, local_visita=dados.local_visita, dia=timezone.localdate())
    except ag.Conflito as e:
        return Status(409, {"detail": str(e)})
    registrar_acesso(request.user, "iniciar_acompanhamento", m)
    _notificar([g], m.id)
    return {"visita_id": v.id}


def _visita_painel(v: VisitaPlanejada, agora, dia: date) -> dict:
    m = v.medida
    return {"id": v.id, "medida_id": m.id, "numero": m.numero, "nome_protegida": m.protegida.nome,
            "bairro": m.protegida.bairro, "motivo": v.motivo, "motivo_texto": ag.descrever_motivo(v, agora),
            "nota": v.nota, "prioridade": m.prioridade, "frequencia_visita_dias": m.frequencia_visita_dias, "situacao": v.situacao,
            "dias_atraso": ag.dias_atraso(v, dia), "concluida_em": v.concluida_em, "guarnicao_id": v.guarnicao_id}


@router.get("/visitas-do-dia")
def visitas_do_dia(request):
    dia, agora = timezone.localdate(), timezone.now()
    agenda = ag.agenda_do_dia(dia)
    colunas = []
    for g in Guarnicao.objects.all():
        dela = [v for v in agenda if v.guarnicao_id == g.id]
        colunas.append({"id": g.id, "nome": g.nome, "total": len(dela),
                        "feitas": sum(v.situacao != VisitaPlanejada.Situacao.PENDENTE for v in dela),
                        "visitas": [_visita_painel(v, agora, dia) for v in dela]})
    return {"data": dia, "guarnicoes": colunas}


@router.post("/visitas/{visita_id}/reatribuir", response={200: dict, 409: dict})
def reatribuir(request, visita_id: int, dados: ReatribuirIn):
    v = get_object_or_404(VisitaPlanejada.objects.select_related("medida"), id=visita_id)
    g = get_object_or_404(Guarnicao, id=dados.guarnicao_id)
    try:
        anterior = ag.reatribuir(v, g)
    except ag.Conflito as e:
        return Status(409, {"detail": str(e)})
    registrar_acesso(request.user, "reatribuir_visita", v.medida)
    _notificar([anterior, g], v.medida_id)
    return {"ok": True}


@router.post("/visitas-extra", response={201: dict, 409: dict})
def visita_extra(request, dados: ExtraIn):
    m = get_object_or_404(Medida, id=dados.medida_id)
    g = get_object_or_404(Guarnicao, id=dados.guarnicao_id) if dados.guarnicao_id else None
    try:
        v = ag.criar_extra(m, guarnicao=g, nota=dados.nota, dia=timezone.localdate())
    except ag.Conflito as e:
        return Status(409, {"detail": str(e)})
    registrar_acesso(request.user, "visita_extra", m)
    _notificar([v.guarnicao], m.id)
    return Status(201, {"visita_id": v.id})


@router.get("/comunicacoes")
def comunicacoes(request):
    preparar = [{
        "medida_id": i["medida"].id, "numero": i["medida"].numero, "nome_protegida": i["medida"].protegida.nome,
        "vara": i["medida"].vara, "motivo": i["motivo"], "ocorrido_em": i["evento"].ocorrido_em,
        "guarnicao": nome_guarnicao(i["evento"].autor), "rascunho_id": i["rascunho"].id if i["rascunho"] else None,
    } for i in com_svc.a_preparar()]
    enviadas = ComunicacaoJudiciario.objects.filter(situacao=ComunicacaoJudiciario.Situacao.ENVIADA).select_related(
        "medida__protegida", "autor").order_by("-enviada_em")
    return {"a_preparar": preparar, "enviadas": [{
        "id": c.id, "numero_oficio": c.numero_oficio, "medida_numero": c.medida.numero,
        "nome_protegida": c.medida.protegida.nome, "n_eventos": c.eventos.count(), "enviada_em": c.enviada_em,
        "autor": (c.autor.first_name or c.autor.username) if c.autor else None,
    } for c in enviadas]}


def _com_out(c: ComunicacaoJudiciario) -> dict:
    m = c.medida
    return {"id": c.id, "numero_oficio": c.numero_oficio, "situacao": c.situacao, "medida_id": m.id, "numero": m.numero,
            "nome_protegida": m.protegida.nome, "eventos": sorted(c.eventos.values_list("id", flat=True)), "texto": c.texto,
            "disponiveis": [_item_linha(e) for e in m.eventos.select_related("autor__guarnicao").order_by("ocorrido_em", "id")],
            "documento": com_svc.documento(c)}


def _com(com_id: int) -> ComunicacaoJudiciario:
    return get_object_or_404(ComunicacaoJudiciario.objects.select_related("medida__protegida", "autor"), id=com_id)


@router.post("/casos/{medida_id}/comunicacao", response=ComunicacaoOut)
def abrir_comunicacao(request, medida_id: int):
    m = get_object_or_404(Medida, id=medida_id)
    c = com_svc.abrir_rascunho(m, request.user, timezone.now())
    registrar_acesso(request.user, "abrir_comunicacao", m)
    return _com_out(_com(c.id))


@router.get("/comunicacoes/{com_id}", response=ComunicacaoOut)
def ver_comunicacao(request, com_id: int):
    c = _com(com_id)
    registrar_acesso(request.user, "ver_comunicacao", c.medida)
    return _com_out(c)


@router.patch("/comunicacoes/{com_id}", response={200: ComunicacaoOut, 400: dict, 409: dict})
def editar_comunicacao(request, com_id: int, dados: ComunicacaoIn):
    c = _com(com_id)
    try:
        com_svc.atualizar_rascunho(c, dados.eventos, dados.texto)
    except ag.Conflito as e:
        return Status(409, {"detail": str(e)})
    except ValueError as e:
        return Status(400, {"detail": str(e)})
    registrar_acesso(request.user, "editar_comunicacao", c.medida)
    return Status(200, _com_out(_com(c.id)))


@router.post("/comunicacoes/{com_id}/enviar", response={200: ComunicacaoOut, 409: dict})
def enviar_comunicacao(request, com_id: int):
    from apps.tempo_real.despacho import notificar_evento

    c = _com(com_id)
    try:
        providencia = com_svc.registrar_envio(c, request.user, timezone.now())
    except ag.Conflito as e:
        return Status(409, {"detail": str(e)})
    registrar_acesso(request.user, "registrar_envio_comunicacao", c.medida)
    notificar_evento(providencia)
    return Status(200, _com_out(_com(c.id)))
