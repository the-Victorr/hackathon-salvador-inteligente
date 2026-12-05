from datetime import timedelta

from apps.casos.models import Evento
from apps.tempo_real.despacho import notificar_evento
from apps.tempo_real.limite import atraso_aleatorio, pode_avisar_submetida
from apps.tempo_real.mensagens import aviso_submetida


def test_payload_submetida_so_tipo_e_texto():
    assert aviso_submetida() == {
        "tipo": "aviso_afastamento",
        "texto": "Você pode estar perto de uma área restrita pela medida. Afaste-se.",
    }


def test_atraso_entre_0_e_3():
    valores = [atraso_aleatorio() for _ in range(200)]
    assert min(valores) >= 0 and max(valores) <= 3 and len(set(valores)) > 1


def test_limite_120s(freezer):
    assert pode_avisar_submetida(1) and not pode_avisar_submetida(1)
    assert pode_avisar_submetida(2)
    freezer.tick(timedelta(seconds=121))
    assert pode_avisar_submetida(1)


def _tecnico(medida, **kw):
    return Evento.objects.create(medida=medida, tipo="evento_tecnico", texto="Possível aproximação", **kw)


def test_ao_vivo_avisa_os_tres(medida, despachos):
    ev = _tecnico(medida)
    notificar_evento(ev)
    por_grupo = {d.grupo: d.payload for d in despachos}
    ana, carlos = medida.protegida.usuario_id, medida.submetida.usuario_id
    assert por_grupo[f"u.{carlos}"] == aviso_submetida()
    assert por_grupo[f"u.{ana}"] == {"tipo": "aviso_aproximacao", "id": ev.id, "confianca": "normal"}
    assert por_grupo["painel"]["tipo"] == "evento" and por_grupo["painel"]["evento_tipo"] == "evento_tecnico"
    ev.refresh_from_db()
    assert ev.avisado_submetida


def test_triangulacao_repetida_um_aviso_por_120s(medida, despachos):
    carlos = f"u.{medida.submetida.usuario_id}"
    for _ in range(4):
        notificar_evento(_tecnico(medida))
    assert sum(1 for d in despachos if d.grupo == carlos) == 1
    assert Evento.objects.filter(avisado_submetida=True).count() == 1


def test_retroativo_nao_avisa_celulares(medida, despachos):
    notificar_evento(_tecnico(medida, retroativo=True))
    assert {d.grupo for d in despachos} == {"painel"}


def test_relato_emergencia_lacuna_so_painel(medida, despachos):
    for tipo in ("relato", "emergencia", "lacuna"):
        notificar_evento(Evento.objects.create(medida=medida, tipo=tipo, texto="x"))
    assert {d.grupo for d in despachos} == {"painel"}


def test_emergencia_pela_api_chega_ao_painel(client_protegida, medida, despachos):
    client_protegida.post("/api/protegida/emergencia")
    assert any(d.grupo == "painel" and d.payload["evento_tipo"] == "emergencia" for d in despachos)


def test_estado_para_ressincronizar(client_protegida, medida, despachos):
    ev = _tecnico(medida)
    notificar_evento(ev)
    assert client_protegida.get("/api/protegida/estado").json()["aviso_pendente"]["id"] == ev.id
    client_protegida.post(f"/api/protegida/avisos/{ev.id}/resposta", {"resposta": "segura"}, content_type="application/json")
    assert client_protegida.get("/api/protegida/estado").json()["aviso_pendente"] is None


def test_estado_submetida(client_submetida, medida, despachos):
    assert client_submetida.get("/api/submetida/estado").json() == {"aviso": None}
    from django.utils import timezone

    dez_s = timezone.now() - timedelta(seconds=10)  # já passou o atraso aleatório de 0–3 s
    notificar_evento(_tecnico(medida, ocorrido_em=dez_s, recebido_em=dez_s))
    assert client_submetida.get("/api/submetida/estado").json() == {"aviso": aviso_submetida()}
