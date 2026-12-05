import os

import qrcode
from django.core.management.base import BaseCommand, CommandError


class Command(BaseCommand):
    help = "Mostra o QR do segredo GUARDA_TOTP_AGENTE para cadastrar no autenticador (uma vez)."

    def handle(self, *args, **opts):
        segredo = os.environ.get("GUARDA_TOTP_AGENTE", "").strip()
        if not segredo:
            raise CommandError("GUARDA_TOTP_AGENTE não definida.")
        uri = f"otpauth://totp/Guarda%20(demo):agente?secret={segredo}&issuer=Guarda%20(demo)"
        qr = qrcode.QRCode(border=1)
        qr.add_data(uri)
        qr.print_ascii(invert=True)
        self.stdout.write("Escaneie no autenticador do seu celular. Não compartilhe este QR.")
