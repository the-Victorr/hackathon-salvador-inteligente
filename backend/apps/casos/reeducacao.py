"""Reeducação da pessoa submetida: encontros do grupo reflexivo, adesão e check-in de presença.
Nenhum dado da protegida. O check-in é anunciado e consentido (a própria pessoa bate o ponto)."""
import math
from datetime import datetime, timedelta

from .models import CheckinReeducacao, EncontroReeducacao, Medida

RAIO_CHECKIN_M = 200  # distância máxima ao ponto para contar como presente (GPS em local fechado é impreciso)
ANTES_MIN = 60  # janela abre 60 min antes do início
DEPOIS_MIN = 120  # e fecha 120 min depois
_RAIO_TERRA_M = 6_371_000


def _distancia_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    f1, f2 = math.radians(lat1), math.radians(lat2)
    df, dl = math.radians(lat2 - lat1), math.radians(lon2 - lon1)
    h = math.sin(df / 2) ** 2 + math.cos(f1) * math.cos(f2) * math.sin(dl / 2) ** 2
    return 2 * _RAIO_TERRA_M * math.asin(math.sqrt(h))


def _tem_ponto(e: EncontroReeducacao) -> bool:
    return e.ponto_lat is not None and e.ponto_lon is not None


def janela_aberta(e: EncontroReeducacao, agora: datetime) -> bool:
    """O check-in só vale perto do horário do encontro."""
    return e.inicio - timedelta(minutes=ANTES_MIN) <= agora <= e.inicio + timedelta(minutes=DEPOIS_MIN)


def _encontro(e: EncontroReeducacao, agora: datetime) -> dict:
    return {
        "id": e.id, "inicio": e.inicio, "tema": e.tema, "local": e.local, "presenca": e.presenca,
        "ponto_lat": e.ponto_lat, "ponto_lon": e.ponto_lon,
        "checkin_aberto": _tem_ponto(e) and e.presenca != EncontroReeducacao.Presenca.PRESENTE and janela_aberta(e, agora),
    }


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
        "encontros": [_encontro(e, agora) for e in encontros],
    }


def registrar_checkin(e: EncontroReeducacao, lat: float, lon: float, selfie: str, agora: datetime) -> dict:
    """Bate o ponto com selfie e localização. Confirma presença automaticamente SÓ quando bate local e horário;
    se não bater, a presença fica como está (nunca vira 'ausente' por aqui — isso é decisão humana no painel)."""
    dist = _distancia_m(lat, lon, e.ponto_lat, e.ponto_lon)
    dentro = dist <= RAIO_CHECKIN_M and janela_aberta(e, agora)
    CheckinReeducacao.objects.create(
        encontro=e, lat=lat, lon=lon, distancia_m=round(dist), dentro=dentro, selfie=selfie, criado_em=agora,
    )
    if dentro and e.presenca == EncontroReeducacao.Presenca.PENDENTE:
        e.presenca = EncontroReeducacao.Presenca.PRESENTE
        e.save(update_fields=["presenca"])
    return {"dentro": dentro, "distancia_m": round(dist), "presenca": e.presenca}
