"""Porta da mulher protegida. Só os dados dela; nenhum schema compartilhado com a submetida."""
from datetime import datetime
from typing import Literal

from ninja import Router, Schema
from ninja.responses import Status
from pydantic import field_validator

from apps.contas.auth import AuthProtegida

from . import servicos
from .models import Evento


def _notificar(evento):
    from apps.tempo_real.despacho import notificar_evento

    notificar_evento(evento)

router = Router(auth=AuthProtegida(), tags=["protegida"])


class MedidaProtegidaOut(Schema):
    numero: str
    vara: str
    raio_m: int
    situacao: str


class AvisoProtegidaOut(Schema):
    id: int
    ocorrido_em: datetime
    confianca: str
    resposta: str | None


class RespostaIn(Schema):
    resposta: Literal["ajuda", "segura"]


class RelatoProtegidaIn(Schema):
    texto: str

    @field_validator("texto")
    @classmethod
    def nao_vazio(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("O relato não pode ficar vazio.")
        return v[:2000]


class RelatoProtegidaOut(Schema):
    id: int
    texto: str
    origem: str
    registrado_em: datetime


@router.get("/minha-medida", response=MedidaProtegidaOut)
def minha_medida(request):
    m = servicos.medida_de(request.user)
    return {"numero": m.numero, "vara": m.vara, "raio_m": m.raio_m, "situacao": "ativa" if m.ativa else "encerrada"}


@router.get("/avisos", response=list[AvisoProtegidaOut])
def avisos(request):
    m = servicos.medida_de(request.user)
    qs = m.eventos.filter(tipo=Evento.Tipo.EVENTO_TECNICO, retroativo=False).order_by("-ocorrido_em")
    return [{"id": e.id, "ocorrido_em": e.ocorrido_em, "confianca": e.confianca, "resposta": e.resposta_protegida} for e in qs]


@router.post("/avisos/{evento_id}/resposta", response={200: AvisoProtegidaOut})
def responder(request, evento_id: int, dados: RespostaIn):
    e = servicos.responder_aviso(request.user, evento_id, dados.resposta)
    _notificar(e)
    return {"id": e.id, "ocorrido_em": e.ocorrido_em, "confianca": e.confianca, "resposta": e.resposta_protegida}


@router.post("/emergencia", response={201: dict})
def emergencia(request):
    e = servicos.abrir_emergencia(request.user)
    _notificar(e)
    return Status(201, {"id": e.id, "mensagem": "Pedido enviado (simulação)"})


@router.get("/relatos", response=list[RelatoProtegidaOut])
def relatos(request):
    m = servicos.medida_de(request.user)
    qs = m.eventos.filter(tipo=Evento.Tipo.RELATO, origem_relato="protegida", autor=request.user).order_by("-ocorrido_em")
    return [{"id": e.id, "texto": e.texto, "origem": "protegida", "registrado_em": e.ocorrido_em} for e in qs]


@router.post("/relatos", response={201: RelatoProtegidaOut})
def novo_relato(request, dados: RelatoProtegidaIn):
    e = servicos.registrar_relato(request.user, dados.texto)
    _notificar(e)
    return Status(201, {"id": e.id, "texto": e.texto, "origem": "protegida", "registrado_em": e.ocorrido_em})


@router.get("/estado")
def estado(request):
    """Para ressincronizar ao reconectar: o aviso ao vivo ainda sem resposta dos últimos 2 min (aviso velho não volta)."""
    from datetime import timedelta

    from django.utils import timezone

    m = servicos.medida_de(request.user)
    e = (m.eventos.filter(tipo=Evento.Tipo.EVENTO_TECNICO, retroativo=False, resposta_protegida=None,
                          ocorrido_em__gte=timezone.now() - timedelta(seconds=120)).order_by("-ocorrido_em").first())
    return {"aviso_pendente": {"id": e.id, "confianca": e.confianca} if e else None}


@router.get("/ping")
def ping(request):
    return {"ok": True}
