import hashlib
import hmac
import json


def canonico(lote: dict) -> bytes:
    return json.dumps(lote, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode()


def assinar(chave: str, lote: dict) -> str:
    return hmac.new(chave.encode(), canonico(lote), hashlib.sha256).hexdigest()


def assinatura_valida(chave: str, lote: dict, assinatura: str) -> bool:
    return hmac.compare_digest(assinar(chave, lote), assinatura or "")
