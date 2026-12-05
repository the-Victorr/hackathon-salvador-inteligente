import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { fetchFalso, WSFalso } from "../../testes/fetchFalso";
import RotasArea from "./rotas";

vi.mock("maplibre-gl", async () => (await import("../../testes/mapaFalso")).moduloMapaFalso());

const eu = (apresentador: boolean) => ({ nome: "Agente", papel: "painel", apresentador, rotulo_identidade: "Você é: Agente, agente da equipe de acompanhamento (fictício)", precisa_otp: false });
const tecnico = { id: 5, tipo: "evento_tecnico", rotulo: "Evento técnico", ocorrido_em: "2026-11-17T14:00:00-03:00", recebido_em: "2026-11-17T14:00:30-03:00", texto: "Possível aproximação", origem_relato: null, confianca: "normal", retroativo: false, relogio_suspeito: false, area: { lat: -12.896, lon: -38.329, raio_m: 150 }, avaliacao: "pendente", resposta_protegida: null, autor: null };
const caso = { id: 12, numero: "0012", vara: "1ª Vara Fictícia", raio_m: 300, prioridade: "media", protegida: { nome: "Ana", bairro: "Itinga" }, submetida: { nome: "Carlos", bairro: "Portão" }, recorrencia: false, aparelhos: [{ papel: "protegida", ultimo_contato: new Date().toISOString(), indisponivel: false }, { papel: "submetida", ultimo_contato: null, indisponivel: true }] };
const hoje = (emergencias: unknown[] = []) => ({ visitas_planejadas: 11, visitas_feitas: 6, rota: [[-12.87, -38.31], [-12.88, -38.32]], eventos_tecnicos: 1, relatos: 0, emergencias_abertas: emergencias });

