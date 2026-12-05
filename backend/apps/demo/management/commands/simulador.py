import time

from django.core.management.base import BaseCommand
from django.db import close_old_connections, transaction
from django.utils import timezone

from apps.demo.models import DemoEstado
from apps.demo.simulador import aplicar, avancar

TICK_S = 0.5


class Command(BaseCommand):
    help = "Roda o simulador roteirizado (aparelhos fictícios) num laço de 0,5 s."

    def handle(self, *args, **opts):
        self.stdout.write("Simulador da demo rodando. Ctrl+C para parar.")
        anterior = time.monotonic()
        while True:
            agora_m = time.monotonic()
            dt, anterior = agora_m - anterior, agora_m
            close_old_connections()
            try:
                with transaction.atomic():
                    estado = DemoEstado.carregar(travar=True)
                    agora = timezone.now()
                    aplicar(avancar(estado, dt, agora), estado, agora)
                    estado.save()
            except Exception as erro:  # o laço não pode morrer no meio da apresentação
                self.stderr.write(f"tick falhou: {type(erro).__name__}")
            time.sleep(max(0.0, TICK_S - (time.monotonic() - agora_m)))
