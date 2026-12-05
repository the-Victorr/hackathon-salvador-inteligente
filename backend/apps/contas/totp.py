import base64

from django_otp.oath import TOTP
from django_otp.plugins.otp_totp.models import TOTPDevice


def _hex(base32: str) -> str:
    return base64.b32decode(base32.strip().upper()).hex()


def garantir_totp(usuario, segredo_base32: str) -> TOTPDevice:
    dispositivo, _ = TOTPDevice.objects.update_or_create(
        user=usuario, name="autenticador", defaults={"key": _hex(segredo_base32), "confirmed": True}
    )
    return dispositivo


def codigo_atual(segredo_base32: str) -> str:
    return f"{TOTP(base64.b32decode(segredo_base32.strip().upper())).token():06d}"
