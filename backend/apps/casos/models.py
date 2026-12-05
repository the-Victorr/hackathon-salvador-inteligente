from django.conf import settings
from django.db import models
from django.utils import timezone

from apps.contas.models import Pessoa
from apps.seguranca.campos import FloatCifrado, TextoCifrado


class Guarnicao(models.Model):
    """Guarnição fictícia da equipe de acompanhamento. Pode ter um usuário (o celular da guarnição)."""

    nome = models.CharField(max_length=64, unique=True)
    viatura = models.CharField(max_length=16)  # prefixo fictício
    integrantes = models.CharField(max_length=128)
    usuario = models.OneToOneField(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
                                   related_name="guarnicao")

    class Meta:
        ordering = ["nome"]

    def __str__(self):
        return self.nome


class Medida(models.Model):
    class Situacao(models.TextChoices):
        RECEBIDA = "recebida", "Recebida"
        ACOMPANHANDO = "acompanhando", "Acompanhando"
        ENCERRADA = "encerrada", "Encerrada"

    class Prioridade(models.TextChoices):
        ALTA = "alta", "Alta"
        MEDIA = "media", "Média"
        BAIXA = "baixa", "Baixa"

    numero = models.CharField(max_length=16, unique=True)
    vara = models.CharField(max_length=96)
    raio_m = models.PositiveIntegerField(default=300)  # valor de exemplo, não é parâmetro jurídico
    prioridade = models.CharField(max_length=8, choices=Prioridade.choices, default=Prioridade.MEDIA)
    protegida = models.ForeignKey(Pessoa, on_delete=models.PROTECT, related_name="medidas_como_protegida")
    submetida = models.ForeignKey(Pessoa, on_delete=models.PROTECT, related_name="medidas_como_submetida")
    ativa = models.BooleanField(default=True)  # derivado de `situacao`; mude só por agenda.mudar_situacao
    criada_em = models.DateTimeField(default=timezone.now)
    situacao = models.CharField(max_length=16, choices=Situacao.choices, default=Situacao.ACOMPANHANDO)
    recebida_em = models.DateTimeField(default=timezone.now)
    frequencia_visita_dias = models.PositiveSmallIntegerField(null=True, blank=True)
    guarnicao = models.ForeignKey(Guarnicao, null=True, blank=True, on_delete=models.PROTECT, related_name="medidas")
    local_visita = TextoCifrado(blank=True, default="")

    class Meta:
        ordering = ["numero"]


class Evento(models.Model):
    """Uma linha da linha do tempo do caso. Tipos distintos nunca se confundem."""

    class Tipo(models.TextChoices):
        VISITA = "visita", "Visita"
        EVENTO_TECNICO = "evento_tecnico", "Evento técnico"
        RELATO = "relato", "Relato"
        PROVIDENCIA = "providencia", "Providência"
        VIOLACAO_CONFIRMADA = "violacao_confirmada", "Violação confirmada"
        EMERGENCIA = "emergencia", "Emergência"
        LACUNA = "lacuna", "Período sem dados"

    medida = models.ForeignKey(Medida, on_delete=models.CASCADE, related_name="eventos")
    tipo = models.CharField(max_length=24, choices=Tipo.choices)
    ocorrido_em = models.DateTimeField(default=timezone.now, db_index=True)
    recebido_em = models.DateTimeField(default=timezone.now)
    autor = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    texto = TextoCifrado(blank=True, default="")
    origem_relato = models.CharField(max_length=12, null=True, blank=True,
                                     choices=[("protegida", "Protegida"), ("submetida", "Submetida")])
    confianca = models.CharField(max_length=8, default="normal", choices=[("normal", "Normal"), ("baixa", "Baixa")])
    retroativo = models.BooleanField(default=False)
    relogio_suspeito = models.BooleanField(default=False)
    area_lat = models.FloatField(null=True, blank=True)
    area_lon = models.FloatField(null=True, blank=True)
    area_raio_m = models.PositiveIntegerField(null=True, blank=True)
    avaliacao = models.CharField(max_length=12, default="pendente",
                                 choices=[("pendente", "Pendente"), ("confirmado", "Confirmado"), ("descartado", "Descartado")])
    resposta_protegida = models.CharField(max_length=8, null=True, blank=True,
                                          choices=[("ajuda", "Pedir ajuda"), ("segura", "Estou segura")])
    avisado_submetida = models.BooleanField(default=False)
    referente = models.ForeignKey("self", null=True, blank=True, on_delete=models.SET_NULL, related_name="derivados")
    # Registro imparcial (só a app de proximidade preenche; só o painel lê)
    QUEM = [("protegida", "Protegida"), ("submetida", "Pessoa submetida"), ("ambos", "Ambos"), ("indeterminado", "Indeterminado")]
    quem_aproximou = models.CharField(max_length=14, null=True, blank=True, choices=QUEM)
    quem_afastou = models.CharField(max_length=14, null=True, blank=True, choices=QUEM)
    encerrado_em = models.DateTimeField(null=True, blank=True)
    # Só preenchidos na VISITA registrada pela guarnição
    visita_encontrada = models.BooleanField(null=True, blank=True)
    visita_procurou = models.BooleanField(null=True, blank=True)
    visita_relato_procura = TextoCifrado(blank=True, default="")
    visita_descumprimento = models.BooleanField(null=True, blank=True)
    visita_encaminhamentos = models.JSONField(default=list, blank=True)

    class Meta:
        ordering = ["ocorrido_em", "id"]