let chamadas: ReturnType<typeof fetchFalso>;
function montar(rota: string, apresentador = true, extra: Record<string, unknown> = {}) {
  chamadas = fetchFalso({
    "/api/eu": eu(apresentador),
    "/api/csrf": { ok: true },
    "/api/painel/hoje": hoje(),
    "/api/painel/casos": [{ id: 12, numero: "0012", vara: "1ª Vara Fictícia", prioridade: "media", bairro: "Itinga", nome_protegida: "Ana", evento_novo: true, recorrencia: true }],
    "/api/painel/casos/12": caso,
    "/api/painel/casos/12/linha-do-tempo": [tecnico],
    "/api/painel/auditoria": [{ usuario: "agente", acao: "abrir_caso", em: "2026-11-17T14:01:00-03:00" }],
    "/api/painel/indicadores": { assistidas_ativas: 48, visitas_realizadas_30d: 90, eventos_por_tipo: { visita: 90 }, tempo_ate_providencia_min: 12 },
    "/api/painel/demo/estado": { cenario: null, velocidade: 1, pausado: false, t_sim: 0, falhas: { protegida: [], submetida: [] } },
    "POST /api/painel/sessao/renovar": { ok: true },
    ...extra,
  });
  return render(
    <MemoryRouter initialEntries={[rota]}>
      <Routes>
        <Route path="/painel/*" element={<RotasArea />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  WSFalso.instancias = [];
  vi.stubGlobal("WebSocket", WSFalso);
});

it("assistidas com selos de evento novo e recorrência", async () => {
  montar("/painel/assistidas");
  expect(await screen.findByText("Ana")).toBeInTheDocument();
  expect(screen.getByText("Evento novo")).toBeInTheDocument();
  expect(screen.getByText("padrão para avaliação da equipe")).toBeInTheDocument();
});

it("evento técnico pendente diz que não é violação confirmada", async () => {
  montar("/painel/casos/12");
  expect(await screen.findByText("não é violação confirmada")).toBeInTheDocument();
  expect(screen.getByText("Evento técnico")).toBeInTheDocument();
});

it("selos de retroativo, baixa confiança e relógio suspeito", async () => {
  montar("/painel/casos/12", true, { "/api/painel/casos/12/linha-do-tempo": [{ ...tecnico, retroativo: true, confianca: "baixa", relogio_suspeito: true }] });
  expect(await screen.findByText("Retroativo")).toBeInTheDocument();
  expect(screen.getByText("Baixa confiança")).toBeInTheDocument();
  expect(screen.getByText("Relógio suspeito")).toBeInTheDocument();
});

it("evento pelo websocket aparece sem recarregar", async () => {
  let linha: unknown[] = [];
  montar("/painel/casos/12", true, { "/api/painel/casos/12/linha-do-tempo": () => linha });
  await screen.findByText("0012");
  linha = [{ ...tecnico, id: 9, texto: "Possível aproximação às 14:00, recebida às 14:40; aparelho 40 min sem conexão", retroativo: true }];
  act(() => WSFalso.ultimo().abrir());
  act(() => WSFalso.ultimo().mensagem({ tipo: "evento", id: 9, medida_id: 12, evento_tipo: "evento_tecnico" }));
  expect(await screen.findByText(/aparelho 40 min sem conexão/)).toBeInTheDocument();
});

it("confirmar pede texto e registra a avaliação humana", async () => {
  montar("/painel/casos/12", true, { "POST /api/painel/eventos/5/avaliacao": { ...tecnico, avaliacao: "confirmado" } });
  fireEvent.click(await screen.findByRole("button", { name: "Confirmar" }));
  const enviar = screen.getByRole("button", { name: "Registrar avaliação" });
  expect(enviar).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Motivo da avaliação"), { target: { value: "Verificado com a assistida" } });
  fireEvent.click(enviar);
  await waitFor(() => expect(chamadas.find((c) => c.url === "/api/painel/eventos/5/avaliacao")?.corpo).toEqual({ decisao: "confirmar", texto: "Verificado com a assistida" }));
});

it("aparelho indisponível aparece no caso", async () => {
  montar("/painel/casos/12");
  expect(await screen.findByText("Aparelho indisponível")).toBeInTheDocument();
});

it("emergência aberta fica no topo de Hoje", async () => {
  montar("/painel", true, { "/api/painel/hoje": hoje([{ id: 30, medida_id: 12, numero: "0012", ocorrido_em: "2026-11-17T14:00:00-03:00" }]) });
  const main = await screen.findByRole("main");
  const emerg = await within(main).findByText(/Emergência aberta/);
  const visitas = within(main).getByText(/Visitas de hoje/);
  expect(emerg.compareDocumentPosition(visitas) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it("gaveta do roteiro só para o apresentador", async () => {
  montar("/painel", false);
  await screen.findByText(/Visitas de hoje/);
  fireEvent.keyDown(window, { key: "D", ctrlKey: true, shiftKey: true });
  expect(screen.queryByRole("dialog", { name: "Roteiro da demo" })).not.toBeInTheDocument();
});

it("apresentador abre a gaveta com Ctrl+Shift+D e inicia o cenário", async () => {
  montar("/painel", true, { "POST /api/painel/demo/iniciar": { cenario: "A", velocidade: 20, pausado: false, t_sim: 0, falhas: { protegida: [], submetida: [] } } });
  await screen.findByText(/Visitas de hoje/);
  fireEvent.keyDown(window, { key: "D", ctrlKey: true, shiftKey: true });
  const gaveta = await screen.findByRole("dialog", { name: "Roteiro da demo" });
  fireEvent.click(within(gaveta).getByRole("button", { name: "20×" }));
  fireEvent.click(within(gaveta).getByRole("button", { name: /A · Encontro no shopping/ }));
  await waitFor(() => expect(chamadas.find((c) => c.url === "/api/painel/demo/iniciar")?.corpo).toEqual({ cenario: "A", velocidade: 20 }));
});

it("aviso de sessão aos 14 min e 'Continuar conectado' renova", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  montar("/painel");
  await screen.findByText(/Visitas de hoje/);
  act(() => vi.advanceTimersByTime(830_000));
  expect(screen.queryByText("Sua sessão vai expirar. Continuar conectado?")).not.toBeInTheDocument();
  act(() => vi.advanceTimersByTime(15_000));
  expect(await screen.findByText("Sua sessão vai expirar. Continuar conectado?")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Continuar conectado" }));
  await waitFor(() => expect(chamadas.some((c) => c.url === "/api/painel/sessao/renovar" && c.metodo === "POST")).toBe(true));
  await waitFor(() => expect(screen.queryByText("Sua sessão vai expirar. Continuar conectado?")).not.toBeInTheDocument());
  vi.useRealTimers();
});

it("página do que a demo não faz", async () => {
  montar("/painel/nao-faz");
  expect(await screen.findByText(/Rastreio real de pessoas/)).toBeInTheDocument();
});

it("duplo clique em Registrar avaliação envia uma vez só", async () => {
  let liberar: (v: unknown) => void = () => {};
  montar("/painel/casos/12", true, { "POST /api/painel/eventos/5/avaliacao": () => new Promise((r) => (liberar = r)).then(() => ({ ...tecnico, avaliacao: "confirmado" })) });
  fireEvent.click(await screen.findByRole("button", { name: "Confirmar" }));
  fireEvent.change(screen.getByLabelText("Motivo da avaliação"), { target: { value: "ok" } });
  const enviar = screen.getByRole("button", { name: "Registrar avaliação" });
  fireEvent.click(enviar);
  fireEvent.click(enviar);
  await waitFor(() => expect(enviar).toBeDisabled());
  liberar(null);
  expect(chamadas.filter((c) => c.url === "/api/painel/eventos/5/avaliacao")).toHaveLength(1);
});

it("registro imparcial mostra quem entrou no raio e quem se afastou", async () => {
  montar("/painel/casos/12", true, {
    "/api/painel/casos/12/linha-do-tempo": [{ ...tecnico, quem_aproximou: "submetida", quem_afastou: "submetida", encerrado_em: "2026-11-17T14:06:00-03:00" }],
  });
  expect(await screen.findByText("Quem entrou no raio: a pessoa submetida")).toBeInTheDocument();
  expect(screen.getByText("Separaram-se 6 min depois · quem se afastou: a pessoa submetida")).toBeInTheDocument();
});

const sinais = {
  nivel: "atencao", contagem_30d: 5, aviso: "Sinais para avaliação da equipe. Não é conclusão.",
  sinais: [
    { chave: "reiteracao", titulo: "Aproximações repetidas", detalhe: "5 aproximações em 30 dias", datas: ["2026-11-15T13:00:00-03:00"] },
    { chave: "mesma_area", titulo: "Mesma área", detalhe: "5 aproximações a até 300 m umas das outras", datas: [] },
  ],
  imparcial: { submetida_entrou: 5, protegida_entrou: 0, afastou_apos_aviso: 4 },
  resumo: { texto: "Padrão de aproximações repetidas na mesma área.", origem: "automatico" },
};

it("card de sinais mostra nível, sinais, resumo e o aviso fixo", async () => {
  montar("/painel/casos/12", true, { "/api/painel/casos/12/sinais": sinais });
  expect(await screen.findByText("Aproximações repetidas")).toBeInTheDocument();
  expect(screen.getByText("Atenção")).toBeInTheDocument();
  expect(screen.getByText("Resumo automático")).toBeInTheDocument();
  expect(screen.getByText("Sinais para avaliação da equipe. Não é conclusão.")).toBeInTheDocument();
});

it("resumo vindo da IA leva a etiqueta Resumo por IA", async () => {
  montar("/painel/casos/12", true, { "/api/painel/casos/12/sinais": { ...sinais, resumo: { texto: "Texto da IA.", origem: "ia" } } });
  expect(await screen.findByText("Resumo por IA")).toBeInTheDocument();
});

it("card de reeducação marca presença", async () => {
  const pendente = { realizados: 2, previstos_ate_hoje: 3, total: 8, adesao_pct: 100, proximo: null,
    encontros: [{ id: 7, inicio: "2026-11-25T18:00:00-03:00", tema: "Lidar com a raiva sem violência", local: "x", presenca: "pendente" }] };
  const marcado = { ...pendente, realizados: 3, encontros: [{ ...pendente.encontros[0], presenca: "presente" }] };
  montar("/painel/casos/12", true, { "/api/painel/casos/12/reeducacao": pendente, "POST /api/painel/reeducacao/7/presenca": marcado });
  fireEvent.click(await screen.findByRole("button", { name: "Presente" }));
  expect(await screen.findByText("presente")).toBeInTheDocument();
  expect(chamadas.some((c) => c.url === "/api/painel/reeducacao/7/presenca" && c.metodo === "POST")).toBe(true);
});
