"""Porta da pessoa submetida à medida. Nada da protegida passa por aqui: nem nome, nem lugar, nem hora exata."""
from datetime import datetime

from django.shortcuts import get_object_or_404
from django.utils import timezone
from ninja import Router, Schema
from ninja.responses import Status
from pydantic import field_validator

from apps.contas.auth import AuthSubmetida

from . import servicos
from .models import EncontroReeducacao, Evento
from .reeducacao import registrar_checkin, resumo_reeducacao

router = Router(auth=AuthSubmetida(), tags=["submetida"])


class ObrigacoesOut(Schema):
    numero: str
    vara: str
    raio_m: int
    obrigacoes: list[str]


class AvisoSubmetidaOut(Schema):
    data: str


class RelatoSubmetidaIn(Schema):
    texto: str

    @field_validator("texto")
    @classmethod
    def nao_vazio(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("O relato não pode ficar vazio.")
        return v[:2000]


class RelatoSubmetidaOut(Schema):
    id: int
    texto: str


def _obrigacoes(raio_m: int) -> list[str]:
    return [
        f"Manter afastamento mínimo de {raio_m} metros da pessoa protegida (valor de exemplo).",
        "Não fazer contato por nenhum meio: ligação, mensagem, redes sociais ou por outras pessoas.",
        "Não frequentar a residência nem o local de trabalho da pessoa protegida.",
        "Se perceber que está perto de uma área restrita, afaste-se imediatamente.",
    ]


@router.get("/obrigacoes", response=ObrigacoesOut)
def obrigacoes(request):
    m = servicos.medida_de(request.user)
    return {"numero": m.numero, "vara": m.vara, "raio_m": m.raio_m, "obrigacoes": _obrigacoes(m.raio_m)}


@router.get("/avisos", response=list[AvisoSubmetidaOut])
def avisos(request):
    m = servicos.medida_de(request.user)
    datas = m.eventos.filter(tipo=Evento.Tipo.EVENTO_TECNICO, avisado_submetida=True).order_by("-ocorrido_em")
    from django.utils import timezone

    return [{"data": timezone.localdate(e.ocorrido_em).isoformat()} for e in datas]


@router.post("/relatos", response={201: RelatoSubmetidaOut})
def novo_relato(request, dados: RelatoSubmetidaIn):
    e = servicos.registrar_relato(request.user, dados.texto)
    from apps.tempo_real.despacho import notificar_evento

    notificar_evento(e)
    return Status(201, {"id": e.id, "texto": e.texto})


class ProximoEncontroOut(Schema):
    inicio: datetime
    tema: str
    local: str


class EncontroOut(ProximoEncontroOut):
    id: int
    presenca: str
    ponto_lat: float | None
    ponto_lon: float | None
    checkin_aberto: bool


class CheckinIn(Schema):
    lat: float
    lon: float
    selfie: str = ""  # data URL base64 da selfie (anunciada e consentida)

    @field_validator("lat")
    @classmethod
    def _lat(cls, v: float) -> float:
        if not -90 <= v <= 90:
            raise ValueError("latitude inválida")
        return v

    @field_validator("lon")
    @classmethod
    def _lon(cls, v: float) -> float:
        if not -180 <= v <= 180:
            raise ValueError("longitude inválida")
        return v

    @field_validator("selfie")
    @classmethod
    def _selfie(cls, v: str) -> str:
        v = v.strip()
        if v and not v.startswith("data:image/"):
            raise ValueError("selfie deve ser uma imagem")
        if len(v) > 4_000_000:  # ~3 MB em base64
            raise ValueError("selfie grande demais")
        return v


class ReeducacaoOut(Schema):
    realizados: int
    previstos_ate_hoje: int
    total: int
    adesao_pct: int | None
    proximo: ProximoEncontroOut | None
    encontros: list[EncontroOut]


@router.get("/reeducacao", response=ReeducacaoOut)
def reeducacao(request):
    return resumo_reeducacao(servicos.medida_de(request.user), timezone.now())


@router.post("/reeducacao/{encontro_id}/checkin", response={200: ReeducacaoOut, 409: dict})
def checkin_reeducacao(request, encontro_id: int, dados: CheckinIn):
    """A própria pessoa submetida bate o ponto no encontro. Presença vira 'presente' só se bater local e horário."""
    medida = servicos.medida_de(request.user)
    encontro = get_object_or_404(EncontroReeducacao, id=encontro_id, medida=medida)
    if encontro.ponto_lat is None or encontro.ponto_lon is None:
        return Status(409, {"detail": "Esse encontro não tem local para registrar presença."})
    registrar_checkin(encontro, dados.lat, dados.lon, dados.selfie, timezone.now())
    return resumo_reeducacao(medida, timezone.now())


@router.get("/estado")
def estado(request):
    """Para ressincronizar ao reconectar: se houve aviso nos últimos 120 s, mostra de novo o texto fixo."""
    from datetime import timedelta

    from django.utils import timezone

    from apps.tempo_real.limite import ATRASO_MAXIMO_S
    from apps.tempo_real.mensagens import aviso_submetida

    m = servicos.medida_de(request.user)
    agora = timezone.now()
    vistos = set(request.session.get("avisos_reentregues", []))
    recente = (
        m.eventos.filter(tipo=Evento.Tipo.EVENTO_TECNICO, avisado_submetida=True,
                         ocorrido_em__gte=agora - timedelta(seconds=120),
                         recebido_em__lte=agora - timedelta(seconds=ATRASO_MAXIMO_S))
        .exclude(id__in=vistos).order_by("-recebido_em").first()
    )
    if recente is None:
        return {"aviso": None}
    # reentrega no máximo uma vez por aviso, e só depois do atraso aleatório (não adianta consultar sem parar)
    request.session["avisos_reentregues"] = sorted(vistos | {recente.id})[-20:]
    return {"aviso": aviso_submetida()}


@router.get("/ping")
def ping(request):
    return {"ok": True}
