from pathlib import Path

APPS = Path(__file__).resolve().parents[2]


def test_nada_fora_de_proximidade_importa_posicao():
    for arq in APPS.rglob("*.py"):
        if "proximidade" in arq.parts or "tests" in arq.parts or "migrations" in arq.parts:
            continue
        assert "Posicao" not in arq.read_text(), arq


def test_lat_lon_cifrados_no_banco(aparelhos):
    from django.db import connection

    from apps.proximidade.models import Posicao

    from .conftest import T0, lote
    from apps.proximidade.assinatura import assinar
    from apps.proximidade.ingestao import ingerir_lote

    ap, _ = aparelhos
    lo = lote(ap, [(1, 0, T0, 10)])
    ingerir_lote(ap, lo, assinar(ap.chave, lo), T0)
    with connection.cursor() as c:
        c.execute(f"select lat, lon from {Posicao._meta.db_table}")
        lat, lon = c.fetchone()
    assert "12.89" not in lat and "38.32" not in lon
