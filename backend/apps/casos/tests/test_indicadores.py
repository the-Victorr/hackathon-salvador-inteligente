from datetime import timedelta

from django.utils import timezone

from apps.casos.indicadores import recorrencia, tempo_ate_providencia_min
from apps.casos.models import Evento


def _tecnico(medida, dias):
    return Evento.objects.create(medida=medida, tipo="evento_tecnico", ocorrido_em=timezone.now() - timedelta(days=dias))


def test_recorrencia_3_em_30_dias(medida, outra_medida):
    for d in (1, 10, 25):
        _tecnico(medida, d)
    for d in (1, 40):
        _tecnico(outra_medida, d)
    agora = timezone.now()
    assert recorrencia(medida, agora) is True
    assert recorrencia(outra_medida, agora) is False


def test_tempo_ate_providencia_mediana(medida):
    agora = timezone.now()
    for minutos in (10, 30, 50):
        t = agora - timedelta(hours=minutos)
        Evento.objects.create(medida=medida, tipo="evento_tecnico", ocorrido_em=t)
        Evento.objects.create(medida=medida, tipo="providencia", ocorrido_em=t + timedelta(minutes=minutos))
    assert tempo_ate_providencia_min(timedelta(days=30)) == 30


def test_indicadores_endpoint(client_painel, caso_completo):
    d = client_painel.get("/api/painel/indicadores").json()
    assert d["assistidas_ativas"] == 1 and d["eventos_por_tipo"]["evento_tecnico"] == 1
    assert "tempo_ate_providencia_min" in d and "visitas_realizadas_30d" in d