class VisitaPlanejada(models.Model):
    class Motivo(models.TextChoices):
        ROTINA = "rotina", "Rotina"
        EXTRA_ALERTA = "extra_alerta", "Extra por alerta"
        EXTRA_MANUAL = "extra_manual", "Extra pela equipe"

    class Situacao(models.TextChoices):
        PENDENTE = "pendente", "Pendente"
        FEITA = "feita", "Feita"
        NAO_ENCONTRADA = "nao_encontrada", "Assistida não encontrada"

    medida = models.ForeignKey(Medida, on_delete=models.CASCADE, related_name="visitas_planejadas")
    data = models.DateField(db_index=True)
    guarnicao = models.ForeignKey(Guarnicao, null=True, blank=True, on_delete=models.PROTECT, related_name="visitas")
    motivo = models.CharField(max_length=16, choices=Motivo.choices, default=Motivo.ROTINA)
    situacao = models.CharField(max_length=16, choices=Situacao.choices, default=Situacao.PENDENTE)
    evento_origem = models.ForeignKey(Evento, null=True, blank=True, on_delete=models.SET_NULL, related_name="visitas_puxadas")
    nota = models.CharField(max_length=160, blank=True, default="")
    concluida_em = models.DateTimeField(null=True, blank=True)
    registro = models.ForeignKey(Evento, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")


class EncontroReeducacao(models.Model):
    """Grupo reflexivo da pessoa submetida (Lei 13.984/2020, art. 22, VI e VII da Lei Maria da Penha). Fictício."""

    class Presenca(models.TextChoices):
        PENDENTE = "pendente", "Pendente"
        PRESENTE = "presente", "Presente"
        AUSENTE = "ausente", "Ausente"

    medida = models.ForeignKey(Medida, on_delete=models.CASCADE, related_name="encontros_reeducacao")
    inicio = models.DateTimeField()
    tema = models.CharField(max_length=120)
    local = models.CharField(max_length=120)
    ponto_lat = models.FloatField(null=True, blank=True)  # local do centro de reabilitação (não é dado pessoal)
    ponto_lon = models.FloatField(null=True, blank=True)
    presenca = models.CharField(max_length=10, choices=Presenca.choices, default=Presenca.PENDENTE)

    class Meta:
        ordering = ["inicio", "id"]


class CheckinReeducacao(models.Model):
    """Registro de presença anunciado e consentido: a própria pessoa submetida bate o ponto com selfie e
    localização ao chegar no encontro. Serve como evidência de comparecimento, não como prova. Fictício."""

    encontro = models.ForeignKey(EncontroReeducacao, on_delete=models.CASCADE, related_name="checkins")
    criado_em = models.DateTimeField(default=timezone.now)
    lat = FloatCifrado()  # localização capturada no momento (dado pessoal: cifrado)
    lon = FloatCifrado()
    distancia_m = models.PositiveIntegerField()  # distância ao ponto do encontro
    dentro = models.BooleanField()  # dentro do raio E da janela do encontro
    selfie = TextoCifrado(blank=True, default="")  # imagem base64 (data URL), cifrada

    class Meta:
        ordering = ["-criado_em", "-id"]


class RotaGuarnicao(models.Model):
    data = models.DateField(unique=True)
    pontos = models.JSONField(default=list)  # [[lat, lon], ...] trajeto planejado da guarnição (fictício)


class ComunicacaoJudiciario(models.Model):
    """Comunicação ao Judiciário montada a partir da linha do tempo. O envio é só simulado."""

    class Situacao(models.TextChoices):
        RASCUNHO = "rascunho", "Rascunho"
        ENVIADA = "enviada", "Enviada (simulação)"

    medida = models.ForeignKey(Medida, on_delete=models.CASCADE, related_name="comunicacoes")
    eventos = models.ManyToManyField(Evento, blank=True, related_name="comunicacoes")
    texto = TextoCifrado(blank=True, default="")
    situacao = models.CharField(max_length=12, choices=Situacao.choices, default=Situacao.RASCUNHO)
    autor = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    criada_em = models.DateTimeField(default=timezone.now)
    enviada_em = models.DateTimeField(null=True, blank=True)
    numero_oficio = models.CharField(max_length=16, unique=True)
