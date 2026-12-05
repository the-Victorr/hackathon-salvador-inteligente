import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { fetchFalso, WSFalso } from "../../testes/fetchFalso";
import RotasArea from "./rotas";

vi.mock("maplibre-gl", async () => (await import("../../testes/mapaFalso")).moduloMapaFalso());

const TEXTO = "Você pode estar perto de uma área restrita pela medida. Afaste-se.";
const eu = { nome: "Carlos", papel: "submetida", apresentador: false, rotulo_identidade: "Você é: Carlos, pessoa submetida à medida (fictício)", precisa_otp: false };
let chamadas: ReturnType<typeof fetchFalso>;

function montar(rota = "/submetida", extra: Record<string, unknown> = {}) {
  chamadas = fetchFalso({
    "/api/eu": eu,
    "/api/csrf": { ok: true },
    "/api/submetida/obrigacoes": {
      numero: "0012", vara: "1ª Vara Fictícia", raio_m: 300,
      obrigacoes: ["Manter afastamento mínimo de 300 metros da pessoa protegida (valor de exemplo).", "Não fazer contato por nenhum meio."],
    },
    "/api/submetida/avisos": [{ data: "2026-11-17" }, { data: "2026-11-03" }],
    "/api/submetida/estado": { aviso: null },
    "POST /api/submetida/relatos": { id: 1, texto: "x" },
    ...extra,
  });
  return render(
    <MemoryRouter initialEntries={[rota]}>
      <Routes>
        <Route path="/submetida/*" element={<RotasArea />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  WSFalso.instancias = [];
  vi.stubGlobal("WebSocket", WSFalso);
});

const SEM_DISTANCIA = /\d+\s?(m|km)\b/;

it("obrigações em linguagem clara", async () => {
  montar();
  expect(await screen.findByText(/Não fazer contato/)).toBeInTheDocument();
});

it("aviso mostra exatamente o texto recebido, sem distância nem mapa", async () => {
  const { container } = montar();
  await screen.findByText(/Não fazer contato/);
  act(() => WSFalso.ultimo().abrir());
  act(() => WSFalso.ultimo().mensagem({ tipo: "aviso_afastamento", texto: TEXTO }));
  expect(await screen.findByText(TEXTO)).toBeInTheDocument();
  expect(container.textContent).not.toMatch(SEM_DISTANCIA);
  expect(container.querySelector("canvas, .maplibregl-map")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Entendi" }));
  expect(await screen.findByText(/Não fazer contato/)).toBeInTheDocument();
});

it("ao reconectar com aviso recente, mostra o aviso de novo", async () => {
  montar("/submetida", { "/api/submetida/estado": { aviso: { tipo: "aviso_afastamento", texto: TEXTO } } });
  await screen.findByText(/Não fazer contato/);
  act(() => WSFalso.ultimo().abrir());
  act(() => WSFalso.ultimo().close());
  await act(async () => {
    await new Promise((r) => setTimeout(r, 1100));
  });
  act(() => WSFalso.ultimo().abrir());
  expect(await screen.findByText(TEXTO)).toBeInTheDocument();
});

it("histórico só com datas", async () => {
  const { container } = montar("/submetida/historico");
  expect(await screen.findByText("17/11/2026")).toBeInTheDocument();
  expect(screen.getByText("03/11/2026")).toBeInTheDocument();
  expect(container.querySelector("main")!.textContent).not.toMatch(/\d{1,2}:\d{2}/);
});

it("relato leva o selo de que não serve como prova", async () => {
  montar("/submetida/relato");
  expect(await screen.findByText("relato da pessoa submetida — não serve como prova")).toBeInTheDocument();
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "passei pelo shopping" } });
  fireEvent.click(screen.getByRole("button", { name: "Registrar relato" }));
  await waitFor(() => expect(chamadas.find((c) => c.url === "/api/submetida/relatos")?.corpo).toEqual({ texto: "passei pelo shopping" }));
  expect(await screen.findByText("Relato registrado.")).toBeInTheDocument();
});

