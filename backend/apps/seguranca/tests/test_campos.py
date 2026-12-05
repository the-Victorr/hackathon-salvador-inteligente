import pytest
from django.db import connection, models
from django.test.utils import isolate_apps

from apps.seguranca.campos import FloatCifrado, TextoCifrado


@pytest.fixture
def modelo_teste(transactional_db):
    with isolate_apps("apps.seguranca"):
        class ModeloTeste(models.Model):
            segredo = TextoCifrado()
            numero = FloatCifrado(null=True)

            class Meta:
                app_label = "seguranca"

        with connection.schema_editor() as editor:
            editor.create_model(ModeloTeste)
        yield ModeloTeste
        with connection.schema_editor() as editor:
            editor.delete_model(ModeloTeste)


def _bruto(modelo, coluna, pk):
    with connection.cursor() as c:
        c.execute(f"select {coluna} from {modelo._meta.db_table} where id=%s", [pk])
        return c.fetchone()[0]


def test_texto_cifrado_nao_fica_legivel_no_banco(modelo_teste):
    m = modelo_teste.objects.create(segredo="Rua das Flores, 10")
    assert "Flores" not in _bruto(modelo_teste, "segredo", m.id)
    assert modelo_teste.objects.get(id=m.id).segredo == "Rua das Flores, 10"


def test_float_cifrado_volta_como_float(modelo_teste):
    m = modelo_teste.objects.create(segredo="x", numero=-12.8901234)
    assert "12.89" not in _bruto(modelo_teste, "numero", m.id)
    assert modelo_teste.objects.get(id=m.id).numero == pytest.approx(-12.8901234)
