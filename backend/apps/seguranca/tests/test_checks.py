from django.core.checks import run_checks
from django.test import override_settings


@override_settings(GUARDA_AMBIENTE="publicado", DEMO_OFFLINE=True)
def test_offline_proibido_em_publicado():
    ids = [e.id for e in run_checks()]
    assert "guarda.E001" in ids


@override_settings(GUARDA_CHAVE_CIFRAGEM="")
def test_chave_obrigatoria():
    assert "guarda.E002" in [e.id for e in run_checks()]


@override_settings(GUARDA_AMBIENTE="local", DEMO_OFFLINE=True)
def test_offline_permitido_em_local():
    assert "guarda.E001" not in [e.id for e in run_checks()]
