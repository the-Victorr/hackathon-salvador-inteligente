from .models import RegistroAcesso


def registrar_acesso(usuario, acao: str, alvo) -> None:
    RegistroAcesso.objects.create(
        usuario=usuario, acao=acao, alvo_tipo=alvo._meta.model_name, alvo_id=str(alvo.pk)
    )
