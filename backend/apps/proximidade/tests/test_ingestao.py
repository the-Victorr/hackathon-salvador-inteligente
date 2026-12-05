import re
from datetime import timedelta

import pytest

from apps.casos.models import Evento
from apps.proximidade.assinatura import assinar
from apps.proximidade.ingestao import AssinaturaInvalida, ingerir_lote

from .conftest import T0, lote


def _ingerir(aparelho, amostras, agora):
    lo = lote(aparelho, amostras)
    return ingerir_lote(aparelho, lo, assinar(aparelho.chave, lo), agora)


def _encontro(ap, asub, inicio, agora_sub=None, seq0=1):
    """Protegida parada na base; submetida a 200 m por 30 s (amostras a cada 5 s)."""
    ts = [inicio + timedelta(seconds=s) for s in range(0, 31, 5)]
    for i, t in enumerate(ts):
        _ingerir(ap, [(seq0 + i, 0, t, 10)], t)
    return _ingerir(asub, [(seq0 + i, 200, t, 10) for i, t in enumerate(ts)], agora_sub or ts[-1])


def test_assinatura_invalida_rejeitada(aparelhos):
    ap, _ = aparelhos
    lo = lote(ap, [(1, 0, T0, 10)])
    with pytest.raises(AssinaturaInvalida):
        ingerir_lote(ap, lo, "00", T0)


def test_endpoint_rejeita_assinatura(client, aparelhos):
    ap, _ = aparelhos
    lo = lote(ap, [(1, 0, T0, 10)])
    r = client.post("/api/aparelho/posicoes", lo, content_type="application/json",
                    headers={"X-Aparelho": str(ap.id), "X-Assinatura": "00"})
    assert r.status_code == 401


def test_endpoint_aceita_lote_assinado(client, aparelhos):
    ap, _ = aparelhos
    lo = lote(ap, [(1, 0, T0, 10)])
    r = client.post("/api/aparelho/posicoes", lo, content_type="application/json",
                    headers={"X-Aparelho": str(ap.id), "X-Assinatura": assinar(ap.chave, lo)})
    assert r.status_code == 200 and r.json() == {"aceitas": 1, "duplicadas": 0}


def test_encontro_ao_vivo_gera_evento(aparelhos):
    ap, asub = aparelhos
    r = _encontro(ap, asub, T0)
    evs = Evento.objects.filter(tipo="evento_tecnico")
    assert evs.count() == 1 and not evs[0].retroativo and evs[0].area_raio_m == 150
    assert r.eventos == [evs[0]]


def test_lote_reenviado_nao_duplica(aparelhos):
    ap, asub = aparelhos
    ts = [T0 + timedelta(seconds=s) for s in range(0, 31, 5)]
    for i, t in enumerate(ts):
        _ingerir(ap, [(i + 1, 0, t, 10)], t)
    amostras = [(i + 1, 200, t, 10) for i, t in enumerate(ts)]
    r1 = _ingerir(asub, amostras, ts[-1])
    r2 = _ingerir(asub, amostras, ts[-1] + timedelta(seconds=5))
    assert r1.aceitas == len(amostras) and r2.aceitas == 0 and r2.duplicadas == len(amostras)
    assert Evento.objects.filter(tipo="evento_tecnico").count() == 1


def test_lote_atrasado_vira_retroativo_e_texto(aparelhos):
    ap, asub = aparelhos
    _encontro(ap, asub, T0, agora_sub=T0 + timedelta(minutes=40))
    ev = Evento.objects.get(tipo="evento_tecnico")
    assert ev.retroativo
    assert re.fullmatch(r"Possível aproximação às \d\d:\d\d, recebida às \d\d:\d\d; aparelho \d+ min sem conexão", ev.texto)
    assert ev.texto.startswith("Possível aproximação às 14:00, recebida às 14:40")


