"""Regras da agenda de visitas das guarnições. As APIs só chamam estas funções."""
from datetime import date, datetime, timedelta

from django.db import transaction
from django.utils import timezone

from .models import Evento, Guarnicao, Medida, VisitaPlanejada

ENCAMINHAMENTOS = ("creas", "cras", "centro_mulher", "defensoria")
FREQUENCIA_SUGERIDA = {"alta": 2, "media": 7, "baixa": 15}  # suposição: confirmar com a equipe
FREQUENCIA_PADRAO = 7
_RISCO = {"alta": 0, "media": 1, "baixa": 2}
_ROTULO_RISCO = {"alta": "alto", "media": "médio", "baixa": "baixo"}
_GRUPO = {VisitaPlanejada.Motivo.EXTRA_ALERTA: 0, VisitaPlanejada.Motivo.EXTRA_MANUAL: 1}
_ORIGEM = {Evento.Tipo.EVENTO_TECNICO: "Aproximação detectada", Evento.Tipo.RELATO: "Relato da assistida",
           Evento.Tipo.EMERGENCIA: "Pedido de ajuda"}
PENDENTE = VisitaPlanejada.Situacao.PENDENTE


class Conflito(Exception):
    """Operação recusada pelo estado atual. A mensagem (pt-BR) vai no 409."""


def _dia(agora: datetime) -> date:
    return timezone.localtime(agora).date()


def mudar_situacao(medida: Medida, situacao: str) -> None:
    """Único ponto que muda a situação: `ativa` acompanha (só "acompanhando" liga apps e detecção)."""
    medida.situacao = situacao
    medida.ativa = situacao == Medida.Situacao.ACOMPANHANDO
    medida.save(update_fields=["situacao", "ativa"])


@transaction.atomic
def iniciar_acompanhamento(medida: Medida, *, prioridade: str, frequencia_dias: int, guarnicao: Guarnicao,
                           local_visita: str, dia: date) -> VisitaPlanejada:
    medida = Medida.objects.select_for_update().get(id=medida.id)
    if medida.situacao != Medida.Situacao.RECEBIDA:
        raise Conflito("Esta medida já está em acompanhamento.")
    medida.prioridade, medida.frequencia_visita_dias = prioridade, frequencia_dias
    medida.guarnicao, medida.local_visita = guarnicao, local_visita.strip()
    medida.save(update_fields=["prioridade", "frequencia_visita_dias", "guarnicao", "local_visita"])
    mudar_situacao(medida, Medida.Situacao.ACOMPANHANDO)
    return VisitaPlanejada.objects.create(medida=medida, data=dia, guarnicao=guarnicao)


def dias_atraso(v: VisitaPlanejada, dia: date) -> int:
    if v.situacao != PENDENTE or v.data >= dia:
        return 0
    return (dia - v.data).days


def chave_ordem(v: VisitaPlanejada, dia: date) -> tuple:
    """Pendentes primeiro: extra por alerta, extra pela equipe, atrasadas, rotina; por risco. Concluídas no fim."""
    if v.situacao != PENDENTE:
        return (1, v.concluida_em or timezone.now(), v.id)
    grupo = _GRUPO.get(v.motivo, 2 if v.data < dia else 3)
    return (0, grupo, _RISCO.get(v.medida.prioridade, 1), v.id)


def agenda_do_dia(dia: date, guarnicao: Guarnicao | None = None) -> list[VisitaPlanejada]:
    from django.db.models import Q

    inicio = timezone.make_aware(datetime.combine(dia, datetime.min.time()))
    fim = inicio + timedelta(days=1)
    # de hoje, atrasadas pendentes e atrasadas concluídas hoje (não somem depois de registradas)
    qs = VisitaPlanejada.objects.filter(
        Q(data=dia) | Q(situacao=PENDENTE, data__lt=dia) | Q(data__lt=dia, concluida_em__gte=inicio, concluida_em__lt=fim),
        medida__situacao=Medida.Situacao.ACOMPANHANDO,
    )
    if guarnicao is not None:
        qs = qs.filter(guarnicao=guarnicao)
    qs = qs.select_related("medida__protegida", "guarnicao", "evento_origem")
    return sorted(qs, key=lambda v: chave_ordem(v, dia))


