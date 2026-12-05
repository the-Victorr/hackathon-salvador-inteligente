import pytest
from django.conf import settings

# O pytest-django carrega as settings antes deste arquivo; por isso a chave de teste entra aqui.
# Chave Fernet fixa só para testes; nunca usada fora deles.
CHAVE_TESTE = "3UTyIm051JjNjx0J8EOYHvekQeStoYvGwKsStnZFZGg="
if not settings.GUARDA_CHAVE_CIFRAGEM:
    settings.GUARDA_CHAVE_CIFRAGEM = CHAVE_TESTE

SENHA = "senha-de-teste-123"
TOTP_TESTE = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP"


def _json(client, url, dados=None):
    return client.post(url, dados or {}, content_type="application/json")


@pytest.fixture
def ana(db):
    from apps.contas.models import Pessoa, Usuario

    u = Usuario.objects.create_user("ana", password=SENHA, papel="protegida", first_name="Ana")
    Pessoa.objects.create(nome="Ana", bairro="Itinga", endereco="Rua Fictícia, 12", usuario=u)
    return u


@pytest.fixture
def carlos(db):
    from apps.contas.models import Pessoa, Usuario

    u = Usuario.objects.create_user("carlos", password=SENHA, papel="submetida", first_name="Carlos")
    Pessoa.objects.create(nome="Carlos", bairro="Portão", endereco="Rua Inventada, 40", usuario=u)
    return u


def _agente(username, apresentador):
    from apps.contas.models import Usuario
    from apps.contas.totp import garantir_totp

    u = Usuario.objects.create_user(username, password=SENHA, papel="painel", first_name="Agente", apresentador=apresentador)
    garantir_totp(u, TOTP_TESTE)
    return u


@pytest.fixture
def agente(db):
    return _agente("agente", True)


@pytest.fixture
def agente_comum(db):
    return _agente("agente2", False)


def _entrar(client, usuario, otp=False):
    r = _json(client, "/api/entrar", {"usuario": usuario.username, "senha": SENHA})
    assert r.status_code == 200, r.content
    if otp:
        from apps.contas.totp import codigo_atual

        r = _json(client, "/api/entrar/otp", {"codigo": codigo_atual(TOTP_TESTE)})
        assert r.status_code == 200, r.content
    return client


@pytest.fixture
def client_protegida(client, ana):
    return _entrar(client, ana)


@pytest.fixture
def client_submetida(db, carlos):
    from django.test import Client

    return _entrar(Client(), carlos)


@pytest.fixture
def client_painel(db, agente):
    from django.test import Client

    return _entrar(Client(), agente, otp=True)


@pytest.fixture
def client_apresentador(client_painel):
    return client_painel


def _guarnicao_usuario(username, nome):
    from apps.contas.models import Usuario
    from apps.contas.totp import garantir_totp

    u = Usuario.objects.create_user(username, password=SENHA, papel="guarnicao", first_name=nome)
    garantir_totp(u, TOTP_TESTE)
    return u


@pytest.fixture
def guarnicao_user(db):
    return _guarnicao_usuario("guarnicao1", "Guarnição Lilás 1")


@pytest.fixture
def guarnicao_user2(db):
    return _guarnicao_usuario("guarnicao2", "Guarnição Lilás 2")


@pytest.fixture
def client_guarnicao(db, guarnicao_user):
    from django.test import Client

    return _entrar(Client(), guarnicao_user, otp=True)


@pytest.fixture
def client_guarnicao2(db, guarnicao_user2):
    from django.test import Client

    return _entrar(Client(), guarnicao_user2, otp=True)


@pytest.fixture
def client_painel_comum(db, agente_comum):
    from django.test import Client

    return _entrar(Client(), agente_comum, otp=True)


# ---------- casos ----------
def _pessoa(nome, bairro, endereco=""):
    from apps.contas.models import Pessoa

    return Pessoa.objects.create(nome=nome, bairro=bairro, endereco=endereco)


@pytest.fixture
def medida(ana, carlos):
    from apps.casos.models import Medida

    return Medida.objects.create(
        numero="0012", vara="1ª Vara Fictícia de Violência Doméstica", protegida=ana.pessoa, submetida=carlos.pessoa
    )


@pytest.fixture
def outra_medida(db):
    from apps.casos.models import Medida

    return Medida.objects.create(
        numero="0099", vara="2ª Vara Fictícia", protegida=_pessoa("Beatriz", "Caji", "Rua Exemplo, 1"),
        submetida=_pessoa("Davi", "Centro"),
    )


@pytest.fixture
def guarnicoes(guarnicao_user, guarnicao_user2):
    from apps.casos.models import Guarnicao

    g1 = Guarnicao.objects.create(nome="Guarnição Lilás 1", viatura="9.4512", integrantes="Sd. Exemplo", usuario=guarnicao_user)
    g2 = Guarnicao.objects.create(nome="Guarnição Lilás 2", viatura="9.4518", integrantes="Sd. Teste", usuario=guarnicao_user2)
    g3 = Guarnicao.objects.create(nome="Guarnição Lilás 3", viatura="9.4523", integrantes="Sd. Modelo")
    return g1, g2, g3


@pytest.fixture
def acomp(medida, guarnicoes):
    """Medida #0012 em acompanhamento pela Guarnição Lilás 1."""
    medida.guarnicao, medida.prioridade, medida.frequencia_visita_dias = guarnicoes[0], "alta", 2
    medida.local_visita = "Casa da mãe · Centro"
    medida.save()
    return medida


@pytest.fixture
def caso_completo(medida, agente):
    from apps.casos.models import Evento

    Evento.objects.create(medida=medida, tipo="visita", autor=agente, texto="Visita de rotina")
    Evento.objects.create(medida=medida, tipo="evento_tecnico", confianca="normal", area_lat=-12.89, area_lon=-38.32,
                          area_raio_m=150, texto="Possível aproximação", avisado_submetida=True)
    Evento.objects.create(medida=medida, tipo="relato", origem_relato="protegida", autor=medida.protegida.usuario,
                          texto="Vi ele no shopping")
    Evento.objects.create(medida=medida, tipo="providencia", autor=agente, texto="Guarnição orientada")
    return medida


@pytest.fixture
def caso_com_avisos(caso_completo):
    return caso_completo


# ---------- tempo real ----------
from dataclasses import dataclass  # noqa: E402


@dataclass
class Despacho:
    grupo: str
    payload: dict


@pytest.fixture
def despachos(monkeypatch):
    from apps.tempo_real import despacho

    registro: list[Despacho] = []
    monkeypatch.setattr(despacho, "_enviar", lambda grupo, payload: registro.append(Despacho(grupo, payload)))
    monkeypatch.setattr(despacho, "atraso_aleatorio", lambda: 0.0)
    monkeypatch.setattr(despacho, "_ao_confirmar", lambda f: f())
    return registro


@pytest.fixture(autouse=True)
def _cache_limpo():
    from django.core.cache import cache

    cache.clear()
    yield
    cache.clear()
