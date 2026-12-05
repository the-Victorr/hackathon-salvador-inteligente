"""Resumo dos sinais em linguagem simples para a equipe.

Usa a API do Claude quando há `ANTHROPIC_API_KEY` no ambiente. Para a IA vão só os sinais agregados (títulos,
contagens e o quadro imparcial): nada de nome, coordenada, data exata ou texto livre do caso. Sem chave, sem
internet, devagar ou com erro, sai o resumo automático, montado aqui mesmo.
"""
import hashlib
import json
import logging
import os

log = logging.getLogger(__name__)

MODELO = "claude-opus-5-5"
TIMEOUT_S = 10.0
_cache: dict[str, str] = {}

SISTEMA = (
    "Você ajuda uma equipe pública de acompanhamento de medidas protetivas. Recebe sinais calculados a partir "
    "do histórico de aproximações de um caso e escreve um resumo curto, em português do Brasil, para a equipe "
    "decidir o que fazer. Regras: até 3 frases, sem listas nem títulos; descreva o padrão e sugira o que a equipe "
    "pode verificar; nunca afirme que houve crime nem acuse ninguém; se o quadro imparcial mostrar aproximações "
    "iniciadas pela protegida, mencione isso com neutralidade."
)


def _agregado(sinais: dict) -> dict:
    return {
        "nivel": sinais["nivel"],
        "aproximacoes_30_dias": sinais["contagem_30d"],
        "sinais": [{"titulo": s["titulo"], "detalhe": s["detalhe"]} for s in sinais["sinais"]],
        "quadro_imparcial": sinais["imparcial"],
    }


def resumo_automatico(sinais: dict) -> str:
    if not sinais["sinais"]:
        return "Nenhum sinal de perseguição nos últimos 30 dias. Siga o acompanhamento de rotina."
    titulos = [s["titulo"].lower() for s in sinais["sinais"]]
    lista = titulos[0] if len(titulos) == 1 else ", ".join(titulos[:-1]) + " e " + titulos[-1]
    texto = f"{sinais['contagem_30d']} aproximações em 30 dias, com {lista}."
    if sinais["nivel"] == "atencao":
        texto += " O padrão merece avaliação da equipe e, se for o caso, uma visita antecipada."
    if sinais["imparcial"]["protegida_entrou"]:
        texto += f" Em {sinais['imparcial']['protegida_entrou']} delas, foi a protegida quem entrou no raio."
    return texto


def _chamar_claude(conteudo: str) -> str:
    import anthropic  # import tardio: sem a biblioteca, cai no resumo automático

    cliente = anthropic.Anthropic(timeout=TIMEOUT_S, max_retries=0)
    resposta = cliente.beta.messages.create(
        model=MODELO,
        max_tokens=1024,
        betas=["server-side-fallback-2026-07-01"],
        fallbacks="default",
        output_config={"effort": "low"},
        system=SISTEMA,
        messages=[{"role": "user", "content": conteudo}],
    )
    if resposta.stop_reason != "end_turn":
        raise RuntimeError(f"resposta incompleta: {resposta.stop_reason}")
    texto = "".join(b.text for b in resposta.content if b.type == "text").strip()
    if not texto:
        raise RuntimeError("resposta vazia")
    return texto


def resumir(sinais: dict) -> dict:
    if not os.environ.get("ANTHROPIC_API_KEY"):
        return {"texto": resumo_automatico(sinais), "origem": "automatico"}
    conteudo = json.dumps(_agregado(sinais), ensure_ascii=False, sort_keys=True)
    chave = hashlib.sha256(conteudo.encode()).hexdigest()
    if chave not in _cache:
        try:
            _cache[chave] = _chamar_claude(conteudo)
        except Exception as erro:  # noqa: BLE001 — qualquer falha da IA não pode derrubar a tela do caso
            log.warning("resumo por IA indisponível (%s); usando o automático", type(erro).__name__)
            return {"texto": resumo_automatico(sinais), "origem": "automatico"}
    return {"texto": _cache[chave], "origem": "ia"}
