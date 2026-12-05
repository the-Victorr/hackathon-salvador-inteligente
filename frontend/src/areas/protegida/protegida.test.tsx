import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { fetchFalso, WSFalso } from "../../testes/fetchFalso";
import RotasArea from "./rotas";

const eu = { nome: "Ana", papel: "protegida", apresentador: false, rotulo_identidade: "Você é: Ana, protegida (fictícia)", precisa_otp: false };
let chamadas: ReturnType<typeof fetchFalso>;

function montar(rota = "/protegida", extra: Record<string, unknown> = {}) {
  chamadas = fetchFalso({
    "/api/eu": eu,
    "/api/csrf": { ok: true },
    "/api/protegida/minha-medida": { numero: "0012", vara: "1ª Vara Fictícia", raio_m: 300, situacao: "ativa" },
    "/api/protegida/relatos": [],
    "/api/protegida/estado": { aviso_pendente: null },
    "POST /api/protegida/avisos/7/resposta": { id: 7, ocorrido_em: "2026-11-17T14:00:00Z", confianca: "normal", resposta: "segura" },
    "POST /api/protegida/emergencia": { id: 9, mensagem: "Pedido enviado (simulação)" },
    ...extra,
  });
  return render(
    <MemoryRouter initialEntries={[rota]}>
      <Routes>
        <Route path="/protegida/*" element={<RotasArea />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  WSFalso.instancias = [];
  vi.stubGlobal("WebSocket", WSFalso);
});

it("início mostra a medida e o atalho de ajuda", async () => {
  montar();
  expect(await screen.findByText(/0012/)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /pedir ajuda/i })).toBeInTheDocument();
});

it("aviso ao vivo abre a tela de aviso e 'Estou segura' responde e volta", async () => {
  montar();
  await screen.findByText(/0012/);
  act(() => WSFalso.ultimo().abrir());
  act(() => WSFalso.ultimo().mensagem({ tipo: "aviso_aproximacao", id: 7, confianca: "normal" }));
  expect(await screen.findByText("Atenção")).toBeInTheDocument();
  expect(screen.getByText("Possível aproximação.")).toBeInTheDocument();
  expect(screen.queryByText("Localização imprecisa")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Estou segura" }));
  await waitFor(() => expect(chamadas.find((c) => c.url === "/api/protegida/avisos/7/resposta")?.corpo).toEqual({ resposta: "segura" }));
  expect(await screen.findByText(/0012/)).toBeInTheDocument();
});

it("aviso com baixa confiança mostra localização imprecisa", async () => {
  montar();
  await screen.findByText(/0012/);
  act(() => WSFalso.ultimo().abrir());
  act(() => WSFalso.ultimo().mensagem({ tipo: "aviso_aproximacao", id: 7, confianca: "baixa" }));
  expect(await screen.findByText("Localização imprecisa")).toBeInTheDocument();
});

it("emergência só dispara depois de segurar 3 s", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  montar("/protegida/emergencia");
  const botao = await screen.findByRole("button", { name: /segure para pedir ajuda/i });
  await waitFor(() => expect(WSFalso.ultimo()).toBeDefined());
  act(() => WSFalso.ultimo().abrir());
  fireEvent.pointerDown(botao);
  act(() => vi.advanceTimersByTime(2900));
  expect(chamadas.some((c) => c.url === "/api/protegida/emergencia")).toBe(false);
  act(() => vi.advanceTimersByTime(100));
  expect(await screen.findByText("Pedido enviado (simulação)")).toBeInTheDocument();
  expect(chamadas.filter((c) => c.url === "/api/protegida/emergencia")).toHaveLength(1);
  vi.useRealTimers();
});

it("sem internet, a emergência fica na fila e sai ao reconectar", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  montar("/protegida/emergencia");
  const botao = await screen.findByRole("button", { name: /segure para pedir ajuda/i });
  fireEvent.pointerDown(botao);
  act(() => vi.advanceTimersByTime(3000));
  expect(await screen.findByText("Sem internet: seu pedido será enviado quando voltar")).toBeInTheDocument();
  expect(chamadas.some((c) => c.url === "/api/protegida/emergencia")).toBe(false);
  act(() => WSFalso.ultimo().abrir());
  expect(await screen.findByText("Pedido enviado (simulação)")).toBeInTheDocument();
  vi.useRealTimers();
});

