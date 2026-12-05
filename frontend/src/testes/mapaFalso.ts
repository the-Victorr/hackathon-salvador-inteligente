import { vi } from "vitest";

/** maplibre não roda no jsdom (sem WebGL): os testes usam este falso. */
export const contadorMapa: { importacoes: number; mapas: number; ultimasOpcoes?: Record<string, unknown> } = { importacoes: 0, mapas: 0 };

export function moduloMapaFalso() {
  contadorMapa.importacoes += 1;
  class MapFalso {
    constructor(opcoes: Record<string, unknown>) {
      contadorMapa.mapas += 1;
      contadorMapa.ultimasOpcoes = opcoes;
    }
    on(_e: string, f: () => void) {
      f();
    }
    addSource() {}
    addLayer() {}
    getSource() {
      return { setData: vi.fn() };
    }
    fitBounds() {}
    flyTo() {}
    remove() {}
    addControl() {}
  }
  class Controle {}
  return { Map: MapFalso, setWorkerUrl: vi.fn(), addProtocol: vi.fn(), NavigationControl: Controle, AttributionControl: Controle };
}
