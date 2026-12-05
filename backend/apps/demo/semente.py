"""Semente determinística: 48 casos fictícios. Mantém os usuários (e as sessões) entre reinícios."""
import hashlib
import random
import secrets
from datetime import datetime, timedelta

from django.conf import settings
from django.contrib.auth.password_validation import validate_password
from django.db import transaction
from django.utils import timezone

from apps.casos.agenda import FREQUENCIA_SUGERIDA, mudar_situacao
from apps.casos.models import (
    ComunicacaoJudiciario,
    EncontroReeducacao,
    Evento,
    Guarnicao,
    Medida,
    RotaGuarnicao,
    VisitaPlanejada,
)
from apps.contas.models import Pessoa, Usuario
from apps.contas.totp import garantir_totp

BAIRROS = ["Pituba", "Brotas", "Liberdade", "Cajazeiras", "Pernambués", "Imbuí", "Periperi", "Itapuã", "Rio Vermelho",
           "Sussuarana"]
NOMES_F = ["Ana", "Beatriz", "Carla", "Daniela", "Elaine", "Fabiana", "Gabriela", "Helena", "Iara", "Joana", "Karina",
           "Larissa", "Marta", "Nádia", "Olívia", "Patrícia", "Quésia", "Rita", "Sônia", "Tatiane", "Úrsula", "Vera"]
NOMES_M = ["André", "Bruno", "Caio", "Diego", "Edson", "Fábio", "Gustavo", "Hugo", "Igor", "Jonas", "Leandro", "Márcio",
           "Nelson", "Otávio", "Paulo", "Renato", "Sérgio", "Tiago", "Vítor", "Wagner"]
SOBRENOMES = ["(fictícia)", "Exemplo", "Modelo", "Teste", "Silva Fictício", "Souza Exemplo"]
VARAS = ["1ª Vara Fictícia de Violência Doméstica", "2ª Vara Fictícia de Violência Doméstica"]
SEMENTE = 2026
NUMERO_DEMO = "0012"
GUARNICOES_DEMO = [
    ("Guarnição Lilás 1", "9.4512", "Sd. Exemplo, Cb. Modelo", "guarnicao1"),
    ("Guarnição Lilás 2", "9.4518", "Sd. Teste, Cb. Fictício", "guarnicao2"),
    ("Guarnição Lilás 3", "9.4523", "Sd. Modelo, Cb. Exemplo", None),
]
RECEBIDAS = {"0044": 2, "0045": 1, "0046": 1, "0047": 0, "0048": 0}  # número -> dias desde que chegou
ENCERRADAS = {"0041", "0042", "0043"}
LOCAIS = ["Casa", "Casa da mãe", "Casa da irmã", "Trabalho"]


def _usuario(username: str, papel: str, nome: str, apresentador: bool = False) -> Usuario:
    u = Usuario.objects.filter(username=username).first()
    if u is None:
        u = Usuario(username=username, papel=papel, first_name=nome, apresentador=apresentador)
        senha = settings.GUARDA_SENHA_DEMO or secrets.token_urlsafe(16)
        validate_password(senha, u)
        u.set_password(senha)
        u.save()
    return u


def _pessoa_de(usuario: Usuario, nome: str, bairro: str) -> Pessoa:
    pessoa = Pessoa.objects.filter(usuario=usuario).first()
    if pessoa is None:
        pessoa = Pessoa.objects.create(nome=nome, bairro=bairro, endereco="Rua Fictícia, 12", usuario=usuario)
    return pessoa


def _limpar():
    from apps.demo.models import DemoEstado, FilaOffline
    from apps.proximidade.models import Aparelho, EstadoMedida

    FilaOffline.objects.all().delete()
    EstadoMedida.objects.all().delete()
    Aparelho.objects.all().delete()  # apaga posições em cascata
    Evento.objects.all().delete()
    EncontroReeducacao.objects.all().delete()
    VisitaPlanejada.objects.all().delete()
    RotaGuarnicao.objects.all().delete()
    Medida.objects.all().delete()  # comunicações caem em cascata
    Guarnicao.objects.all().delete()
    Pessoa.objects.filter(usuario__isnull=True).delete()
    DemoEstado.objects.all().delete()


