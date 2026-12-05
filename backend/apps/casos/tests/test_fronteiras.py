"""Os testes mais importantes do projeto: cada perfil no seu quadrado."""
import json
import re

from conftest import _json

from apps.casos.api_submetida import router as router_submetida
from apps.casos.models import Evento

CHAVES_PROIBIDAS_SUBMETIDA = {
    "lat", "lon", "latitude", "longitude", "area_lat", "area_lon", "area_raio_m", "distancia", "direcao",
    "endereco", "bairro", "protegida", "confianca", "ocorrido_em", "hora",
}


def _rotas_get(router, prefixo):
    rotas = []
    for caminho, visao in router.path_operations.items():
        if "{" in caminho:
            continue
        if any("GET" in op.methods for op in visao.operations):
            rotas.append(prefixo + caminho)
    return rotas


ROTAS_SUBMETIDA_GET = _rotas_get(router_submetida, "/api/submetida")


def _chaves(obj):
    if isinstance(obj, dict):
        for k, v in obj.items():
            yield k
            yield from _chaves(v)
    elif isinstance(obj, list):
        for v in obj:
            yield from _chaves(v)


def test_rotas_listadas_do_router():
    assert "/api/submetida/obrigacoes" in ROTAS_SUBMETIDA_GET and "/api/submetida/avisos" in ROTAS_SUBMETIDA_GET


def test_submetida_nunca_recebe_dado_da_protegida(client_submetida, caso_completo):
    caso_completo.local_visita = "Casa da mãe · Centro"
    caso_completo.save()
    corpos = [client_submetida.get(u).json() for u in ROTAS_SUBMETIDA_GET]
    assert not (set(_chaves(corpos)) & CHAVES_PROIBIDAS_SUBMETIDA)
    texto = json.dumps(corpos, ensure_ascii=False)
    pessoa = caso_completo.protegida
    for proibido in [pessoa.nome, pessoa.bairro, pessoa.endereco, "-12.89", "-38.32", "Casa da mãe"]:
        assert proibido not in texto


def test_historico_submetida_so_data(client_submetida, caso_com_avisos):
    itens = client_submetida.get("/api/submetida/avisos").json()
    assert itens and all(set(i) == {"data"} and re.fullmatch(r"\d{4}-\d{2}-\d{2}", i["data"]) for i in itens)


def test_protegida_so_ve_a_propria_medida(client_protegida, medida, outra_medida):
    assert client_protegida.get("/api/protegida/minha-medida").json()["numero"] == "0012"
    alheio = Evento.objects.create(medida=outra_medida, tipo="evento_tecnico", texto="x")
    r = _json(client_protegida, f"/api/protegida/avisos/{alheio.id}/resposta", {"resposta": "segura"})
    assert r.status_code == 404


def test_protegida_nao_ve_relato_da_submetida(client_protegida, client_submetida, medida):
    _json(client_submetida, "/api/submetida/relatos", {"texto": "passei pelo shopping"})
    assert client_protegida.get("/api/protegida/relatos").json() == []


def test_submetida_sem_medida_nao_quebra(client, db):
    from conftest import SENHA, _entrar
    from apps.contas.models import Usuario

    u = Usuario.objects.create_user("sozinho", password=SENHA, papel="submetida")
    c = _entrar(client, u)
    assert c.get("/api/submetida/obrigacoes").status_code == 404


def test_guarnicao_nao_ve_mapa_nem_submetida(client_guarnicao, acomp, caso_completo):
    from django.utils import timezone

    from apps.casos.models import VisitaPlanejada

    VisitaPlanejada.objects.create(medida=acomp, data=timezone.localdate(), guarnicao=acomp.guarnicao)
    corpo = client_guarnicao.get("/api/guarnicao/agenda").json()
    assert corpo["visitas"]
    assert not (set(_chaves(corpo)) & (CHAVES_PROIBIDAS_SUBMETIDA - {"protegida"}))
    texto = json.dumps(corpo, ensure_ascii=False)
    for proibido in [acomp.submetida.nome, acomp.submetida.endereco, "-12.89", "-38.32"]:
        assert proibido not in texto