it.each(["/submetida", "/submetida/historico", "/submetida/relato"])("%s sem distância, sem hora e sem sair", async (rota) => {
  const { container } = montar(rota);
  await screen.findByText("Você é: Carlos, pessoa submetida à medida (fictício)");
  await act(async () => {
    await new Promise((r) => setTimeout(r, 50));
  });
  expect(container.textContent).not.toMatch(SEM_DISTANCIA);
  expect(screen.queryByRole("button", { name: /sair/i })).not.toBeInTheDocument();
});

it("mensagem reiniciar volta às obrigações", async () => {
  montar("/submetida/historico");
  await screen.findByText("17/11/2026");
  act(() => WSFalso.ultimo().abrir());
  act(() => WSFalso.ultimo().mensagem({ tipo: "reiniciar" }));
  expect(await screen.findByText(/Não fazer contato/)).toBeInTheDocument();
});

const reeducacao = {
  realizados: 3, previstos_ate_hoje: 4, total: 8, adesao_pct: 75,
  proximo: { inicio: "2099-12-09T18:00:00-03:00", tema: "Paternidade e cuidado", local: "Grupo reflexivo · Centro de referência (fictício)" },
  encontros: [
    { id: 1, inicio: "2026-11-11T18:00:00-03:00", tema: "Acolhida e combinados do grupo", local: "x", presenca: "presente" },
    { id: 2, inicio: "2026-11-18T18:00:00-03:00", tema: "Ciúme, controle e liberdade", local: "x", presenca: "ausente" },
  ],
};

it("aba Reeducação mostra o progresso e o próximo encontro, sem dado de lugar dela", async () => {
  montar("/submetida/reeducacao", { "/api/submetida/reeducacao": reeducacao });
  expect(await screen.findByText("3 de 4 encontros")).toBeInTheDocument();
  expect(screen.getAllByText("Paternidade e cuidado").length).toBeGreaterThan(0);
  expect(screen.getByText("faltou")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Reeducação" })).toBeInTheDocument();
  expect(document.body.textContent).not.toMatch(SEM_DISTANCIA);
});

it("sem janela aberta, reeducação não mostra botão de registrar presença", async () => {
  montar("/submetida/reeducacao", { "/api/submetida/reeducacao": reeducacao });
  await screen.findByText("3 de 4 encontros");
  expect(screen.queryByRole("button", { name: /registrar presença/i })).not.toBeInTheDocument();
});

const reeducacaoAberto = {
  realizados: 3, previstos_ate_hoje: 4, total: 8, adesao_pct: 75, proximo: null,
  encontros: [{ id: 7, inicio: "2026-11-18T18:00:00-03:00", tema: "Encontro de hoje", local: "Centro (fictício)", presenca: "pendente", ponto_lat: -12.985, ponto_lon: -38.48, checkin_aberto: true }],
};
const reeducacaoConfirmado = { ...reeducacaoAberto, encontros: [{ ...reeducacaoAberto.encontros[0], presenca: "presente", checkin_aberto: false }] };

it("check-in bate o ponto com selfie e localização e confirma a presença", async () => {
  const track = { stop: vi.fn() };
  const getUserMedia = vi.fn().mockResolvedValue({ getTracks: () => [track] });
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia } });
  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: { getCurrentPosition: (ok: (p: { coords: { latitude: number; longitude: number } }) => void) => ok({ coords: { latitude: -12.985, longitude: -38.48 } }) },
  });
  montar("/submetida/reeducacao", {
    "/api/submetida/reeducacao": reeducacaoAberto,
    "POST /api/submetida/reeducacao/7/checkin": reeducacaoConfirmado,
  });
  fireEvent.click(await screen.findByRole("button", { name: "Registrar presença" }));
  fireEvent.click(await screen.findByRole("button", { name: "Bater ponto agora" }));
  expect(await screen.findByText(/Presença confirmada/)).toBeInTheDocument();
  const chamada = chamadas.find((c) => c.url.endsWith("/reeducacao/7/checkin"));
  expect(chamada?.corpo).toMatchObject({ lat: -12.985, lon: -38.48 });
  expect(getUserMedia).toHaveBeenCalled();
});
