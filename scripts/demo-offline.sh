#!/bin/sh
# Sobe a demo inteira no notebook, sem internet. Os celulares precisam estar na mesma rede Wi-Fi.
set -e
cd "$(dirname "$0")/.."
IP=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || echo "")
[ -n "$IP" ] || { echo "Sem IP na rede local. Conecte o notebook ao Wi-Fi (roteador de bolso ou hotspot)."; exit 1; }
[ -f .env ] || { echo "Falta o .env (copie de .env.example e preencha)."; exit 1; }
export OFFLINE_HOSTS="localhost,127.0.0.1,$IP"
export OFFLINE_ORIGENS="http://localhost,http://$IP"
docker compose -f docker-compose.offline.yml up -d --build
echo ""
echo "Pronto. Nos celulares, abra:  http://$IP"
echo "No notebook (painel):         http://$IP/painel"
