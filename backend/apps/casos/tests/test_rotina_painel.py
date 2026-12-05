from django.utils import timezone

from apps.casos.agenda import mudar_situacao
from apps.casos.models import ComunicacaoJudiciario, Evento, Medida, VisitaPlanejada
from apps.seguranca.models import RegistroAcesso
from conftest import _json, _pessoa

R = "/api/painel/rotina"
INICIAR = {"prioridade": "baixa", "frequencia_visita_dias": 15, "local_visita": "Casa da irmã · Caji"}


def _visita(m, **kw):
    return VisitaPlanejada.objects.create(medida=m, data=kw.pop("data", timezone.localdate()),
                                          guarnicao=kw.pop("guarnicao", m.guarnicao), **kw)


def _recebida(numero="0049"):
    m = Medida.objects.create(numero=numero, vara="1ª Vara Fictícia", protegida=_pessoa("Larissa Exemplo", "Itinga"),
                              submetida=_pessoa("Bruno Modelo", "Centro"))
    mudar_situacao(m, "recebida")
    return m


def test_guarnicoes(client_painel, guarnicoes):
    assert [g["nome"] for g in client_painel.get(f"{R}/guarnicoes").json()] == [g.nome for g in guarnicoes]


def test_recebidas_lista_e_iniciar_move_para_agenda(client_painel, guarnicoes, despachos):
    m = _recebida()
    lista = client_painel.get(f"{R}/medidas-recebidas").json()
    assert [(i["numero"], i["nome_protegida"], i["bairro"]) for i in lista] == [("0049", "Larissa Exemplo", "Itinga")]
    r = _json(client_painel, f"{R}/medidas/{m.id}/iniciar", {**INICIAR, "guarnicao_id": guarnicoes[1].id})
    assert r.status_code == 200
    v = VisitaPlanejada.objects.get(id=r.json()["visita_id"])
    assert (v.guarnicao, v.data) == (guarnicoes[1], timezone.localdate())
    assert client_painel.get(f"{R}/medidas-recebidas").json() == []
    assert f"u.{guarnicoes[1].usuario_id}" in {d.grupo for d in despachos}
    assert RegistroAcesso.objects.filter(acao="iniciar_acompanhamento").exists()


def test_iniciar_validacoes_422(client_painel, guarnicoes):
    m = _recebida()
    url = f"{R}/medidas/{m.id}/iniciar"
    for ruim in ({"frequencia_visita_dias": 0}, {"frequencia_visita_dias": 61}, {"local_visita": "   "}, {"prioridade": "x"}):
        assert _json(client_painel, url, {**INICIAR, "guarnicao_id": guarnicoes[0].id, **ruim}).status_code == 422


def test_iniciar_repetido_409(client_painel, guarnicoes):
    m = _recebida()
    url = f"{R}/medidas/{m.id}/iniciar"
    _json(client_painel, url, {**INICIAR, "guarnicao_id": guarnicoes[0].id})
    r = _json(client_painel, url, {**INICIAR, "guarnicao_id": guarnicoes[0].id})
    assert r.status_code == 409 and r.json()["detail"] == "Esta medida já está em acompanhamento."
    assert VisitaPlanejada.objects.filter(medida=m).count() == 1


def test_visitas_do_dia_colunas_e_ordem(client_painel, acomp, guarnicoes):
    rotina = _visita(acomp)
    alerta = _visita(acomp, motivo="extra_alerta", nota="")
    d = client_painel.get(f"{R}/visitas-do-dia").json()
    assert d["data"] == timezone.localdate().isoformat()
    assert [g["nome"] for g in d["guarnicoes"]] == ["Guarnição Lilás 1", "Guarnição Lilás 2", "Guarnição Lilás 3"]
    col = d["guarnicoes"][0]
    assert [v["id"] for v in col["visitas"]] == [alerta.id, rotina.id] and (col["feitas"], col["total"]) == (0, 2)
    v = col["visitas"][1]
    assert v["nota"] == ""
    assert (v["numero"], v["nome_protegida"], v["motivo_texto"], v["prioridade"], v["frequencia_visita_dias"]) == (
        "0012", "Ana", "Rotina · risco alto", "alta", 2)


def test_reatribuir_notifica_as_duas_guarnicoes(client_painel, acomp, guarnicoes, despachos):
    v = _visita(acomp)
    r = _json(client_painel, f"{R}/visitas/{v.id}/reatribuir", {"guarnicao_id": guarnicoes[1].id})
    assert r.status_code == 200
    grupos = {d.grupo for d in despachos}
    assert {f"u.{guarnicoes[0].usuario_id}", f"u.{guarnicoes[1].usuario_id}", "painel"} <= grupos
    v.situacao = "feita"
    v.save()
    assert _json(client_painel, f"{R}/visitas/{v.id}/reatribuir", {"guarnicao_id": guarnicoes[0].id}).status_code == 409


def test_extra_manual_201_e_conflito_409(client_painel, acomp):
    r = _json(client_painel, f"{R}/visitas-extra", {"medida_id": acomp.id, "guarnicao_id": None, "nota": "pedido da assistida"})
    assert r.status_code == 201
    assert VisitaPlanejada.objects.get(id=r.json()["visita_id"]).motivo == "extra_manual"
    assert _json(client_painel, f"{R}/visitas-extra", {"medida_id": acomp.id, "nota": "de novo"}).status_code == 409
    assert _json(client_painel, f"{R}/visitas-extra", {"medida_id": acomp.id, "nota": " "}).status_code == 422
    assert RegistroAcesso.objects.filter(acao="visita_extra").exists()


