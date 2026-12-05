from datetime import datetime, timedelta
from statistics import median

from django.utils import timezone

from .models import Evento, Medida

JANELA_RECORRENCIA = timedelta(days=30)
MINIMO_RECORRENCIA = 3


def recorrencia(medida: Medida, agora: datetime) -> bool:
    """Padrão para avaliação da equipe: >= 3 eventos técnicos em 30 dias. Não é acusação."""
    return (
        medida.eventos.filter(tipo=Evento.Tipo.EVENTO_TECNICO, ocorrido_em__gte=agora - JANELA_RECORRENCIA).count()
        >= MINIMO_RECORRENCIA
    )


def tempo_ate_providencia_min(periodo: timedelta) -> float | None:
    inicio = timezone.now() - periodo
    tempos = []
    tecnicos = Evento.objects.filter(tipo=Evento.Tipo.EVENTO_TECNICO, ocorrido_em__gte=inicio)
    for t in tecnicos:
        prov = (
            Evento.objects.filter(medida_id=t.medida_id, tipo=Evento.Tipo.PROVIDENCIA, ocorrido_em__gte=t.ocorrido_em)
            .order_by("ocorrido_em")
            .first()
        )
        if prov:
            tempos.append((prov.ocorrido_em - t.ocorrido_em).total_seconds() / 60)
    return round(median(tempos), 1) if tempos else None