@transaction.atomic
def semear(limpar: bool = True) -> None:
    from apps.demo.models import DemoEstado
    from apps.proximidade.models import Aparelho

    DemoEstado.carregar(travar=True)  # mesma ordem de travas do tick do simulador (evita deadlock)
    if limpar:
        _limpar()
    rnd = random.Random(SEMENTE)
    agora = timezone.now()
    hoje = timezone.localdate()

    ana = _usuario("ana", "protegida", "Ana")
    carlos = _usuario("carlos", "submetida", "Carlos")
    agente = _usuario("agente", "painel", "Agente", apresentador=True)
    if settings.GUARDA_TOTP_AGENTE:
        garantir_totp(agente, settings.GUARDA_TOTP_AGENTE)
    for u in (ana, carlos):
        Aparelho.objects.create(usuario=u, chave=secrets.token_hex(32))

    p_ana = _pessoa_de(ana, "Ana", "Pernambués")
    p_carlos = _pessoa_de(carlos, "Carlos", "Imbuí")
    guarnicoes = _guarnicoes()
    medidas = []
    for i in range(1, 49):
        numero = f"{i:04d}"
        if numero == NUMERO_DEMO:
            prot, sub = p_ana, p_carlos
        else:
            prot = Pessoa.objects.create(nome=f"{rnd.choice(NOMES_F)} {rnd.choice(SOBRENOMES)}", bairro=rnd.choice(BAIRROS),
                                         endereco=f"Rua Fictícia, {rnd.randint(1, 900)}")
            sub = Pessoa.objects.create(nome=f"{rnd.choice(NOMES_M)} {rnd.choice(SOBRENOMES)}", bairro=rnd.choice(BAIRROS))
        prioridade = rnd.choice(["alta", "media", "media", "baixa"])
        m = Medida.objects.create(
            numero=numero, vara=rnd.choice(VARAS), prioridade=prioridade,
            protegida=prot, submetida=sub, criada_em=agora - timedelta(days=rnd.randint(20, 300)),
        )
        if numero in RECEBIDAS:
            m.recebida_em = agora - timedelta(days=RECEBIDAS[numero], hours=rnd.randint(0, 3))
            m.save(update_fields=["recebida_em"])
            mudar_situacao(m, Medida.Situacao.RECEBIDA)
        else:
            m.guarnicao = guarnicoes[0] if numero == NUMERO_DEMO else guarnicoes[i % 3]
            m.frequencia_visita_dias = FREQUENCIA_SUGERIDA[prioridade]
            m.local_visita = "Casa da mãe · Brotas" if numero == NUMERO_DEMO else f"{rnd.choice(LOCAIS)} · {prot.bairro}"
            m.save(update_fields=["guarnicao", "frequencia_visita_dias", "local_visita"])
            if numero in ENCERRADAS:
                mudar_situacao(m, Medida.Situacao.ENCERRADA)
        medidas.append(m)

    # histórico das últimas semanas: visitas e alguns relatos (todos no passado; recebidas ainda não têm)
    for m in medidas:
        if m.situacao == Medida.Situacao.RECEBIDA:
            continue
        for _ in range(rnd.randint(1, 4)):
            t = agora - timedelta(days=rnd.randint(1, 30), hours=rnd.randint(0, 10))
            Evento.objects.create(medida=m, tipo="visita", autor=agente, ocorrido_em=t, recebido_em=t,
                                  texto=rnd.choice(["Visita de rotina, sem intercorrências.", "Assistida orientada sobre a rede de apoio.",
                                                    "Visita realizada; assistida relatou tranquilidade."]))
        if rnd.random() < 0.25:
            t = agora - timedelta(days=rnd.randint(2, 25))
            Evento.objects.create(medida=m, tipo="relato", origem_relato="protegida", ocorrido_em=t, recebido_em=t,
                                  texto="Relato registrado durante visita (fictício).")

    _reeducacao(next(m for m in medidas if m.numero == NUMERO_DEMO), agora)
    _agenda_de_hoje(medidas, guarnicoes, agente, agora, hoje)
    _comunicacao_enviada(medidas, guarnicoes[1], agente, agora)
    RotaGuarnicao.objects.create(data=hoje, pontos=[
        [-12.9613, -38.4354], [-12.9523, -38.4414], [-12.9583, -38.4524], [-12.9703, -38.4514],
        [-12.9785, -38.4555], [-12.9873, -38.4594], [-12.9923, -38.4514], [-12.9773, -38.4414], [-12.9613, -38.4354],
    ])