it("190 e 180 aparecem desativados com a nota", async () => {
  montar("/protegida/emergencia");
  expect(await screen.findByRole("button", { name: /190/ })).toBeDisabled();
  expect(screen.getByRole("button", { name: /180/ })).toBeDisabled();
  expect(screen.getAllByText("na demo não liga").length).toBeGreaterThan(0);
});

it("ao reconectar com aviso pendente, volta para o aviso", async () => {
  montar("/protegida", { "/api/protegida/estado": { aviso_pendente: { id: 7, confianca: "normal" } } });
  await screen.findByText(/0012/);
  act(() => WSFalso.ultimo().abrir());
  act(() => WSFalso.ultimo().close());
  await act(async () => {
    await new Promise((r) => setTimeout(r, 1100));
  });
  act(() => WSFalso.ultimo().abrir());
  expect(await screen.findByText("Atenção")).toBeInTheDocument();
});

it("mensagem reiniciar volta ao início", async () => {
  montar("/protegida/relatos");
  await screen.findByRole("heading", { name: "Meus relatos" });
  act(() => WSFalso.ultimo().abrir());
  act(() => WSFalso.ultimo().mensagem({ tipo: "reiniciar" }));
  expect(await screen.findByText(/0012/)).toBeInTheDocument();
});

it("relato registrado com o selo", async () => {
  montar("/protegida/relatos", {
    "/api/protegida/relatos": [{ id: 1, texto: "Vi ele de longe", origem: "protegida", registrado_em: "2026-11-17T14:00:00Z" }],
    "POST /api/protegida/relatos": { id: 2, texto: "novo", origem: "protegida", registrado_em: "2026-11-17T14:05:00Z" },
  });
  expect(await screen.findByText("Vi ele de longe")).toBeInTheDocument();
  expect(screen.getAllByText("relato da usuária").length).toBeGreaterThan(0);
});

it.each(["/protegida", "/protegida/relatos", "/protegida/orientacoes", "/protegida/emergencia"])("%s não tem botão de sair", async (rota) => {
  montar(rota);
  await screen.findByText("Você é: Ana, protegida (fictícia)");
  expect(screen.queryByRole("button", { name: /sair/i })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: /sair/i })).not.toBeInTheDocument();
});

it("celular com fonte base de 18 px e alvos de 48 px", () => {
  const css = readFileSync("src/estilos.css", "utf8");
  expect(css).toMatch(/\.area-celular\s*\{[^}]*font-size:\s*18px/);
  expect(css).toMatch(/\.area-celular (button|\.botao)[^{]*\{[^}]*min-height:\s*48px/);
});

it("falha no envio não entra em laço: tenta de novo só depois de 3 s", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  montar("/protegida/emergencia", { "POST /api/protegida/emergencia": new Response("{}", { status: 500 }) });
  const botao = await screen.findByRole("button", { name: /segure para pedir ajuda/i });
  act(() => WSFalso.ultimo().abrir());
  fireEvent.pointerDown(botao);
  act(() => vi.advanceTimersByTime(3000));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1000);
  });
  expect(chamadas.filter((c) => c.url === "/api/protegida/emergencia").length).toBe(1);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(3000);
  });
  expect(chamadas.filter((c) => c.url === "/api/protegida/emergencia").length).toBe(2);
  vi.useRealTimers();
});

it("se a resposta ao aviso falhar, avisa e continua no aviso", async () => {
  montar("/protegida", { "POST /api/protegida/avisos/7/resposta": new Response("{}", { status: 500 }) });
  await screen.findByText(/0012/);
  act(() => WSFalso.ultimo().abrir());
  act(() => WSFalso.ultimo().mensagem({ tipo: "aviso_aproximacao", id: 7, confianca: "normal" }));
  fireEvent.click(await screen.findByRole("button", { name: "Estou segura" }));
  expect(await screen.findByText("Não foi possível enviar sua resposta. Tente de novo.")).toBeInTheDocument();
  expect(screen.getByText("Atenção")).toBeInTheDocument();
});
