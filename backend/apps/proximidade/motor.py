"""Motor de proximidade: funções puras, sem banco."""
import math
from dataclasses import dataclass
from datetime import datetime

RAIO_TERRA_M = 6_371_000
PERMANENCIA_S = 20  # tempo mínimo dentro do raio para disparar
MARGEM_SAIDA_M = 50  # histerese: só encerra acima de raio + 50 m
PRECISAO_BAIXA_M = 100  # acima disso, o evento sai com confiança baixa
GRADE_M = 100
RAIO_AREA_M = 150
METROS_POR_GRAU = 111_320


@dataclass(frozen=True)
class Ponto:
    lat: float
    lon: float
    t: datetime
    precisao_m: float


@dataclass(frozen=True)
class Decisao:
    tipo: str
    ocorrido_em: datetime
    confianca: str
    area: tuple[float, float, int]


def distancia_m(a: Ponto, b: Ponto) -> float:
    f1, f2 = math.radians(a.lat), math.radians(b.lat)
    df, dl = f2 - f1, math.radians(b.lon - a.lon)
    h = math.sin(df / 2) ** 2 + math.cos(f1) * math.cos(f2) * math.sin(dl / 2) ** 2
    return 2 * RAIO_TERRA_M * math.asin(math.sqrt(h))


def area_aproximada(lat: float, lon: float) -> tuple[float, float, int]:
    passo_lat = GRADE_M / METROS_POR_GRAU
    passo_lon = GRADE_M / (METROS_POR_GRAU * math.cos(math.radians(lat)))
    return round(lat / passo_lat) * passo_lat, round(lon / passo_lon) * passo_lon, RAIO_AREA_M


def avaliar(estado, p: Ponto, s: Ponto, raio_m: int) -> Decisao | None:
    """Atualiza `estado` (dentro_desde, ativo) e devolve uma Decisao só no início de uma aproximação."""
    d = distancia_m(p, s)
    t = max(p.t, s.t)
    if estado.ativo:
        if d > raio_m + MARGEM_SAIDA_M:
            estado.ativo = False
            estado.dentro_desde = None
        return None
    if d > raio_m:
        estado.dentro_desde = None
        return None
    if estado.dentro_desde is None:
        estado.dentro_desde = t
    if (t - estado.dentro_desde).total_seconds() < PERMANENCIA_S:
        return None
    estado.ativo = True
    confianca = "baixa" if max(p.precisao_m, s.precisao_m) > PRECISAO_BAIXA_M else "normal"
    meio = ((p.lat + s.lat) / 2, (p.lon + s.lon) / 2)
    return Decisao("inicio_aproximacao", estado.dentro_desde, confianca, area_aproximada(*meio))
