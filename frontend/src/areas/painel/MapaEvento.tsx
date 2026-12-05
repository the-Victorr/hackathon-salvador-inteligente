import { layers, namedFlavor } from "@protomaps/basemaps";
import { Map as MapaGL, setWorkerUrl } from "maplibre-gl";
import urlWorker from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef } from "react";

// O maplibre 6 desenha num worker separado; a compilação precisa saber onde ele fica.
setWorkerUrl(urlWorker);

type Area = { lat: number; lon: number; raio_m: number };
const CENTRO_SALVADOR: [number, number] = [-38.4475, -12.9723];

function circulo({ lat, lon, raio_m }: Area, passos = 64) {
  const coords: [number, number][] = [];
  for (let i = 0; i <= passos; i++) {
    const ang = (i / passos) * 2 * Math.PI;
    const dLat = (raio_m / 111_320) * Math.cos(ang);
    const dLon = (raio_m / (111_320 * Math.cos((lat * Math.PI) / 180))) * Math.sin(ang);
    coords.push([lon + dLon, lat + dLat]);
  }
  return { type: "Feature" as const, properties: {}, geometry: { type: "Polygon" as const, coordinates: [coords] } };
}

/** Evento: centra na área aproximada. Sem evento: enquadra a rota inteira da guarnição (ou a cidade, sem rota). */
function enquadramento(area?: Area | null, rota?: [number, number][]) {
  if (area) return { center: [area.lon, area.lat] as [number, number], zoom: 15 };
  if (rota && rota.length > 1) {
    const lats = rota.map(([la]) => la);
    const lons = rota.map(([, lo]) => lo);
    const bounds: [[number, number], [number, number]] = [[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]];
    return { bounds, fitBoundsOptions: { padding: 24 } };
  }
  return { center: CENTRO_SALVADOR, zoom: 12.5 };
}

/** Mapa do painel: só a área aproximada do evento (círculo) e a rota da guarnição. Nunca trajeto de pessoas. */
export default function MapaEvento({ area, rota }: { area?: Area | null; rota?: [number, number][] }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!el.current) return;
    const origem = window.location.origin;
    const mapa = new MapaGL({
      container: el.current,
      ...enquadramento(area, rota),
      minZoom: 12,
      maxZoom: 17,
      attributionControl: false,
      style: {
        version: 8,
        glyphs: `${origem}/mapa/fontes/{fontstack}/{range}.pbf`,
        sources: { protomaps: { type: "vector", tiles: [`${origem}/mapa/tiles/{z}/{x}/{y}.mvt`], minzoom: 12, maxzoom: 15 } },
        layers: layers("protomaps", namedFlavor("light"), { lang: "pt" }),
      },
    });
    mapa.on("load", () => {
      if (rota && rota.length > 1) {
        mapa.addSource("rota", { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: rota.map(([la, lo]) => [lo, la]) } } });
        mapa.addLayer({ id: "rota", type: "line", source: "rota", paint: { "line-color": "#1f4e5f", "line-width": 4, "line-dasharray": [2, 1] } });
      }
      if (area) {
        mapa.addSource("area", { type: "geojson", data: circulo(area) });
        mapa.addLayer({ id: "area-preench", type: "fill", source: "area", paint: { "fill-color": "#6b4ea0", "fill-opacity": 0.2 } });
        mapa.addLayer({ id: "area-borda", type: "line", source: "area", paint: { "line-color": "#6b4ea0", "line-width": 2 } });
      }
    });
    return () => mapa.remove();
  }, [area, rota]);
  return <div ref={el} className="mapa" role="img" aria-label={area ? "Área aproximada do evento" : "Rota da guarnição"} />;
}
