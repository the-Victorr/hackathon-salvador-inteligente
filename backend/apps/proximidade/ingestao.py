"""Ingestão de lotes assinados. O mesmo caminho serve dado ao vivo e dado atrasado (aparelho que ficou sem internet)."""
from dataclasses import dataclass, field
from datetime import datetime, timedelta

from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from apps.casos.models import Evento, Medida

from .assinatura import assinatura_valida
from .models import Aparelho, EstadoMedida, Posicao
from .motor import Ponto, avaliar, quem_se_moveu

LIMITE_RETROATIVO = timedelta(seconds=60)
LIMITE_FUTURO = timedelta(seconds=120)
LIMITE_LACUNA = timedelta(seconds=120)
JANELA_PAREAMENTO = timedelta(seconds=60)
ANTES_DO_EVENTO = timedelta(seconds=90)  # registro imparcial: compara com ~90 s antes


class AssinaturaInvalida(Exception):
    pass


@dataclass
class ResultadoIngestao:
    aceitas: int = 0
    duplicadas: int = 0
    eventos: list = field(default_factory=list)


def _hhmm(dt: datetime) -> str:
    return timezone.localtime(dt).strftime("%H:%M")


def _medidas_do_usuario(usuario):
    return Medida.objects.filter(Q(protegida__usuario=usuario) | Q(submetida__usuario=usuario), ativa=True).select_related(
        "protegida", "submetida"
    )


def _posicao_mais_proxima(usuario_id, t: datetime) -> Posicao | None:
    candidatas = Posicao.objects.filter(
        aparelho__usuario_id=usuario_id, horario_aparelho__range=(t - JANELA_PAREAMENTO, t + JANELA_PAREAMENTO)
    )
    return min(candidatas, key=lambda p: abs((p.horario_aparelho - t).total_seconds()), default=None)


def _par_por_chegada(usuario_id, recebido: datetime) -> Posicao | None:
    candidatas = Posicao.objects.filter(
        aparelho__usuario_id=usuario_id, recebido_em__range=(recebido - JANELA_PAREAMENTO, recebido + JANELA_PAREAMENTO)
    )
    return min(candidatas, key=lambda p: abs((p.recebido_em - recebido).total_seconds()), default=None)


def _ponto(pos: Posicao, pela_chegada: bool = False) -> Ponto:
    return Ponto(pos.lat, pos.lon, pos.recebido_em if pela_chegada else pos.horario_aparelho, pos.precisao_m)


def _parear(pos: Posicao, outro_id) -> tuple[Posicao | None, bool]:
    """Pareia pelo horário do aparelho; se algum relógio é suspeito, pareia pela hora de chegada ao servidor."""
    ultimo_do_outro = Posicao.objects.filter(aparelho__usuario_id=outro_id).order_by("-recebido_em", "-id").first()
    outro_suspeito = ultimo_do_outro is not None and ultimo_do_outro.relogio_suspeito
    if not pos.relogio_suspeito and not outro_suspeito:
        par = _posicao_mais_proxima(outro_id, pos.horario_aparelho)
        if par is not None and not par.relogio_suspeito:
            return par, False
    par = _par_por_chegada(outro_id, pos.recebido_em)
    return par, par is not None


def _posicao_mais_antiga(usuario_id, desde: datetime, ate: datetime) -> Posicao | None:
    return (Posicao.objects.filter(aparelho__usuario_id=usuario_id, horario_aparelho__range=(desde, ate))
            .order_by("horario_aparelho").first())


def _quem(medida: Medida, p: Ponto, s: Ponto, referencia: datetime, sentido: str,
          desde: datetime | None = None) -> str:
    """Registro imparcial: compara a posição mais antiga da janela (até ~90 s antes) com a atual.

    Sem dado na janela, "indeterminado".
    """
    desde = max(desde, referencia - ANTES_DO_EVENTO) if desde else referencia - ANTES_DO_EVENTO
    antes_p = _posicao_mais_antiga(medida.protegida.usuario_id, desde, referencia)
    antes_s = _posicao_mais_antiga(medida.submetida.usuario_id, desde, referencia)
    if antes_p is None or antes_s is None:
        return "indeterminado"
    return quem_se_moveu(_ponto(antes_p), _ponto(antes_s), p, s, sentido)


def _encerrar(medida: Medida, p: Ponto, s: Ponto) -> None:
    t = max(p.t, s.t)
    aberto = (medida.eventos.filter(tipo=Evento.Tipo.EVENTO_TECNICO, encerrado_em__isnull=True)
              .order_by("-ocorrido_em").first())
    if aberto is not None:
        aberto.encerrado_em = t
        # na saída, conta só o deslocamento depois do evento (não a chegada)
        aberto.quem_afastou = _quem(medida, p, s, t, "afastou", desde=aberto.ocorrido_em)
        aberto.save(update_fields=["encerrado_em", "quem_afastou"])


