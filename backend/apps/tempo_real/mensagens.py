"""O que cada papel recebe em tempo real. A submetida recebe só tipo + texto fixo."""

TEXTO_AVISO_SUBMETIDA = "Você pode estar perto de uma área restrita pela medida. Afaste-se."


def aviso_submetida() -> dict:
    return {"tipo": "aviso_afastamento", "texto": TEXTO_AVISO_SUBMETIDA}


def aviso_protegida(evento) -> dict:
    return {"tipo": "aviso_aproximacao", "id": evento.id, "confianca": evento.confianca}


def evento_painel(evento) -> dict:
    return {"tipo": "evento", "id": evento.id, "medida_id": evento.medida_id, "evento_tipo": evento.tipo}


def agenda(medida_id: int | None = None) -> dict:
    """A agenda mudou: quem recebe recarrega. Nunca leva nome nem local."""
    return {"tipo": "agenda", "medida_id": medida_id}


def reiniciar() -> dict:
    return {"tipo": "reiniciar"}
