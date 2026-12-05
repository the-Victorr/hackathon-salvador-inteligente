import logging
import threading

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.db import transaction

from apps.casos.models import Evento

from .limite import atraso_aleatorio, pode_avisar_submetida
from .mensagens import agenda, aviso_protegida, aviso_submetida, evento_painel

GRUPO_PAINEL = "painel"
GRUPO_TODOS = "todos"


def grupo_usuario(usuario_id: int) -> str:
    return f"u.{usuario_id}"


log = logging.getLogger(__name__)


def _enviar(grupo: str, payload: dict) -> None:
    async_to_sync(get_channel_layer().group_send)(grupo, {"type": "enviar", "payload": payload})


def _enviar_seguro(grupo: str, payload: dict) -> None:
    try:
        _enviar(grupo, payload)
    except Exception:  # tempo real nunca derruba a requisição nem o simulador
        log.warning("falha ao enviar em tempo real para %s", grupo.split(".")[0])


def _ao_confirmar(f) -> None:
    """Só envia depois do commit: aviso de evento que sofreu rollback nunca sai."""
    transaction.on_commit(f)


def despachar(grupo: str, payload: dict, atraso_s: float = 0) -> None:
    if atraso_s > 0:
        _ao_confirmar(lambda: threading.Timer(atraso_s, _enviar_seguro, (grupo, payload)).start())
    else:
        _ao_confirmar(lambda: _enviar_seguro(grupo, payload))


def notificar_evento(evento: Evento) -> None:
    """Decide quem recebe o quê. Só evento técnico ao vivo chega aos celulares."""
    despachar(GRUPO_PAINEL, evento_painel(evento))
    if evento.tipo != Evento.Tipo.EVENTO_TECNICO or evento.retroativo:
        return
    medida = evento.medida
    protegida_id = medida.protegida.usuario_id
    submetida_id = medida.submetida.usuario_id
    if protegida_id:
        despachar(grupo_usuario(protegida_id), aviso_protegida(evento))
    if submetida_id and pode_avisar_submetida(medida.id):
        Evento.objects.filter(id=evento.id).update(avisado_submetida=True)
        despachar(grupo_usuario(submetida_id), aviso_submetida(), atraso_aleatorio())


def notificar_eventos(eventos) -> None:
    for evento in eventos:
        notificar_evento(evento)


def notificar_todos(payload: dict) -> None:
    despachar(GRUPO_TODOS, payload)


def notificar_agenda(guarnicoes, medida_id: int | None = None) -> None:
    """Painel e celulares das guarnições envolvidas recarregam a agenda. A submetida não recebe nada."""
    despachar(GRUPO_PAINEL, agenda(medida_id))
    for usuario_id in {g.usuario_id for g in guarnicoes if g is not None and g.usuario_id}:
        despachar(grupo_usuario(usuario_id), agenda(medida_id))
