import { layers, namedFlavor } from "@protomaps/basemaps";
import { Map as MapaGL, setWorkerUrl } from "maplibre-gl";
import urlWorker from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef } from "react";

// O maplibre 6 desenha num worker separado; a compilação precisa saber onde ele fica.
setWorkerUrl(urlWorker);

function circulo(lat: number, lon: number, raio_m: number, passos = 64) {
  const coords: [number, number][] = [];
  for (let i = 0; i <= passos; i++) {
    const ang = (i / passos) * 2 * Math.PI;
    const dLat = (raio_m / 111_320) * Math.cos(ang);
    const dLon = (raio_m / (111_320 * Math.cos((lat * Math.PI) / 180))) * Math.sin(ang);
    coords.push([lon + dLon, lat + dLat]);
  }
  return { type: "Feature" as const, properties: {}, geometry: { type: "Polygon" as const, coordinates: [coords] } };
}

/** Mapa do centro de reabilitação: marca o ponto do encontro e o raio em que o check-in vale. */
export default function MapaReabilitacao({ lat, lon, raio_m }: { lat: number; lon: number; raio_m: number }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!el.current) return;
    const origem = window.location.origin;
    const mapa = new MapaGL({
      container: el.current,
      center: [lon, lat],
      zoom: 14.5,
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
      mapa.addSource("raio", { type: "geojson", data: circulo(lat, lon, raio_m) });
      mapa.addLayer({ id: "raio-preench", type: "fill", source: "raio", paint: { "fill-color": "#1f4e5f", "fill-opacity": 0.14 } });
      mapa.addLayer({ id: "raio-borda", type: "line", source: "raio", paint: { "line-color": "#1f4e5f", "line-width": 2 } });
      mapa.addSource("ponto", { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [lon, lat] } } });
      mapa.addLayer({ id: "ponto", type: "circle", source: "ponto", paint: { "circle-radius": 7, "circle-color": "#1f4e5f", "circle-stroke-color": "#fff", "circle-stroke-width": 2 } });
    });
    return () => mapa.remove();
  }, [lat, lon, raio_m]);
  return <div ref={el} className="mapa" role="img" aria-label="Local do encontro de reeducação" />;
}