def _avaliar_medidas(pos: Posicao, usuario, agora: datetime) -> list[Evento]:
    eventos = []
    for medida in _medidas_do_usuario(usuario):
        eh_protegida = medida.protegida.usuario_id == usuario.id
        outro = medida.submetida.usuario_id if eh_protegida else medida.protegida.usuario_id
        if outro is None:
            continue
        par, pela_chegada = _parear(pos, outro)
        if par is None:
            continue
        a, b = _ponto(pos, pela_chegada), _ponto(par, pela_chegada)
        p, s = (a, b) if eh_protegida else (b, a)
        estado, _ = EstadoMedida.objects.select_for_update().get_or_create(medida=medida)
        estava_ativo = estado.ativo
        decisao = avaliar(estado, p, s, medida.raio_m)
        estado.save()
        if estava_ativo and not estado.ativo:
            _encerrar(medida, p, s)
        if decisao is None:
            continue
        suspeito = pela_chegada and (pos.relogio_suspeito or par.relogio_suspeito)
        atraso = agora - pos.horario_aparelho
        retroativo = not suspeito and atraso > LIMITE_RETROATIVO
        ocorrido = agora if suspeito else decisao.ocorrido_em
        if retroativo:
            texto = (f"Possível aproximação às {_hhmm(decisao.ocorrido_em)}, recebida às {_hhmm(agora)}; "
                     f"aparelho {round(atraso.total_seconds() / 60)} min sem conexão")
        else:
            texto = "Possível aproximação"
        lat, lon, raio = decisao.area
        eventos.append(Evento.objects.create(
            medida=medida, tipo=Evento.Tipo.EVENTO_TECNICO, ocorrido_em=ocorrido, recebido_em=agora, texto=texto,
            confianca=decisao.confianca, retroativo=retroativo, relogio_suspeito=suspeito,
            area_lat=lat, area_lon=lon, area_raio_m=raio,
            quem_aproximou=_quem(medida, p, s, decisao.ocorrido_em, "aproximou"),
        ))
    return eventos


def _lacuna(aparelho: Aparelho, inicio: datetime | None, fim: datetime, agora: datetime) -> list[Evento]:
    papel = "pessoa submetida" if aparelho.usuario.papel == "submetida" else "protegida"
    texto = f"Período sem dados do aparelho ({papel})" + (f": {_hhmm(inicio)} a {_hhmm(fim)}" if inicio else "")
    return [
        Evento.objects.create(medida=m, tipo=Evento.Tipo.LACUNA, ocorrido_em=inicio or fim, recebido_em=agora, texto=texto)
        for m in _medidas_do_usuario(aparelho.usuario)
    ]


@transaction.atomic
def ingerir_lote(aparelho: Aparelho, lote: dict, assinatura: str, agora: datetime) -> ResultadoIngestao:
    if lote.get("aparelho") != aparelho.id or not assinatura_valida(aparelho.chave, lote, assinatura):
        raise AssinaturaInvalida
    aparelho = Aparelho.objects.select_for_update().select_related("usuario").get(id=aparelho.id)
    resultado = ResultadoIngestao()
    for amostra in sorted(lote.get("amostras", []), key=lambda a: a["seq"]):
        seq = int(amostra["seq"])
        if Posicao.objects.filter(aparelho=aparelho, seq=seq).exists():
            resultado.duplicadas += 1
            continue
        t = datetime.fromisoformat(amostra["t"])
        ultimo_t = aparelho.ultimo_t_aparelho
        suspeito = t > agora + LIMITE_FUTURO or (ultimo_t is not None and t < ultimo_t)
        if aparelho.ultimo_seq and not suspeito:
            salto = seq > aparelho.ultimo_seq + 1
            longo = ultimo_t is not None and t - ultimo_t > LIMITE_LACUNA
            if salto or longo:
                resultado.eventos += _lacuna(aparelho, ultimo_t, t, agora)
        pos = Posicao.objects.create(
            aparelho=aparelho, seq=seq, lat=float(amostra["lat"]), lon=float(amostra["lon"]),
            precisao_m=float(amostra["precisao_m"]), horario_aparelho=t, recebido_em=agora, relogio_suspeito=suspeito,
        )
        aparelho.ultimo_seq = max(aparelho.ultimo_seq, seq)
        if not suspeito:
            aparelho.ultimo_t_aparelho = t
        resultado.aceitas += 1
        resultado.eventos += _avaliar_medidas(pos, aparelho.usuario, agora)
    aparelho.ultimo_contato = agora
    aparelho.save(update_fields=["ultimo_seq", "ultimo_t_aparelho", "ultimo_contato"])
    return resultado
