#!/bin/sh
# Falha se o recorte do mapa passar de 15 MB ou se faltar fonte.
set -e
cd "$(dirname "$0")/.."
[ -d public/mapa/tiles/15 ] || { echo "faltam os tiles (rode node scripts/extrair-mapa.mjs)"; exit 1; }
kb=$(du -sk public/mapa | cut -f1)
[ "$kb" -le 15360 ] || { echo "mapa com ${kb} KB (> 15 MB)"; exit 1; }
for f in "Noto Sans Regular" "Noto Sans Medium" "Noto Sans Italic"; do
  [ -s "public/mapa/fontes/$f/0-255.pbf" ] || { echo "falta fonte $f"; exit 1; }
done
echo "mapa ok: ${kb} KB"
