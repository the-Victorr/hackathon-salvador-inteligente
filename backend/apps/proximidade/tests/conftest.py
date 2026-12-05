from dataclasses import dataclass
from datetime import datetime, timedelta

import pytest
from django.utils import timezone

from apps.proximidade.motor import Ponto

BASE_LAT, BASE_LON = -12.8900, -38.3270
T0 = datetime(2026, 11, 17, 14, 0, 0, tzinfo=timezone.get_current_timezone())


@dataclass
class EstadoMemoria:
    dentro_desde: datetime | None = None
    ativo: bool = False


def P(t=0, precisao_m=10.0):
    return Ponto(BASE_LAT, BASE_LON, T0 + timedelta(seconds=t), precisao_m)


def S(dist=0.0, t=0, precisao_m=10.0):
    return Ponto(BASE_LAT + dist / 111320, BASE_LON, T0 + timedelta(seconds=t), precisao_m)


@pytest.fixture
def estado():
    return EstadoMemoria()


@pytest.fixture
def estado_ativo():
    return EstadoMemoria(dentro_desde=T0, ativo=True)


@pytest.fixture
def aparelhos(medida):
    from apps.proximidade.models import Aparelho

    ap = Aparelho.objects.create(usuario=medida.protegida.usuario, chave="chave-protegida-teste")
    asub = Aparelho.objects.create(usuario=medida.submetida.usuario, chave="chave-submetida-teste")
    return ap, asub


def lote(aparelho, amostras):
    """amostras: [(seq, dist_ou_None_para_base, t_datetime, precisao)]"""
    itens = []
    for seq, dist, t, precisao in amostras:
        lat = BASE_LAT + (dist or 0) / 111320
        itens.append({"seq": seq, "lat": lat, "lon": BASE_LON, "precisao_m": precisao, "t": t.isoformat()})
    return {"aparelho": aparelho.id, "amostras": itens}