def _quando(t: datetime, agora: datetime) -> str:
    local, hoje = timezone.localtime(t), _dia(agora)
    d = local.date()
    rotulo = "hoje" if d == hoje else "ontem" if d == hoje - timedelta(days=1) else f"{d:%d/%m}"
    return f"{rotulo}, {local:%H:%M}"


def descrever_motivo(v: VisitaPlanejada, agora: datetime) -> str:
    if v.motivo == VisitaPlanejada.Motivo.EXTRA_ALERTA and v.evento_origem is not None:
        ev = v.evento_origem
        texto = f"{_ORIGEM.get(ev.tipo, 'Alerta')} {_quando(ev.ocorrido_em, agora)}"
        if ev.tipo == Evento.Tipo.EVENTO_TECNICO and ev.avaliacao == "pendente":
            texto += ", aguardando avaliação"
        return texto
    if v.motivo == VisitaPlanejada.Motivo.EXTRA_MANUAL:
        return f"Extra pela equipe: {v.nota}" if v.nota else "Extra pela equipe"
    atraso = dias_atraso(v, _dia(agora))
    if atraso:
        texto = f"Atrasada {atraso} dia" + ("s" if atraso > 1 else "")
        return f"{texto} · {v.nota}" if v.nota else texto
    return f"Rotina · risco {_ROTULO_RISCO.get(v.medida.prioridade, 'médio')}"


def resumo_7_dias(medida: Medida, agora: datetime) -> dict:
    eventos = medida.eventos.filter(ocorrido_em__gte=agora - timedelta(days=7), ocorrido_em__lte=agora)
    contar = lambda tipo: eventos.filter(tipo=tipo).count()  # noqa: E731
    return {"alertas": contar(Evento.Tipo.EVENTO_TECNICO), "relatos": contar(Evento.Tipo.RELATO),
            "visitas": contar(Evento.Tipo.VISITA)}


def _agendar_proxima(medida: Medida, dia: date, encontrada: bool, nota: str = "") -> VisitaPlanejada | None:
    """Encontrada: próxima pela frequência. Não encontrada: volta amanhã (antecipa a próxima, se houver)."""
    futura = medida.visitas_planejadas.filter(situacao=PENDENTE, data__gt=dia).order_by("data", "id").first()
    amanha = dia + timedelta(days=1)
    if futura is not None:
        if not encontrada and futura.data > amanha:
            futura.data, futura.nota = amanha, nota
            futura.save(update_fields=["data", "nota"])
        return futura
    data = dia + timedelta(days=medida.frequencia_visita_dias or FREQUENCIA_PADRAO) if encontrada else amanha
    return VisitaPlanejada.objects.create(medida=medida, data=data, guarnicao=medida.guarnicao, nota=nota)


@transaction.atomic
def registrar_visita(visita: VisitaPlanejada, usuario, *, encontrada: bool, procurou: bool | None, relato_procura: str,
                     descumprimento: bool | None, encaminhamentos: list[str], observacoes: str,
                     agora: datetime) -> Evento:
    """Registro da guarnição. Sinais de descumprimento vão para avaliação; nunca criam violação confirmada."""
    visita = VisitaPlanejada.objects.select_for_update().select_related("medida").get(id=visita.id)
    if visita.situacao != PENDENTE:
        raise Conflito("Esta visita já foi registrada.")
    if not encontrada:
        procurou, relato_procura, descumprimento, encaminhamentos = None, "", None, []
    evento = Evento.objects.create(
        medida=visita.medida, tipo=Evento.Tipo.VISITA, autor=usuario, ocorrido_em=agora, recebido_em=agora,
        texto=observacoes.strip(), visita_encontrada=encontrada, visita_procurou=procurou,
        visita_relato_procura=(relato_procura or "").strip() if procurou else "",
        visita_descumprimento=descumprimento, visita_encaminhamentos=list(encaminhamentos),
    )
    visita.situacao = VisitaPlanejada.Situacao.FEITA if encontrada else VisitaPlanejada.Situacao.NAO_ENCONTRADA
    visita.concluida_em, visita.registro = agora, evento
    visita.save(update_fields=["situacao", "concluida_em", "registro"])
    dia = _dia(agora)
    _agendar_proxima(visita.medida, dia, encontrada, "" if encontrada else f"Não encontrada em {dia:%d/%m}")
    return evento