TEMAS_REEDUCACAO = [
    "Acolhida e combinados do grupo",
    "O que é violência doméstica",
    "Ciúme, controle e liberdade",
    "Lidar com a raiva sem violência",
    "Paternidade e cuidado",
    "Conflitos e conversa",
    "Rede de apoio e recomeço",
    "Encerramento e plano pessoal",
]
LOCAL_REEDUCACAO = "Grupo reflexivo · Centro de referência (fictício)"
PONTO_REEDUCACAO = (-12.9850, -38.4800)  # centro de referência fictício (Salvador); usado no mapa e no check-in
PRESENCAS_PASSADAS = ["presente", "presente", "ausente", "presente"]


def _reeducacao(medida: Medida, agora) -> None:
    """8 encontros semanais: 4 já feitos (3 presenças, 1 falta) e 4 pela frente, sempre às 18h."""
    primeiro = timezone.localtime(agora).replace(hour=18, minute=0, second=0, microsecond=0) - timedelta(weeks=4)
    for k, tema in enumerate(TEMAS_REEDUCACAO):
        # O primeiro encontro futuro acontece "agora", para a demo mostrar o check-in de presença aberto.
        inicio = agora if k == len(PRESENCAS_PASSADAS) else primeiro + timedelta(weeks=k)
        EncontroReeducacao.objects.create(
            medida=medida, inicio=inicio, tema=tema, local=LOCAL_REEDUCACAO,
            ponto_lat=PONTO_REEDUCACAO[0], ponto_lon=PONTO_REEDUCACAO[1],
            presenca=PRESENCAS_PASSADAS[k] if k < len(PRESENCAS_PASSADAS) else "pendente",
        )


def _guarnicoes() -> list[Guarnicao]:
    segredo = settings.GUARDA_TOTP_GUARNICAO or settings.GUARDA_TOTP_AGENTE
    out = []
    for nome, viatura, integrantes, username in GUARNICOES_DEMO:
        usuario = None
        if username:
            usuario = _usuario(username, "guarnicao", nome)
            if segredo:
                garantir_totp(usuario, segredo)
        out.append(Guarnicao.objects.create(nome=nome, viatura=viatura, integrantes=integrantes, usuario=usuario))
    return out


def _concluir(v: VisitaPlanejada, quando, encontrada: bool, autor) -> None:
    ev = Evento.objects.create(medida=v.medida, tipo="visita", autor=autor, ocorrido_em=quando, recebido_em=quando,
                               texto="Visita de rotina (fictícia)." if encontrada else "Assistida não estava no local.",
                               visita_encontrada=encontrada, visita_procurou=False if encontrada else None,
                               visita_descumprimento=False if encontrada else None)
    v.situacao = "feita" if encontrada else "nao_encontrada"
    v.concluida_em, v.registro = quando, ev
    v.save(update_fields=["situacao", "concluida_em", "registro"])