def test_relogio_no_futuro_marcado(aparelhos):
    """Os dois aparelhos 10 min adiantados, amostras chegando em tempo real: o evento usa a hora de chegada."""
    ap, asub = aparelhos
    eventos = []
    for i, s in enumerate(range(0, 31, 5)):
        agora = T0 + timedelta(seconds=s)
        futuro = agora + timedelta(minutes=10)
        eventos += _ingerir(ap, [(i + 1, 0, futuro, 10)], agora).eventos
        eventos += _ingerir(asub, [(i + 1, 200, futuro, 10)], agora).eventos
    ev = [e for e in eventos if e.tipo == "evento_tecnico"][0]
    assert ev.relogio_suspeito and ev.ocorrido_em == ev.recebido_em


def test_relogio_voltando_marcado(aparelhos):
    from apps.proximidade.models import Posicao

    ap, _ = aparelhos
    _ingerir(ap, [(1, 0, T0 + timedelta(minutes=5), 10)], T0 + timedelta(minutes=5))
    _ingerir(ap, [(2, 0, T0, 10)], T0 + timedelta(minutes=5, seconds=5))
    assert Posicao.objects.get(seq=2).relogio_suspeito


def test_salto_de_seq_cria_lacuna(aparelhos):
    ap, _ = aparelhos
    _ingerir(ap, [(1, 0, T0, 10), (2, 0, T0 + timedelta(seconds=5), 10)], T0 + timedelta(seconds=5))
    _ingerir(ap, [(7, 0, T0 + timedelta(seconds=30), 10)], T0 + timedelta(seconds=30))
    assert Evento.objects.filter(tipo="lacuna").count() == 1


def test_intervalo_longo_cria_lacuna(aparelhos):
    ap, _ = aparelhos
    _ingerir(ap, [(1, 0, T0, 10)], T0)
    _ingerir(ap, [(2, 0, T0 + timedelta(seconds=200), 10)], T0 + timedelta(seconds=200))
    lac = Evento.objects.get(tipo="lacuna")
    assert "sem dados" in lac.texto.lower()


def test_ultimo_contato_no_painel(client_painel, medida, aparelhos):
    ap, _ = aparelhos
    _ingerir(ap, [(1, 0, T0, 10)], T0)
    aparelhos_caso = client_painel.get(f"/api/painel/casos/{medida.id}").json()["aparelhos"]
    papeis = {a["papel"]: a for a in aparelhos_caso}
    assert papeis["protegida"]["ultimo_contato"] is not None and papeis["submetida"]["ultimo_contato"] is None
    assert papeis["submetida"]["indisponivel"] is True


def test_motor_nunca_cria_violacao(aparelhos):
    ap, asub = aparelhos
    _encontro(ap, asub, T0)
    assert not Evento.objects.filter(tipo="violacao_confirmada").exists()


def test_registro_imparcial_quem_aproximou_e_quem_afastou(aparelhos):
    """Ana parada; Carlos vem de 900 m até 200 m, fica, e depois vai a 700 m."""
    ap, asub = aparelhos
    trajeto = [900, 800, 700, 600, 500, 400, 300, 200, 200, 200, 200, 200, 200, 300, 500, 700, 700]
    seq = 1
    for i, dist in enumerate(trajeto):
        t = T0 + timedelta(seconds=10 * i)
        _ingerir(ap, [(seq, 0, t, 10)], t)
        _ingerir(asub, [(seq, dist, t, 10)], t)
        seq += 1
    ev = Evento.objects.get(tipo="evento_tecnico")
    assert ev.quem_aproximou == "submetida"
    assert ev.encerrado_em is not None and ev.quem_afastou == "submetida"


def test_registro_imparcial_sem_historico_fica_indeterminado(aparelhos):
    ap, asub = aparelhos
    _encontro(ap, asub, T0)
    assert Evento.objects.get(tipo="evento_tecnico").quem_aproximou == "indeterminado"