@transaction.atomic
def concluir_pelo_painel(medida: Medida, usuario, texto: str, agora: datetime) -> Evento:
    """Visita registrada no painel (texto livre): fecha as pendentes de até hoje e agenda a próxima."""
    evento = Evento.objects.create(medida=medida, tipo=Evento.Tipo.VISITA, autor=usuario, texto=texto)
    dia = _dia(agora)
    fechadas = medida.visitas_planejadas.filter(situacao=PENDENTE, data__lte=dia).update(
        situacao=VisitaPlanejada.Situacao.FEITA, concluida_em=agora, registro=evento
    )
    if fechadas:
        _agendar_proxima(medida, dia, encontrada=True)
    return evento


def _pendente_ate(medida: Medida, dia: date):
    return medida.visitas_planejadas.filter(situacao=PENDENTE, data__lte=dia)


@transaction.atomic
def criar_extra(medida: Medida, *, guarnicao: Guarnicao | None, nota: str, dia: date) -> VisitaPlanejada:
    medida = Medida.objects.select_for_update().get(id=medida.id)
    if medida.situacao != Medida.Situacao.ACOMPANHANDO:
        raise Conflito("Esta medida não está em acompanhamento.")
    if _pendente_ate(medida, dia).exists():
        raise Conflito("Já existe visita pendente para esta medida hoje.")
    return VisitaPlanejada.objects.create(medida=medida, data=dia, guarnicao=guarnicao or medida.guarnicao,
                                          motivo=VisitaPlanejada.Motivo.EXTRA_MANUAL, nota=nota.strip())


@transaction.atomic
def reatribuir(visita: VisitaPlanejada, guarnicao: Guarnicao) -> Guarnicao | None:
    # sem select_related: no Postgres, FOR UPDATE não aceita o lado opcional (guarnição pode ser nula) de um JOIN
    visita = VisitaPlanejada.objects.select_for_update().get(id=visita.id)
    if visita.situacao != PENDENTE:
        raise Conflito("Só dá para reatribuir uma visita pendente.")
    anterior = visita.guarnicao
    visita.guarnicao = guarnicao
    visita.save(update_fields=["guarnicao"])
    return anterior


@transaction.atomic
def puxar_visita_por_alerta(evento: Evento, dia: date) -> VisitaPlanejada | None:
    """Um alerta põe a assistida no topo da agenda de hoje da guarnição responsável (uma visita só)."""
    medida = Medida.objects.select_for_update().get(id=evento.medida_id)
    if medida.situacao != Medida.Situacao.ACOMPANHANDO or medida.guarnicao_id is None:
        return None
    pendentes = _pendente_ate(medida, dia)
    if pendentes.filter(motivo=VisitaPlanejada.Motivo.EXTRA_ALERTA).exists():
        return None
    visita = pendentes.order_by("data", "id").first()
    if visita is None:
        return VisitaPlanejada.objects.create(medida=medida, data=dia, guarnicao=medida.guarnicao,
                                              motivo=VisitaPlanejada.Motivo.EXTRA_ALERTA, evento_origem=evento)
    visita.motivo, visita.evento_origem = VisitaPlanejada.Motivo.EXTRA_ALERTA, evento
    visita.save(update_fields=["motivo", "evento_origem"])
    return visita
