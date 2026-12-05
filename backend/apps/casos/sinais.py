"""Sinais de perseguição para a equipe avaliar. Lê só `Evento` (nunca posições) e nunca decide nada sozinho.

A reiteração é o que caracteriza a perseguição (art. 147-A do Código Penal). Aproximações em que o registro
imparcial mostra que foi a protegida quem entrou no raio não contam como sinal contra a pessoa submetida.
"""
import math
from collections import Counter
from datetime import datetime, timedelta

from django.utils import timezone

from .models import Evento, Medida

AVISO = "Sinais para avaliação da equipe. Não é conclusão."
JANELA = timedelta(days=30)
METADE = timedelta(days=14)
MINIMO_REITERACAO = 3
MINIMO_ESCALADA = 2
MESMA_AREA_M = 300
MINIMO_MESMA_AREA = 2
FAIXA_HORAS = 2
MINIMO_HORARIO = 3


def _metros(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6_371_000
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def _datas(eventos: list[Evento]) -> list[str]:
    return [e.ocorrido_em.isoformat() for e in eventos]


def _sinal(chave: str, titulo: str, detalhe: str, eventos: list[Evento]) -> dict:
    return {"chave": chave, "titulo": titulo, "detalhe": detalhe, "datas": _datas(eventos)}


def _maior_grupo_na_mesma_area(eventos: list[Evento]) -> list[Evento]:
    com_area = [e for e in eventos if e.area_lat is not None and e.area_lon is not None]
    melhor: list[Evento] = []
    for centro in com_area:
        grupo = [e for e in com_area
                 if _metros(centro.area_lat, centro.area_lon, e.area_lat, e.area_lon) <= MESMA_AREA_M]
        if len(grupo) > len(melhor):
            melhor = grupo
    return melhor


def _faixa_mais_frequente(eventos: list[Evento]) -> tuple[int, list[Evento]]:
    faixas: dict[int, list[Evento]] = {}
    for e in eventos:
        inicio = timezone.localtime(e.ocorrido_em).hour // FAIXA_HORAS * FAIXA_HORAS
        faixas.setdefault(inicio, []).append(e)
    if not faixas:
        return 0, []
    inicio = max(faixas, key=lambda h: (len(faixas[h]), -h))
    return inicio, faixas[inicio]


def calcular_sinais(medida: Medida, agora: datetime) -> dict:
    tecnicos = list(medida.eventos.filter(
        tipo=Evento.Tipo.EVENTO_TECNICO, ocorrido_em__gte=agora - JANELA, ocorrido_em__lte=agora,
    ).order_by("ocorrido_em", "id"))
    # Quando o registro mostra que foi ela quem entrou no raio, a aproximação não pesa contra ele.
    contra_ele = [e for e in tecnicos if e.quem_aproximou != "protegida"]
    sinais: list[dict] = []

    if len(contra_ele) >= MINIMO_REITERACAO:
        sinais.append(_sinal("reiteracao", "Aproximações repetidas",
                             f"{len(contra_ele)} aproximações em 30 dias", contra_ele))

    recentes = [e for e in contra_ele if e.ocorrido_em >= agora - METADE]
    anteriores = [e for e in contra_ele if agora - 2 * METADE <= e.ocorrido_em < agora - METADE]
    if len(recentes) >= MINIMO_ESCALADA and len(recentes) > len(anteriores):
        sinais.append(_sinal("escalada", "Frequência aumentando",
                             f"{len(recentes)} nos últimos 14 dias, contra {len(anteriores)} nos 14 anteriores",
                             recentes))

    grupo = _maior_grupo_na_mesma_area(contra_ele)
    if len(grupo) >= MINIMO_MESMA_AREA:
        sinais.append(_sinal("mesma_area", "Mesma área",
                             f"{len(grupo)} aproximações a até {MESMA_AREA_M} m umas das outras", grupo))

    inicio, na_faixa = _faixa_mais_frequente(contra_ele)
    if len(na_faixa) >= MINIMO_HORARIO:
        sinais.append(_sinal("horario", "Horário recorrente",
                             f"{len(na_faixa)} aproximações entre {inicio}h e {inicio + FAIXA_HORAS}h", na_faixa))

    procurou = list(medida.eventos.filter(
        tipo=Evento.Tipo.VISITA, visita_procurou=True, ocorrido_em__gte=agora - JANELA, ocorrido_em__lte=agora,
    ).order_by("ocorrido_em", "id"))
    if procurou:
        sinais.append(_sinal("procurou", "Procurou a protegida",
                             f"Relatado em {len(procurou)} visita(s) da guarnição", procurou))

    ajuda = [e for e in tecnicos if e.resposta_protegida == "ajuda"]
    if ajuda:
        sinais.append(_sinal("pediu_ajuda", "Pedidos de ajuda",
                             f"A protegida pediu ajuda em {len(ajuda)} aviso(s)", ajuda))

    nivel = "atencao" if len(sinais) >= 2 else "observar" if sinais else "sem_sinais"
    quem = Counter(e.quem_aproximou for e in tecnicos)
    return {
        "nivel": nivel,
        "sinais": sinais,
        "contagem_30d": len(tecnicos),
        "imparcial": {
            "submetida_entrou": quem["submetida"],
            "protegida_entrou": quem["protegida"],
            "afastou_apos_aviso": sum(1 for e in tecnicos if e.quem_afastou == "submetida"),
        },
        "aviso": AVISO,
    }
