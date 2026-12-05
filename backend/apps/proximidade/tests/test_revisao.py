"""Achados da revisão final (relógio errado em um só aparelho)."""
from datetime import timedelta

from apps.casos.models import Evento
from apps.proximidade.assinatura import assinar
from apps.proximidade.ingestao import ingerir_lote

from .conftest import T0, lote


def _ing(ap, amostras, agora):
    lo = lote(ap, amostras)
    return ingerir_lote(ap, lo, assinar(ap.chave, lo), agora)


def test_relogio_adiantado_em_um_so_aparelho_ainda_detecta(aparelhos):
    ap, asub = aparelhos
    for i, s in enumerate(range(0, 31, 5)):
        agora = T0 + timedelta(seconds=s)
        _ing(ap, [(i + 1, 0, agora, 10)], agora)  # protegida com relógio certo
        _ing(asub, [(i + 1, 200, agora + timedelta(minutes=10), 10)], agora)  # submetida 10 min adiantada
    evs = Evento.objects.filter(tipo="evento_tecnico")
    assert evs.count() == 1 and evs[0].relogio_suspeito


def test_relogio_voltando_pareia_pela_chegada_e_nao_com_posicao_velha(aparelhos):
    ap, asub = aparelhos
    antigo = T0 - timedelta(minutes=30)
    _ing(ap, [(1, 2000, antigo, 10)], antigo)  # protegida longe, 30 min atrás
    _ing(asub, [(1, 2000, T0, 10)], T0)  # último horário confiável da submetida: T0, longe
    for i, s in enumerate(range(5, 36, 5)):
        agora = T0 + timedelta(seconds=s)
        _ing(ap, [(i + 2, 0, agora, 10)], agora)
        _ing(asub, [(i + 2, 200, antigo + timedelta(seconds=s), 10)], agora)  # relógio voltou 30 min
    evs = Evento.objects.filter(tipo="evento_tecnico")
    assert evs.count() == 1 and evs[0].relogio_suspeito and evs[0].ocorrido_em >= T0
