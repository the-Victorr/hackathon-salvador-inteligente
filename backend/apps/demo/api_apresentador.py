from typing import Literal

from django.utils import timezone
from ninja import Router, Schema

from apps.contas.auth import AuthApresentador
from apps.seguranca.auditoria import registrar_acesso

from .models import DemoEstado
from .semente import semear
from .simulador import iniciar_cenario, mudar_falha

router = Router(auth=AuthApresentador(), tags=["demo"])


class IniciarIn(Schema):
    cenario: Literal["A", "B", "C", "R"]
    velocidade: Literal[1, 5, 20]


class FalhaIn(Schema):
    ator: Literal["protegida", "submetida"]
    tipo: Literal["sem_internet", "gps_impreciso", "indisponivel"]
    ativa: bool


def _estado(e: DemoEstado) -> dict:
    return {"cenario": e.cenario, "velocidade": e.velocidade, "pausado": e.pausado, "t_sim": e.t_sim, "falhas": e.falhas}


@router.get("/estado")
def estado(request):
    return _estado(DemoEstado.carregar())


@router.post("/iniciar")
def iniciar(request, dados: IniciarIn):
    e = iniciar_cenario(dados.cenario, dados.velocidade, timezone.now())
    registrar_acesso(request.user, f"demo_iniciar_{dados.cenario}", e)
    return _estado(e)


def _pausa(valor: bool) -> dict:
    e = DemoEstado.carregar()
    DemoEstado.objects.filter(pk=e.pk).update(pausado=valor)
    e.refresh_from_db()
    return _estado(e)


@router.post("/pausar")
def pausar(request):
    return _pausa(True)


@router.post("/retomar")
def retomar(request):
    return _pausa(False)


@router.post("/falha")
def falha(request, dados: FalhaIn):
    return _estado(mudar_falha(dados.ator, dados.tipo, dados.ativa, timezone.now()))


@router.post("/reiniciar")
def reiniciar(request):
    from apps.tempo_real.despacho import notificar_todos
    from apps.tempo_real.mensagens import reiniciar as msg_reiniciar

    semear(limpar=True)
    notificar_todos(msg_reiniciar())
    return _estado(DemoEstado.carregar())
