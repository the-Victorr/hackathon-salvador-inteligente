import { screen } from "@testing-library/react";
import { WSFalso } from "../../testes/fetchFalso";
import { montarPainel } from "../../testes/painelFalso";

vi.mock("maplibre-gl", async () => (await import("../../testes/mapaFalso")).moduloMapaFalso());

beforeEach(() => {
  WSFalso.instancias = [];
  vi.stubGlobal("WebSocket", WSFalso);
});

const indicadores = { assistidas_ativas: 40, visitas_realizadas_30d: 120, eventos_por_tipo: { visita: 120, relato: 12 }, tempo_ate_providencia_min: 12 };
// 4 casos: 1 alta, 1 média, 2 baixa → 25% em prioridade alta.
const casos = [
  { id: 1, prioridade: "alta" },
  { id: 2, prioridade: "media" },
  { id: 3, prioridade: "baixa" },
  { id: 4, prioridade: "baixa" },
];

it("indicadores mostra o medidor de risco derivado da prioridade das assistidas", async () => {
  montarPainel("/painel/indicadores", { "/api/painel/indicadores": indicadores, "/api/painel/casos": casos });
  expect(await screen.findByText("Distribuição de risco")).toBeInTheDocument();
  expect(screen.getByText("25%")).toBeInTheDocument();
  expect(screen.getByText("em prioridade alta")).toBeInTheDocument();
  expect(screen.getByText("Derivado da prioridade das 4 assistidas ativas.")).toBeInTheDocument();
  expect(screen.getByText("Registros por tipo")).toBeInTheDocument();
  expect(screen.getByText("Visitas: 120")).toBeInTheDocument();
  expect(screen.getByText("Assistidas ativas")).toBeInTheDocument();
});

it("indicadores sem assistidas não quebra o medidor", async () => {
  montarPainel("/painel/indicadores", {
    "/api/painel/indicadores": { ...indicadores, eventos_por_tipo: {} },
    "/api/painel/casos": [],
  });
  expect(await screen.findByText("0%")).toBeInTheDocument();
  expect(screen.getByText("Sem assistidas ativas para calcular.")).toBeInTheDocument();
});
