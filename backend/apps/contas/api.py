from django.contrib.auth import authenticate, login, logout
from django.middleware.csrf import get_token
from django_otp import login as otp_login
from django_otp.plugins.otp_totp.models import TOTPDevice
from ninja import Router, Schema
from ninja.responses import Status
from ninja.utils import check_csrf

from .auth import PAPEIS_COM_2FA, AuthQualquer
from .middleware import marcar_uso

router = Router(tags=["contas"])


class EntrarIn(Schema):
    usuario: str
    senha: str


class OtpIn(Schema):
    codigo: str


class EuOut(Schema):
    nome: str
    papel: str
    apresentador: bool
    rotulo_identidade: str
    precisa_otp: bool


ROTULO_PAPEL = {
    "protegida": "protegida (fictícia)",
    "submetida": "pessoa submetida à medida (fictício)",
    "painel": "agente da equipe de acompanhamento (fictício)",
    "guarnicao": "guarnição da equipe de acompanhamento (fictícia)",
}


def _nome(usuario) -> str:
    pessoa = getattr(usuario, "pessoa", None)
    return pessoa.nome if pessoa else (usuario.first_name or usuario.username)


def _eu(usuario, verificado: bool) -> dict:
    return {
        "nome": _nome(usuario),
        "papel": usuario.papel,
        "apresentador": usuario.apresentador,
        "rotulo_identidade": f"Você é: {_nome(usuario)}, {ROTULO_PAPEL[usuario.papel]}",
        "precisa_otp": usuario.papel in PAPEIS_COM_2FA and not verificado,
    }


@router.get("/csrf", auth=None)
def csrf(request):
    get_token(request)
    return {"ok": True}


@router.post("/entrar", auth=None, response={200: EuOut, 401: dict, 429: dict, 403: dict})
def entrar(request, dados: EntrarIn):
    if check_csrf(request) is not None:
        return Status(403, {"detail": "CSRF"})
    usuario = authenticate(request, username=dados.usuario, password=dados.senha)
    if getattr(request, "axes_locked_out", False):
        return Status(429, {"detail": "Muitas tentativas. Aguarde 15 minutos."})
    if usuario is None:
        return Status(401, {"detail": "Usuário ou senha inválidos."})
    login(request, usuario)
    if usuario.papel in PAPEIS_COM_2FA:
        marcar_uso(request)
    return Status(200, _eu(usuario, verificado=False))


@router.post("/entrar/otp", auth=None, response={200: EuOut, 401: dict, 403: dict})
def entrar_otp(request, dados: OtpIn):
    if check_csrf(request) is not None:
        return Status(403, {"detail": "CSRF"})
    usuario = request.user
    if not usuario.is_authenticated or usuario.papel not in PAPEIS_COM_2FA:
        return Status(401, {"detail": "Entre com usuário e senha primeiro."})
    for dispositivo in TOTPDevice.objects.devices_for_user(usuario, confirmed=True):
        if dispositivo.verify_token(dados.codigo.strip()):
            otp_login(request, dispositivo)
            marcar_uso(request)
            return Status(200, _eu(usuario, verificado=True))
    return Status(401, {"detail": "Código inválido."})


@router.post("/sair", auth=None, response={200: dict, 403: dict})
def sair(request):
    if check_csrf(request) is not None:
        return Status(403, {"detail": "CSRF"})
    logout(request)
    return {"ok": True}


@router.get("/eu", auth=AuthQualquer(), response=EuOut)
def eu(request):
    return _eu(request.user, verificado=request.user.is_verified())


__all__ = ["router"]