def _descumprimento(m, autor):
    return Evento.objects.create(medida=m, tipo="visita", autor=autor, visita_encontrada=True, visita_procurou=False,
                                 visita_descumprimento=True, texto="Sinais na porta")


def test_comunicacoes_a_preparar_e_enviadas(client_painel, acomp, guarnicao_user):
    _descumprimento(acomp, guarnicao_user)
    outra = Medida.objects.create(numero="0027", vara="v", protegida=_pessoa("Sônia Modelo", "Centro"),
                                  submetida=_pessoa("X", "Caji"))
    ComunicacaoJudiciario.objects.create(medida=outra, numero_oficio="041/2026", situacao="enviada", enviada_em=timezone.now())
    d = client_painel.get(f"{R}/comunicacoes").json()
    item = d["a_preparar"][0]
    assert (item["numero"], item["motivo"], item["guarnicao"], item["rascunho_id"]) == ("0012", "descumprimento", "Guarnição Lilás 1", None)
    assert [(e["numero_oficio"], e["medida_numero"], e["nome_protegida"]) for e in d["enviadas"]] == [("041/2026", "0027", "Sônia Modelo")]


def test_montar_patch_enviar_fluxo(client_painel, acomp, guarnicao_user, despachos):
    ev = _descumprimento(acomp, guarnicao_user)
    com = _json(client_painel, f"{R}/casos/{acomp.id}/comunicacao").json()
    assert com["situacao"] == "rascunho" and com["eventos"] == [ev.id] and com["numero"] == "0012"
    assert _json(client_painel, f"{R}/casos/{acomp.id}/comunicacao").json()["id"] == com["id"]
    assert com["documento"]["tarja"] == "MODELO FICTÍCIO · DEMONSTRAÇÃO · SEM VALOR"
    assert ev.id in [i["id"] for i in com["disponiveis"]]
    p = client_painel.patch(f"{R}/comunicacoes/{com['id']}", {"eventos": [ev.id], "texto": "Texto da equipe"},
                            content_type="application/json").json()
    assert p["documento"]["texto"] == "Texto da equipe"
    e = _json(client_painel, f"{R}/comunicacoes/{com['id']}/enviar")
    assert e.status_code == 200 and e.json()["situacao"] == "enviada"
    assert _json(client_painel, f"{R}/comunicacoes/{com['id']}/enviar").status_code == 409
    assert client_painel.patch(f"{R}/comunicacoes/{com['id']}", {"eventos": [], "texto": ""},
                               content_type="application/json").status_code == 409
    assert Evento.objects.filter(medida=acomp, tipo="providencia").exists()
    assert client_painel.get(f"{R}/comunicacoes").json()["a_preparar"] == []
    assert {"abrir_comunicacao", "registrar_envio_comunicacao"} <= set(RegistroAcesso.objects.values_list("acao", flat=True))


def test_patch_evento_alheio_400(client_painel, acomp, outra_medida):
    com = _json(client_painel, f"{R}/casos/{acomp.id}/comunicacao").json()
    alheio = Evento.objects.create(medida=outra_medida, tipo="relato")
    r = client_painel.patch(f"{R}/comunicacoes/{com['id']}", {"eventos": [alheio.id], "texto": ""}, content_type="application/json")
    assert r.status_code == 400


def test_hoje_novos_campos(client_painel, acomp, guarnicoes, guarnicao_user):
    _recebida()
    _visita(acomp, motivo="extra_alerta")
    _visita(acomp, data=timezone.localdate() - timezone.timedelta(days=2))
    _descumprimento(acomp, guarnicao_user)
    d = client_painel.get("/api/painel/hoje").json()
    assert d["medidas_aguardando"] == 1
    assert d["comunicacoes_a_preparar"] == [{"numero": "0012", "motivo": "descumprimento"}]
    assert (d["extras_alerta"], d["atrasadas"], d["visitas_planejadas"], d["visitas_feitas"]) == (1, 1, 2, 0)
    lilas1 = d["por_guarnicao"][0]
    assert (lilas1["nome"], lilas1["feitas"], lilas1["total"], lilas1["extras_pendentes"], lilas1["atrasadas"], lilas1["maior_atraso"]) == (
        "Guarnição Lilás 1", 0, 2, 1, 1, 2)


def test_linha_do_tempo_traz_campos_da_visita(client_painel, acomp, guarnicoes, guarnicao_user):
    _descumprimento(acomp, guarnicao_user)
    item = client_painel.get(f"/api/painel/casos/{acomp.id}/linha-do-tempo").json()[0]
    assert item["visita"] == {"encontrada": True, "procurou": False, "relato_procura": "", "descumprimento": True,
                              "encaminhamentos": [], "guarnicao": "Guarnição Lilás 1"}
    caso = client_painel.get(f"/api/painel/casos/{acomp.id}").json()
    assert (caso["situacao"], caso["guarnicao"], caso["frequencia_visita_dias"], caso["local_visita"]) == (
        "acompanhando", "Guarnição Lilás 1", 2, "Casa da mãe · Centro")


def test_guarnicao_nao_abre_rotina_do_painel(client_guarnicao):
    assert client_guarnicao.get(f"{R}/visitas-do-dia").status_code in (401, 403)
    assert client_guarnicao.get("/api/painel/hoje").status_code in (401, 403)
