from django.core.management.base import BaseCommand

from apps.casos.models import Medida
from apps.demo.semente import semear


class Command(BaseCommand):
    help = "Apaga os dados de caso e recria os 48 casos fictícios (mantém usuários)."

    def add_arguments(self, parser):
        parser.add_argument("--se-vazio", action="store_true", help="Só semeia se ainda não houver casos.")

    def handle(self, *args, **opts):
        if opts["se_vazio"] and Medida.objects.exists():
            self.stdout.write("Casos já existem; semente não aplicada.")
            return
        semear(limpar=True)
        self.stdout.write("Semente aplicada: 48 casos fictícios.")
