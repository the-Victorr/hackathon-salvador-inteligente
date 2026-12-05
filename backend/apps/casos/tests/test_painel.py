import json
from datetime import timedelta

from conftest import _json
from django.utils import timezone

from apps.casos.models import Evento, VisitaPlanejada
from apps.seguranca.models import RegistroAcesso


def test_lista_casos_com_filtros(client_painel, medida, outra_medida):
    itens = client_painel.get("/api/painel/casos").json()
    assert {i["numero"] for i in itens} == {"0012", "0099"}
    assert [i["numero"] for i in client_painel.get("/api/painel/casos?bairro=Caji").json()] == ["0099"]
    assert set(itens[0]) >= {"id", "numero", "vara", "prioridade", "bairro", "evento_novo", "recorrencia"}


def test_evento_novo_marca_pendente(client_painel, caso_completo):
    item = client_painel.get("/api/painel/casos").json()[0]
    assert item["evento_novo"] is True


def test_abrir_caso_audita(client_painel, medida):
    client_painel.get(f"/api/painel/casos/{medida.id}")
    assert RegistroAcesso.objects.filter(acao="abrir_caso", alvo_id=str(medida.id)).exists()


def test_auditoria_visivel_no_painel(client_painel, medida):
    client_painel.get(f"/api/painel/casos/{medida.id}")
    itens = client_painel.get(f"/api/painel/auditoria?caso={medida.id}").json()
    assert itens[0]["acao"] == "abrir_caso" and itens[0]["usuario"] == "agente"


def test_linha_do_tempo_ordenada_e_rotulada(client_painel, caso_completo):
    itens = client_painel.get(f"/api/painel/casos/{caso_completo.id}/linha-do-tempo").json()
    assert [i["ocorrido_em"] for i in itens] == sorted(i["ocorrido_em"] for i in itens)
    assert {i["tipo"] for i in itens} >= {"visita", "evento_tecnico", "relato", "providencia"}
    assert {i["rotulo"] for i in itens} >= {"Visita", "Evento técnico", "Relato", "Providência"}


def test_painel_ve_so_area_nao_trajeto(client_painel, caso_completo):
    corpo = json.dumps(client_painel.get(f"/api/painel/casos/{caso_completo.id}/linha-do-tempo").json())
    assert "posicoes" not in corpo and "trajeto" not in corpo
    tecnico = [i for i in json.loads(corpo) if i["tipo"] == "evento_tecnico"][0]
    assert tecnico["area"] == {"lat": -12.89, "lon": -38.32, "raio_m": 150}


def test_confirmar_cria_violacao_so_por_acao_humana(client_painel, caso_completo):
    ev = Evento.objects.get(tipo="evento_tecnico")
    r = _json(client_painel, f"/api/painel/eventos/{ev.id}/avaliacao", {"decisao": "confirmar", "texto": "verificado"})
    assert r.status_code == 200
    v = Evento.objects.get(tipo="violacao_confirmada")
    assert v.autor.papel == "painel" and v.referente == ev
    ev.refresh_from_db()
    assert ev.avaliacao == "confirmado"


def test_confirmar_exige_texto(client_painel, caso_completo):
    ev = Evento.objects.get(tipo="evento_tecnico")
    assert _json(client_painel, f"/api/painel/eventos/{ev.id}/avaliacao", {"decisao": "confirmar", "texto": ""}).status_code == 422


def test_descartar_nao_cria_violacao(client_painel, caso_completo):
    ev = Evento.objects.get(tipo="evento_tecnico")
    _json(client_painel, f"/api/painel/eventos/{ev.id}/avaliacao", {"decisao": "descartar", "texto": "encontro fortuito"})
    assert not Evento.objects.filter(tipo="violacao_confirmada").exists()


def test_registrar_visita_e_providencia(client_painel, medida):
    assert _json(client_painel, f"/api/painel/casos/{medida.id}/visitas", {"texto": "Tudo bem"}).status_code == 201
    assert _json(client_painel, f"/api/painel/casos/{medida.id}/providencias", {"texto": "Orientação"}).status_code == 201
    assert set(medida.eventos.values_list("tipo", flat=True)) == {"visita", "providencia"}


def test_providencia_fecha_emergencia(client_painel, medida):
    emerg = Evento.objects.create(medida=medida, tipo="emergencia", texto="x")
    assert client_painel.get("/api/painel/hoje").json()["emergencias_abertas"][0]["id"] == emerg.id
    _json(client_painel, f"/api/painel/casos/{medida.id}/providencias", {"texto": "Guarnição despachada (simulação)", "evento_id": emerg.id})
    assert client_painel.get("/api/painel/hoje").json()["emergencias_abertas"] == []


def test_mudar_prioridade(client_painel, medida):
    r = client_painel.patch(f"/api/painel/casos/{medida.id}", {"prioridade": "alta"}, content_type="application/json")
    assert r.status_code == 200
    medida.refresh_from_db()
    assert medida.prioridade == "alta"


def test_hoje(client_painel, medida):
    hoje = timezone.localdate()
    VisitaPlanejada.objects.create(medida=medida, data=hoje, situacao="feita")
    VisitaPlanejada.objects.create(medida=medida, data=hoje)
    VisitaPlanejada.objects.create(medida=medida, data=hoje - timedelta(days=1))
    d = client_painel.get("/api/painel/hoje").json()
    assert (d["visitas_planejadas"], d["visitas_feitas"]) == (3, 1)  # a de ontem pendente entra como atrasada
    assert set(d) >= {"rota", "eventos_tecnicos", "relatos", "emergencias_abertas"}


def test_celular_nao_abre_painel(client_protegida, medida):
    assert client_protegida.get(f"/api/painel/casos/{medida.id}").status_code == 401


def test_avaliacao_idempotente(client_painel, caso_completo):
    ev = Evento.objects.get(tipo="evento_tecnico")
    url = f"/api/painel/eventos/{ev.id}/avaliacao"
    assert _json(client_painel, url, {"decisao": "confirmar", "texto": "ok"}).status_code == 200
    assert _json(client_painel, url, {"decisao": "confirmar", "texto": "ok"}).status_code == 409
    assert _json(client_painel, url, {"decisao": "descartar", "texto": "mudei"}).status_code == 409
    assert Evento.objects.filter(tipo="violacao_confirmada").count() == 1


def test_registrar_visita_pelo_painel_agenda_a_proxima(client_painel, acomp):
    hoje = timezone.localdate()
    VisitaPlanejada.objects.create(medida=acomp, data=hoje, guarnicao=acomp.guarnicao)
    r = _json(client_painel, f"/api/painel/casos/{acomp.id}/visitas", {"texto": "Visita feita pela equipe"})
    assert r.status_code == 201
    assert list(VisitaPlanejada.objects.filter(medida=acomp, situacao="pendente").values_list("data", flat=True)) == [
        hoje + timedelta(days=2)]


def test_linha_do_tempo_traz_registro_imparcial(client_painel, caso_completo):
    ev = Evento.objects.get(tipo="evento_tecnico")
    ev.quem_aproximou, ev.quem_afastou = "submetida", "submetida"
    ev.encerrado_em = ev.ocorrido_em + timedelta(minutes=6)
    ev.save()
    item = [i for i in client_painel.get(f"/api/painel/casos/{caso_completo.id}/linha-do-tempo").json()
            if i["tipo"] == "evento_tecnico"][0]
    assert item["quem_aproximou"] == "submetida" and item["quem_afastou"] == "submetida"
    assert item["encerrado_em"] is not None
