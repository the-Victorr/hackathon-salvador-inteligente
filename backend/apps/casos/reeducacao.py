"""Reeducação da pessoa submetida: encontros do grupo reflexivo e adesão. Nenhum dado da protegida."""
from datetime import datetime

from .models import EncontroReeducacao, Medida


def _encontro(e: EncontroReeducacao) -> dict:
    return {"id": e.id, "inicio": e.inicio, "tema": e.tema, "local": e.local, "presenca": e.presenca}


def resumo_reeducacao(medida: Medida, agora: datetime) -> dict:
    encontros = list(medida.encontros_reeducacao.all())
    passados = [e for e in encontros if e.inicio < agora]
    realizados = sum(1 for e in passados if e.presenca == EncontroReeducacao.Presenca.PRESENTE)
    marcados = [e for e in passados if e.presenca != EncontroReeducacao.Presenca.PENDENTE]
    proximo = next((e for e in encontros if e.inicio >= agora), None)
    return {
        "realizados": realizados,
        "previstos_ate_hoje": len(passados),
        "total": len(encontros),
        "adesao_pct": round(100 * realizados / len(marcados)) if marcados else None,
        "proximo": {"inicio": proximo.inicio, "tema": proximo.tema, "local": proximo.local} if proximo else None,
        "encontros": [_encontro(e) for e in encontros],
    }
