import pytest

from apps.proximidade.motor import area_aproximada, avaliar, distancia_m

from .conftest import P, S


def test_distancia_haversine():
    assert distancia_m(P(), S(dist=300)) == pytest.approx(300, abs=1)


def test_dispara_so_apos_20s_dentro(estado):
    assert avaliar(estado, P(t=0), S(dist=250, t=0), 300) is None
    assert avaliar(estado, P(t=19), S(dist=250, t=19), 300) is None
    d = avaliar(estado, P(t=20), S(dist=250, t=20), 300)
    assert d.tipo == "inicio_aproximacao" and d.ocorrido_em == P(t=0).t


def test_sair_antes_de_20s_zera(estado):
    avaliar(estado, P(t=0), S(dist=250, t=0), 300)
    avaliar(estado, P(t=10), S(dist=400, t=10), 300)
    assert avaliar(estado, P(t=25), S(dist=250, t=25), 300) is None


def test_nao_repete_enquanto_ativo(estado):
    for t in range(0, 21, 5):
        avaliar(estado, P(t=t), S(dist=200, t=t), 300)
    assert estado.ativo
    assert avaliar(estado, P(t=60), S(dist=200, t=60), 300) is None


def test_histerese_entre_300_e_350(estado_ativo):
    assert avaliar(estado_ativo, P(t=40), S(dist=320, t=40), 300) is None and estado_ativo.ativo
    avaliar(estado_ativo, P(t=41), S(dist=351, t=41), 300)
    assert not estado_ativo.ativo


def test_area_grade_100_raio_150():
    lat, lon, r = area_aproximada(-12.8901234, -38.3271234)
    passo = 100 / 111320
    assert r == 150 and round(lat / passo) * passo == pytest.approx(lat)
    assert abs(lat - -12.8901234) <= passo / 2 + 1e-12


def test_gps_impreciso_baixa_confianca(estado):
    avaliar(estado, P(t=0, precisao_m=250), S(dist=100, t=0), 300)
    assert avaliar(estado, P(t=20, precisao_m=250), S(dist=100, t=20), 300).confianca == "baixa"


def test_gps_bom_confianca_normal(estado):
    avaliar(estado, P(t=0), S(dist=100, t=0), 300)
    assert avaliar(estado, P(t=20), S(dist=100, t=20), 300).confianca == "normal"
