import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Rotas } from "../App";
import { fetchFalso, WSFalso } from "../testes/fetchFalso";
import { contadorMapa } from "../testes/mapaFalso";

vi.mock("maplibre-gl", async () => (await import("../testes/mapaFalso")).moduloMapaFalso());

const eu = (papel: string) => ({ nome: "X", papel, apresentador: false, rotulo_identidade: `Você é: X`, precisa_otp: false });

beforeEach(() => {
  WSFalso.instancias = [];
  vi.stubGlobal("WebSocket", WSFalso);
});

it("1) a área da submetida não carrega o código do mapa", async () => {
  fetchFalso({ "/api/eu": eu("submetida"), "/api/submetida/obrigacoes": { numero: "0012", vara: "v", raio_m: 300, obrigacoes: ["a"] } });
  render(
    <MemoryRouter initialEntries={["/submetida"]}>
      <Rotas />
    </MemoryRouter>,
  );
  await screen.findByText("Minhas obrigações");
  expect(contadorMapa.importacoes).toBe(0);
});

it("1b) a área da guarnição não carrega o código do mapa", async () => {
  fetchFalso({
    "/api/eu": eu("guarnicao"),
    "/api/guarnicao/agenda": { guarnicao: { nome: "Guarnição Lilás 1", viatura: "9.4512", integrantes: "Sd. Exemplo" }, feitas: 0, total: 0, visitas: [] },
  });
  render(
    <MemoryRouter initialEntries={["/guarnicao"]}>
      <Rotas />
    </MemoryRouter>,
  );
  await screen.findByText("Visitas de hoje");
  expect(contadorMapa.importacoes).toBe(0);
});

it("2) o painel carrega (prova de que o contador funciona)", async () => {
  fetchFalso({
    "/api/eu": eu("painel"),
    "/api/painel/hoje": { visitas_planejadas: 0, visitas_feitas: 0, rota: [], eventos_tecnicos: 0, relatos: 0, emergencias_abertas: [] },
  });
  render(
    <MemoryRouter initialEntries={["/painel"]}>
      <Rotas />
    </MemoryRouter>,
  );
  await screen.findByText(/Visitas de hoje/);
  expect(contadorMapa.importacoes).toBeGreaterThan(0);
});
