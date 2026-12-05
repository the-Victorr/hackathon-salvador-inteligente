// Extrai do build público do Protomaps (OpenStreetMap, ODbL) só os tiles do recorte de Salvador
// e salva em public/mapa/tiles/{z}/{x}/{y}.mvt, mais as fontes do mapa. Só dados; nenhum programa é baixado.
// Uso: node scripts/extrair-mapa.mjs [AAAAMMDD]
import { mkdir, writeFile } from "node:fs/promises";
import { PMTiles } from "pmtiles";

const BBOX = { oeste: -38.54, sul: -13.02, leste: -38.30, norte: -12.86 };
const ZOOMS = [12, 13, 14, 15];
const FONTES = ["Noto Sans Regular", "Noto Sans Medium", "Noto Sans Italic"];
const FAIXAS = ["0-255", "256-511", "8192-8447"];
const data = process.argv[2] ?? new Date(Date.now() - 86400000).toISOString().slice(0, 10).replaceAll("-", "");

const lon2x = (lon, z) => Math.floor(((lon + 180) / 360) * 2 ** z);
const lat2y = (lat, z) => {
  const r = (lat * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z);
};

const arquivo = new PMTiles(`https://build.protomaps.com/${data}.pmtiles`);
let total = 0;
let bytes = 0;
for (const z of ZOOMS) {
  for (let x = lon2x(BBOX.oeste, z); x <= lon2x(BBOX.leste, z); x++) {
    for (let y = lat2y(BBOX.norte, z); y <= lat2y(BBOX.sul, z); y++) {
      const t = await arquivo.getZxy(z, x, y);
      if (!t) continue;
      await mkdir(`public/mapa/tiles/${z}/${x}`, { recursive: true });
      await writeFile(`public/mapa/tiles/${z}/${x}/${y}.mvt`, Buffer.from(t.data));
      total += 1;
      bytes += t.data.byteLength;
    }
  }
}
for (const fonte of FONTES) {
  await mkdir(`public/mapa/fontes/${fonte}`, { recursive: true });
  for (const faixa of FAIXAS) {
    const r = await fetch(`https://protomaps.github.io/basemaps-assets/fonts/${encodeURIComponent(fonte)}/${faixa}.pbf`);
    if (!r.ok) throw new Error(`fonte ${fonte} ${faixa}: HTTP ${r.status}`);
    await writeFile(`public/mapa/fontes/${fonte}/${faixa}.pbf`, Buffer.from(await r.arrayBuffer()));
  }
}
await writeFile(
  "public/mapa/LICENCA.md",
  `# Dados do mapa\n\nTiles: © colaboradores do OpenStreetMap, licença ODbL (https://www.openstreetmap.org/copyright), via build Protomaps ${data}.\nFontes: Noto Sans (SIL Open Font License), via protomaps/basemaps-assets.\n`,
);
console.log(`${total} tiles, ${(bytes / 1048576).toFixed(1)} MB, build ${data}`);
