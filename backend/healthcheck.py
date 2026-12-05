"""Healthcheck do contêiner: chama /api/saude com o Host permitido e o cabeçalho de HTTPS do proxy."""
import os
import sys
import urllib.request

host = os.environ.get("ALLOWED_HOSTS", "localhost").split(",")[0]
# Chamada interna ao próprio contêiner (loopback, URL fixa): HTTP é o esperado aqui.
req = urllib.request.Request(  # nosemgrep: python.lang.security.audit.insecure-transport.urllib.insecure-request-object.insecure-request-object"http://127.0.0.1:8000/api/saude", headers={"Host": host, "X-Forwarded-Proto": "https"})
try:
    sys.exit(0 if urllib.request.urlopen(req, timeout=4).status == 200 else 1)  # nosemgrep: python.lang.security.audit.dynamic-urllib-use-detected.dynamic-urllib-use-detected
except Exception:
    sys.exit(1)
