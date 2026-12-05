"""Porta do celular da guarnição. Exige 2FA; vê só as visitas de hoje atribuídas a ela (o resto é 404)."""
from datetime import datetime
from typing import Literal

from django.http import Http404
from django.utils import timezone
from ninja import Router, Schema
from ninja.responses import Status
from pydantic import field_validator, model_validator

from apps.contas.auth import AuthGuarnicao
from apps.seguranca.auditoria import registrar_acesso

from .agenda import Conflito, agenda_do_dia, descrever_motivo, dias_atraso, registrar_visita, resumo_7_dias
from .models import Guarnicao, VisitaPlanejada

router = Router(auth=AuthGuarnicao(), tags=["guarnicao"])


class ResumoOut(Schema):
    alertas: int
    relatos: int
    visitas: int


class VisitaGuarnicaoOut(Schema):
    id: int
    numero: str
    nome_assistida: str
    local_visita: str
    motivo: str
    motivo_texto: str
    destaque: bool
    situacao: str
    dias_atraso: int
    concluida_em: datetime | None
    resumo_7d: ResumoOut


class GuarnicaoOut(Schema):
    nome: str
    viatura: str
    integrantes: str


class AgendaGuarnicaoOut(Schema):
    guarnicao: GuarnicaoOut
    feitas: int
    total: int
    visitas: list[VisitaGuarnicaoOut]


class RegistroIn(Schema):
    encontrada: bool
    procurou: bool | None = None
    relato_procura: str = ""
    descumprimento: bool | None = None
    encaminhamentos: list[Literal["creas", "cras", "centro_mulher", "defensoria"]] = []
    observacoes: str = ""

    @field_validator("relato_procura", "observacoes")
    @classmethod
    def limpar(cls, v: str) -> str:
        return v.strip()[:2000]

    @model_validator(mode="after")
    def respostas_obrigatorias(self):
        if self.encontrada and (self.procurou is None or self.descumprimento is None):
            raise ValueError("Responda se ele procurou ou ameaçou e se há sinais de descumprimento.")
        return self


def _minha_guarnicao(request) -> Guarnicao:
    g = Guarnicao.objects.filter(usuario=request.user).first()
    if g is None:
        raise Http404
    return g


def _da_agenda(request, visita_id: int) -> tuple[Guarnicao, VisitaPlanejada]:
    g = _minha_guarnicao(request)
    visita = next((v for v in agenda_do_dia(timezone.localdate(), g) if v.id == visita_id), None)
    if visita is None:
        raise Http404
    return g, visita


def _item(v: VisitaPlanejada, agora) -> dict:
    m = v.medida
    return {
        "id": v.id, "numero": m.numero, "nome_assistida": m.protegida.nome, "local_visita": m.local_visita,
        "motivo": v.motivo, "motivo_texto": descrever_motivo(v, agora),
        "destaque": v.motivo != VisitaPlanejada.Motivo.ROTINA, "situacao": v.situacao,
        "dias_atraso": dias_atraso(v, timezone.localtime(agora).date()), "concluida_em": v.concluida_em,
        "resumo_7d": resumo_7_dias(m, agora),
    }


@router.get("/ping")
def ping(request):
    return {"ok": True}


@router.get("/agenda", response=AgendaGuarnicaoOut)
def agenda(request):
    g = _minha_guarnicao(request)
    agora = timezone.now()
    visitas = agenda_do_dia(timezone.localdate(), g)
    registrar_acesso(request.user, "ver_agenda_guarnicao", g)
    return {
        "guarnicao": {"nome": g.nome, "viatura": g.viatura, "integrantes": g.integrantes},
        "feitas": sum(v.situacao != VisitaPlanejada.Situacao.PENDENTE for v in visitas), "total": len(visitas),
        "visitas": [_item(v, agora) for v in visitas],
    }


@router.get("/visitas/{visita_id}", response=VisitaGuarnicaoOut)
def visita(request, visita_id: int):
    _, v = _da_agenda(request, visita_id)
    registrar_acesso(request.user, "abrir_visita", v.medida)
    return _item(v, timezone.now())


@router.post("/visitas/{visita_id}/registro", response={201: dict, 409: dict})
def registro(request, visita_id: int, dados: RegistroIn):
    from apps.tempo_real.despacho import notificar_agenda, notificar_evento

    g, v = _da_agenda(request, visita_id)
    try:
        evento = registrar_visita(v, request.user, encontrada=dados.encontrada, procurou=dados.procurou,
                                  relato_procura=dados.relato_procura, descumprimento=dados.descumprimento,
                                  encaminhamentos=dados.encaminhamentos, observacoes=dados.observacoes,
                                  agora=timezone.now())
    except Conflito as e:
        return Status(409, {"detail": str(e)})
    registrar_acesso(request.user, "registrar_visita_guarnicao", v.medida)
    notificar_evento(evento)
    notificar_agenda([g], v.medida_id)
    v.refresh_from_db(fields=["situacao"])
    return Status(201, {"situacao": v.situacao})