def _agenda_de_hoje(medidas, guarnicoes, agente, agora, hoje) -> None:
    """11 visitas, 6 concluídas, 1 atrasada e 1 extra puxada por relato. A #0012 fica livre para o Cenário A."""
    inicio = timezone.make_aware(datetime.combine(hoje, datetime.min.time()))
    horarios = [max(inicio + timedelta(minutes=k + 1), agora - d)
                for k, d in enumerate((timedelta(hours=3), timedelta(hours=2, minutes=20), timedelta(hours=1, minutes=10)))]
    risco = {"alta": 0, "media": 1, "baixa": 2}

    def da(g):
        return sorted((m for m in medidas if m.guarnicao_id == g.id and m.situacao == "acompanhando" and m.numero != NUMERO_DEMO),
                      key=lambda m: m.numero)

    def visita(m, g, **kw):
        return VisitaPlanejada.objects.create(medida=m, data=kw.pop("data", hoje), guarnicao=g, **kw)

    g1, g2, g3 = guarnicoes
    l1 = da(g1)
    l1 = sorted(l1[:4], key=lambda m: risco[m.prioridade])
    visita(l1[0], g1)
    for m, h in zip(l1[1:4], horarios, strict=True):
        _concluir(visita(m, g1), h, True, g1.usuario)

    l2 = da(g2)[:4]
    antes = hoje - timedelta(days=2)
    visita(l2[0], g2, data=antes, nota=f"Não encontrada em {antes:%d/%m}")
    visita(l2[1], g2)
    _concluir(visita(l2[2], g2), horarios[0], True, g2.usuario)
    nao = visita(l2[3], g2)
    _concluir(nao, horarios[1], False, g2.usuario)
    visita(l2[3], g2, data=hoje + timedelta(days=1), nota=f"Não encontrada em {hoje:%d/%m}")

    l3 = da(g3)[:3]
    cedo = max(inicio + timedelta(minutes=5), agora - timedelta(hours=1))
    relato = Evento.objects.create(medida=l3[0], tipo="relato", origem_relato="protegida", ocorrido_em=cedo, recebido_em=cedo,
                                   texto="Relato registrado pela assistida (fictício).")
    visita(l3[0], g3, motivo="extra_alerta", evento_origem=relato)
    visita(l3[1], g3)
    _concluir(visita(l3[2], g3), horarios[2], True, agente)


def _comunicacao_enviada(medidas, g2, agente, agora) -> None:
    """Uma comunicação no histórico (outro caso). Nenhuma fica "a preparar" depois da semente."""
    m = next(m for m in medidas if m.guarnicao_id == g2.id and m.situacao == "acompanhando")
    t = agora - timedelta(days=8)
    violacao = Evento.objects.create(medida=m, tipo="violacao_confirmada", autor=agente, ocorrido_em=t, recebido_em=t,
                                     texto="Descumprimento confirmado pela equipe (fictício).")
    com = ComunicacaoJudiciario.objects.create(
        medida=m, autor=agente, situacao="enviada", criada_em=agora - timedelta(days=7, hours=1),
        enviada_em=agora - timedelta(days=7), numero_oficio=f"041/{timezone.localtime(agora).year}",
        texto="Solicitamos a apreciação de Vossa Excelência quanto ao descumprimento da medida protetiva (fictício).",
    )
    visitas = list(m.eventos.filter(tipo="visita", ocorrido_em__lt=com.enviada_em).order_by("-ocorrido_em")[:2])
    com.eventos.set([violacao, *visitas])


def carregar_historico_b(medida: Medida, agora) -> None:
    """Cenário B: 4 eventos técnicos em -20, -14, -9 e -3 dias na medida da demo."""
    for dias in (20, 14, 9, 3):
        t = agora - timedelta(days=dias, hours=2)
        Evento.objects.create(medida=medida, tipo="evento_tecnico", ocorrido_em=t, recebido_em=t, texto="Possível aproximação",
                              area_lat=-12.9783, area_lon=-38.4554, area_raio_m=150, avaliacao="descartado",
                              quem_aproximou="submetida", quem_afastou="submetida",
                              encerrado_em=t + timedelta(minutes=4 + dias % 5))


def hash_semente() -> str:
    linhas = sorted(
        f"{m.numero}|{m.vara}|{m.prioridade}|{m.protegida.nome}|{m.protegida.bairro}|{m.submetida.nome}"
        f"|{m.situacao}|{m.guarnicao.nome if m.guarnicao else ''}"
        for m in Medida.objects.select_related("protegida", "submetida", "guarnicao")
    )
    return hashlib.sha256("\n".join(linhas).encode()).hexdigest()[:16]
