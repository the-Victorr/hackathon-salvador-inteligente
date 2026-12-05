"""Simulador roteirizado. Faz o papel dos aparelhos: gera amostras e as entrega pelo MESMO caminho de um celular real
(lote assinado -> ingerir_lote). Os horários são o relógio real; a velocidade só acelera o deslocamento longe do
encontro. Perto (raio + 100 m) roda em 1x, para a permanência de 20 s ser real."""
import json
from dataclasses import dataclass
from datetime import datetime
from functools import lru_cache
from pathlib import Path

from django.db import transaction

from apps.casos.models import Medida
from apps.proximidade.assinatura import assinar
from apps.proximidade.ingestao import ingerir_lote
from apps.proximidade.models import Aparelho
from apps.proximidade.motor import Ponto, distancia_m
from apps.tempo_real.despacho import notificar_agenda, notificar_eventos

from .models import DemoEstado, FilaOffline

PASTA = Path(__file__).resolve().parent / "trajetos"
CENARIOS = ("A", "B", "C", "R")
ATORES = ("protegida", "submetida")
FALHAS = ("sem_internet", "gps_impreciso", "indisponivel")
PRECISAO_IMPRECISA_M = 250.0
MARGEM_LENTO_M = 100
NUMERO_MEDIDA_DEMO = "0012"


@dataclass(frozen=True)
class Amostra:
    ator: str
    lat: float
    lon: float
    precisao_m: float
    t: datetime


@lru_cache(maxsize=8)
def carregar_trajeto(cenario: str) -> dict:
    return json.loads((PASTA / f"{cenario}.json").read_text())


def _posicao(pontos: list, t: float) -> tuple[float, float, float]:
    if t <= pontos[0][0]:
        return tuple(pontos[0][1:])
    for (t0, la0, lo0, p0), (t1, la1, lo1, p1) in zip(pontos, pontos[1:], strict=False):
        if t0 <= t <= t1:
            f = 0 if t1 == t0 else (t - t0) / (t1 - t0)
            return la0 + (la1 - la0) * f, lo0 + (lo1 - lo0) * f, p0 + (p1 - p0) * f
    return tuple(pontos[-1][1:])


def _posicoes(cenario: str, t_sim: float) -> dict:
    return {ator: _posicao(pts, t_sim) for ator, pts in carregar_trajeto(cenario)["atores"].items()}


def _perto(pos: dict, raio_m: int, agora: datetime) -> bool:
    (la1, lo1, _), (la2, lo2, _) = pos["protegida"], pos["submetida"]
    return distancia_m(Ponto(la1, lo1, agora, 0), Ponto(la2, lo2, agora, 0)) <= raio_m + MARGEM_LENTO_M


def _raio_demo() -> int:
    m = Medida.objects.filter(numero=NUMERO_MEDIDA_DEMO).first()
    return m.raio_m if m else 300


def avancar(estado: DemoEstado, dt_real: float, agora: datetime) -> list[Amostra]:
    if not estado.cenario:
        return []
    duracao = carregar_trajeto(estado.cenario)["duracao_s"]
    if not estado.pausado and estado.t_sim < duracao:
        atual = _posicoes(estado.cenario, estado.t_sim)
        vel = 1 if _perto(atual, _raio_demo(), agora) else estado.velocidade
        estado.t_sim = min(estado.t_sim + dt_real * vel, duracao)
    pos = _posicoes(estado.cenario, estado.t_sim)
    return [Amostra(ator, la, lo, p, agora) for ator, (la, lo, p) in pos.items()]


def _aparelho(ator: str) -> Aparelho | None:
    m = Medida.objects.filter(numero=NUMERO_MEDIDA_DEMO).select_related("protegida", "submetida").first()
    if m is None:
        return None
    pessoa = m.protegida if ator == "protegida" else m.submetida
    return Aparelho.objects.filter(usuario_id=pessoa.usuario_id).first()


def _entregar(aparelho: Aparelho, amostras: list[dict], agora: datetime, cenario: str | None) -> None:
    lote = {"aparelho": aparelho.id, "amostras": amostras}
    r = ingerir_lote(aparelho, lote, assinar(aparelho.chave, lote), agora)
    notificar_eventos(r.eventos)
    if cenario == "A":
        _puxar_visitas(r.eventos)


def _puxar_visitas(eventos) -> None:
    """Cenário A: o alerta ao vivo põe a Ana no topo da agenda de hoje da guarnição dela."""
    from django.utils import timezone

    from apps.casos.agenda import puxar_visita_por_alerta
    from apps.casos.models import Evento

    for ev in eventos:
        if ev.tipo == Evento.Tipo.EVENTO_TECNICO and not ev.retroativo:
            v = puxar_visita_por_alerta(ev, timezone.localdate())
            if v is not None:
                notificar_agenda([v.guarnicao], v.medida_id)


def aplicar(amostras: list[Amostra], estado: DemoEstado, agora: datetime) -> None:
    for a in amostras:
        falhas = estado.falhas.get(a.ator, [])
        if "indisponivel" in falhas:
            continue  # aparelho desligado: não gera nada
        aparelho = _aparelho(a.ator)
        if aparelho is None:
            continue
        estado.seq[a.ator] = estado.seq.get(a.ator, 0) + 1
        dado = {"seq": estado.seq[a.ator], "lat": a.lat, "lon": a.lon,
                "precisao_m": PRECISAO_IMPRECISA_M if "gps_impreciso" in falhas else round(a.precisao_m, 1),
                "t": a.t.isoformat()}
        if "sem_internet" in falhas:
            FilaOffline.objects.create(aparelho=aparelho, amostra=dado)
        else:
            _entregar(aparelho, [dado], agora, estado.cenario)


def descarregar_fila(ator: str, agora: datetime) -> None:
    aparelho = _aparelho(ator)
    if aparelho is None:
        return
    fila = list(FilaOffline.objects.filter(aparelho=aparelho).order_by("id"))
    if fila:
        _entregar(aparelho, [f.amostra for f in fila], agora, None)  # retroativo nunca puxa visita
        FilaOffline.objects.filter(id__in=[f.id for f in fila]).delete()


@transaction.atomic
def iniciar_cenario(cenario: str, velocidade: int, agora: datetime) -> DemoEstado:
    from django.core.cache import cache

    from apps.proximidade.models import EstadoMedida

    from .semente import carregar_historico_b

    estado = DemoEstado.carregar(travar=True)
    for ator in ATORES:
        if "sem_internet" in estado.falhas.get(ator, []):
            descarregar_fila(ator, agora)
    estado.cenario, estado.velocidade, estado.pausado, estado.t_sim = cenario, velocidade, False, 0.0
    estado.falhas = {"protegida": [], "submetida": []}
    estado.save()
    medida = Medida.objects.filter(numero=NUMERO_MEDIDA_DEMO).first()
    if medida:
        EstadoMedida.objects.filter(medida=medida).delete()
        cache.delete(f"aviso_submetida:{medida.id}")
        if cenario == "B":
            carregar_historico_b(medida, agora)
    return estado


@transaction.atomic
def mudar_falha(ator: str, tipo: str, ativa: bool, agora: datetime) -> DemoEstado:
    estado = DemoEstado.carregar(travar=True)
    atuais = [f for f in estado.falhas.get(ator, []) if f != tipo]
    if ativa:
        atuais.append(tipo)
    estado.falhas = {**estado.falhas, ator: atuais}
    estado.save()
    if not ativa and tipo == "sem_internet":
        descarregar_fila(ator, agora)
    return estado
