import { render } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { contadorMapa } from "../../testes/mapaFalso";
import MapaEvento from "./MapaEvento";

vi.mock("maplibre-gl", async () => (await import("../../testes/mapaFalso")).moduloMapaFalso());

const rota: [number, number][] = [[-12.9613, -38.4354], [-12.9523, -38.4414], [-12.9923, -38.4514], [-12.9785, -38.4555]];

test("sem evento, o mapa abre enquadrando a rota inteira da guarnição", () => {
  render(<MapaEvento rota={rota} />);
  expect(contadorMapa.ultimasOpcoes?.bounds).toEqual([[-38.4555, -12.9923], [-38.4354, -12.9523]]);
  expect(contadorMapa.ultimasOpcoes?.center).toBeUndefined();
});

test("com evento, o mapa centra na área aproximada, não na rota", () => {
  render(<MapaEvento area={{ lat: -12.9783, lon: -38.4554, raio_m: 150 }} rota={rota} />);
  expect(contadorMapa.ultimasOpcoes?.center).toEqual([-38.4554, -12.9783]);
  expect(contadorMapa.ultimasOpcoes?.bounds).toBeUndefined();
});
