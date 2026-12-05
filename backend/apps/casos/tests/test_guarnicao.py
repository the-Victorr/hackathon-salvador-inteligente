import json
from datetime import timedelta

from django.utils import timezone

from apps.casos.agenda import reatribuir
from apps.casos.models import Evento, Medida, VisitaPlanejada
from apps.seguranca.models import RegistroAcesso
from conftest import _json, _pessoa

REGISTRO = {"encontrada": True, "procurou": True, "relato_procura": "Esteve na porta da casa da mãe",
            "descumprimento": True, "encaminhamentos": ["creas"], "observacoes": "Orientada"}


def _visita(m, g=None, **kw):
    return VisitaPlanejada.objects.create(medida=m, data=kw.pop("data", timezone.localdate()), guarnicao=g or m.guarnicao, **kw)


_n = iter(range(70, 99))


def _outra(g):
    return Medida.objects.create(numero=f"00{next(_n)}", vara="2ª Vara Fictícia", guarnicao=g, frequencia_visita_dias=7,
                                 protegida=_pessoa("Beatriz Exemplo", "Caji", "Rua Fictícia, 9"),
                                 submetida=_pessoa("Davi Modelo", "Centro"), local_visita="Trabalho · Caji")


def test_agenda_so_da_propria_guarnicao(client_guarnicao, acomp, guarnicoes):
    minha = _visita(acomp, motivo="extra_alerta")
    _visita(_outra(guarnicoes[1]))
    feita = _visita(_outra(guarnicoes[0]), situacao="feita", concluida_em=timezone.now())
    Evento.objects.create(medida=acomp, tipo="relato", ocorrido_em=timezone.now() - timedelta(days=1))
    d = client_guarnicao.get("/api/guarnicao/agenda").json()
    assert d["guarnicao"] == {"nome": "Guarnição Lilás 1", "viatura": "9.4512", "integrantes": "Sd. Exemplo"}
    assert [v["id"] for v in d["visitas"]] == [minha.id, feita.id] and (d["feitas"], d["total"]) == (1, 2)
    v = d["visitas"][0]
    assert (v["nome_assistida"], v["local_visita"], v["numero"], v["destaque"]) == ("Ana", "Casa da mãe · Centro", "0012", True)
    assert v["resumo_7d"] == {"alertas": 0, "relatos": 1, "visitas": 0}


def test_visita_de_outra_guarnicao_404(client_guarnicao, guarnicoes):
    alheia = _visita(_outra(guarnicoes[1]))
    assert client_guarnicao.get(f"/api/guarnicao/visitas/{alheia.id}").status_code == 404
    assert _json(client_guarnicao, f"/api/guarnicao/visitas/{alheia.id}/registro", REGISTRO).status_code == 404
    assert not Evento.objects.filter(tipo="visita").exists()


def test_registro_completo_201_e_evento_visita(client_guarnicao, acomp, guarnicao_user):
    v = _visita(acomp)
    assert client_guarnicao.get(f"/api/guarnicao/visitas/{v.id}").json()["id"] == v.id
    r = _json(client_guarnicao, f"/api/guarnicao/visitas/{v.id}/registro", REGISTRO)
    assert r.status_code == 201 and r.json() == {"situacao": "feita"}
    ev = Evento.objects.get(tipo="visita")
    assert (ev.autor, ev.visita_descumprimento, ev.visita_encaminhamentos) == (guarnicao_user, True, ["creas"])


def test_registro_repetido_409_sem_novo_evento(client_guarnicao, acomp):
    v = _visita(acomp)
    _json(client_guarnicao, f"/api/guarnicao/visitas/{v.id}/registro", REGISTRO)
    r = _json(client_guarnicao, f"/api/guarnicao/visitas/{v.id}/registro", REGISTRO)
    assert r.status_code == 409 and r.json()["detail"] == "Esta visita já foi registrada."
    assert Evento.objects.filter(tipo="visita").count() == 1


def test_registro_depois_de_reatribuida_404(client_guarnicao, acomp, guarnicoes):
    v = _visita(acomp)
    reatribuir(v, guarnicoes[1])
    assert _json(client_guarnicao, f"/api/guarnicao/visitas/{v.id}/registro", REGISTRO).status_code == 404


def test_encontrada_sem_respostas_422(client_guarnicao, acomp):
    v = _visita(acomp)
    assert _json(client_guarnicao, f"/api/guarnicao/visitas/{v.id}/registro", {"encontrada": True}).status_code == 422
    r = _json(client_guarnicao, f"/api/guarnicao/visitas/{v.id}/registro", {"encontrada": False})
    assert r.status_code == 201 and r.json() == {"situacao": "nao_encontrada"}


def test_encaminhamento_invalido_422(client_guarnicao, acomp):
    v = _visita(acomp)
    r = _json(client_guarnicao, f"/api/guarnicao/visitas/{v.id}/registro", {**REGISTRO, "encaminhamentos": ["policia"]})
    assert r.status_code == 422


def test_registro_notifica_painel_e_guarnicao_e_nunca_a_submetida(client_guarnicao, acomp, guarnicao_user, despachos):
    v = _visita(acomp)
    _json(client_guarnicao, f"/api/guarnicao/visitas/{v.id}/registro", REGISTRO)
    grupos = {d.grupo for d in despachos}
    assert {"painel", f"u.{guarnicao_user.id}"} <= grupos
    assert f"u.{acomp.submetida.usuario_id}" not in grupos and f"u.{acomp.protegida.usuario_id}" not in grupos
    assert "Casa da mãe" not in json.dumps([d.payload for d in despachos], ensure_ascii=False)


def test_auditoria_do_registro(client_guarnicao, acomp, guarnicao_user):
    v = _visita(acomp)
    client_guarnicao.get("/api/guarnicao/agenda")
    _json(client_guarnicao, f"/api/guarnicao/visitas/{v.id}/registro", REGISTRO)
    acoes = set(RegistroAcesso.objects.filter(usuario=guarnicao_user).values_list("acao", flat=True))
    assert {"ver_agenda_guarnicao", "registrar_visita_guarnicao"} <= acoes


def test_usuario_sem_guarnicao_ligada_404(client_guarnicao):
    assert client_guarnicao.get("/api/guarnicao/agenda").status_code == 404


def test_registro_repetido_de_atrasada_409(client_guarnicao, acomp):
    v = _visita(acomp, data=timezone.localdate() - timedelta(days=2))
    assert _json(client_guarnicao, f"/api/guarnicao/visitas/{v.id}/registro", REGISTRO).status_code == 201
    r = _json(client_guarnicao, f"/api/guarnicao/visitas/{v.id}/registro", REGISTRO)
    assert r.status_code == 409
    assert client_guarnicao.get("/api/guarnicao/agenda").json()["feitas"] == 1
