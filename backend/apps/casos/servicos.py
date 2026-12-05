from datetime import timedelta

from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from django.http import Http404

from .models import Evento, Medida


def medida_de(usuario) -> Medida:
    pessoa = getattr(usuario, "pessoa", None)
    if pessoa is None:
        raise Http404
    campo = "protegida" if usuario.papel == "protegida" else "submetida"
    medida = Medida.objects.filter(Q(**{campo: pessoa}), ativa=True).first()
    if medida is None:
        raise Http404
    return medida


def registrar_relato(usuario, texto: str) -> Evento:
    return Evento.objects.create(
        medida=medida_de(usuario), tipo=Evento.Tipo.RELATO, autor=usuario, texto=texto.strip(), origem_relato=usuario.papel
    )


JANELA_EMERGENCIA = timedelta(minutes=2)


@transaction.atomic
def abrir_emergencia(usuario) -> Evento:
    """Pedido repetido (toque duplo, nova tentativa) reaproveita a emergência aberta dos últimos 2 min."""
    medida = Medida.objects.select_for_update().get(id=medida_de(usuario).id)
    aberta = medida.eventos.filter(
        tipo=Evento.Tipo.EMERGENCIA, avaliacao="pendente", autor=usuario, ocorrido_em__gte=timezone.now() - JANELA_EMERGENCIA
    ).first()
    if aberta:
        return aberta
    return Evento.objects.create(medida=medida, tipo=Evento.Tipo.EMERGENCIA, autor=usuario, texto="Pedido de ajuda (simulação)")


def responder_aviso(usuario, evento_id: int, resposta: str) -> Evento:
    medida = medida_de(usuario)
    evento = Evento.objects.filter(id=evento_id, medida=medida, tipo=Evento.Tipo.EVENTO_TECNICO).first()
    if evento is None:
        raise Http404
    evento.resposta_protegida = resposta
    evento.save(update_fields=["resposta_protegida"])
    return evento
