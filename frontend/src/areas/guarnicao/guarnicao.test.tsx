import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { fetchFalso, WSFalso } from "../../testes/fetchFalso";
import RotasArea from "./rotas";

const eu = { nome: "Guarnição Lilás 1", papel: "guarnicao", apresentador: false, rotulo_identidade: "Você é: Guarnição Lilás 1, guarnição da equipe de acompanhamento (fictícia)", precisa_otp: false };
const resumo = { alertas: 1, relatos: 1, visitas: 2 };
const ana = { id: 1, numero: "0012", nome_assistida: "Ana (fictícia)", local_visita: "Casa da mãe · Centro", motivo: "extra_alerta", motivo_texto: "Aproximação detectada ontem, 18:40, aguardando avaliação", destaque: true, situacao: "pendente", dias_atraso: 0, concluida_em: null, resumo_7d: resumo };
const beatriz = { ...ana, id: 2, numero: "0003", nome_assistida: "Beatriz Exemplo", local_visita: "Trabalho · Ipitanga", motivo: "rotina", motivo_texto: "Rotina · risco alto", destaque: false, resumo_7d: { alertas: 0, relatos: 0, visitas: 3 } };
const carla = { ...beatriz, id: 3, nome_assistida: "Carla Modelo", situacao: "feita", concluida_em: "2026-11-18T09:20:00-03:00" };
const agenda = { guarnicao: { nome: "Guarnição Lilás 1", viatura: "9.4512", integrantes: "Sd. Exemplo, Cb. Modelo" }, feitas: 1, total: 3, visitas: [ana, beatriz, carla] };

let chamadas: ReturnType<typeof fetchFalso>;
function montar(rota = "/guarnicao", extra: Record<string, unknown> = {}) {
  chamadas = fetchFalso({
    "/api/eu": eu,
    "/api/csrf": { ok: true },
    "/api/guarnicao/agenda": agenda,
    "/api/guarnicao/visitas/1": ana,
    "POST /api/sair": { ok: true },
    ...extra,
  });
  return render(
    <MemoryRouter initialEntries={[rota]}>
      <Routes>
        <Route path="/guarnicao/*" element={<RotasArea />} />
        <Route path="/entrar" element={<p>Tela de entrar</p>} />
      </Routes>
    </MemoryRouter>,
  );
}
const registro = () => chamadas.filter((c) => c.url === "/api/guarnicao/visitas/1/registro" && c.metodo === "POST");

beforeEach(() => {
  WSFalso.instancias = [];
  vi.stubGlobal("WebSocket", WSFalso);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it("lista só as visitas da agenda e destaca a puxada por alerta", async () => {
  montar();
  expect(await screen.findByText("Visitas de hoje")).toBeInTheDocument();
  expect(screen.getByText((_, el) => el?.tagName === "P" && el.textContent === "Guarda · Guarnição Lilás 1")).toBeInTheDocument();
  expect(screen.getByText("Viatura 9.4512 (fictícia) · Sd. Exemplo, Cb. Modelo")).toBeInTheDocument();
  expect(screen.getByText("1 de 3")).toBeInTheDocument();
  const link = screen.getByRole("link", { name: /Ana \(fictícia\)/ });
  expect(link).toHaveAttribute("href", "/guarnicao/visitas/1");
  expect(link).toHaveClass("extra");
  expect(within(link).getByText("Prioridade")).toBeInTheDocument();
  expect(within(link).getByText("Últimos 7 dias: 1 alerta, 1 relato, 2 visitas")).toBeInTheDocument();
  expect(screen.getByText("Últimos 7 dias: 3 visitas")).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: /Carla Modelo/ })).not.toBeInTheDocument();
  expect(screen.getByText(/Feita 09:20/)).toBeInTheDocument();
  expect(screen.getByText("Você vê só as visitas da Guarnição Lilás 1. Nada fica salvo no aparelho.")).toBeInTheDocument();
});

async function abrirAna(extra: Record<string, unknown> = {}) {
  montar("/guarnicao/visitas/1", extra);
  expect(await screen.findByText("Casa da mãe · Centro · MPU 0012/2026")).toBeInTheDocument();
}
const grupo = (nome: RegExp) => screen.getByRole("group", { name: nome });
const responder = (nome: RegExp, opcao: string) => fireEvent.click(within(grupo(nome)).getByRole("button", { name: opcao }));

it("não encontrada esconde as perguntas 2 a 4 e envia encontrada=false", async () => {
  await abrirAna({ "POST /api/guarnicao/visitas/1/registro": { situacao: "nao_encontrada" } });
  responder(/Encontrou a assistida/, "Não");
  expect(screen.queryByRole("group", { name: /procurou ou ameaçou/ })).not.toBeInTheDocument();
  expect(screen.queryByRole("group", { name: /Encaminhamento/ })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Enviar registro" }));
  await waitFor(() => expect(registro()[0]?.corpo).toEqual({ encontrada: false, procurou: null, relato_procura: "", descumprimento: null, encaminhamentos: [], observacoes: "" }));
  expect(await screen.findByText("Visita registrada.")).toBeInTheDocument();
});

it("enviar fica desabilitado sem as respostas obrigatórias e envia o registro completo", async () => {
  await abrirAna({ "POST /api/guarnicao/visitas/1/registro": { situacao: "feita" } });
  const enviar = screen.getByRole("button", { name: "Enviar registro" });
  expect(enviar).toBeDisabled();
  responder(/Encontrou a assistida/, "Sim");
  expect(enviar).toBeDisabled();
  responder(/procurou ou ameaçou/, "Sim");
  fireEvent.change(screen.getByLabelText("O que aconteceu"), { target: { value: "Esteve na porta hoje cedo." } });
  responder(/sinais de descumprimento/, "Sim");
  expect(screen.getByText("Vai para avaliação no painel. Não vira violação confirmada.")).toBeInTheDocument();
  responder(/Encaminhamento/, "CREAS");
  fireEvent.change(screen.getByLabelText("5. Observações"), { target: { value: "Orientada." } });
  expect(enviar).toBeEnabled();
  fireEvent.click(enviar);
  await waitFor(() => expect(registro()[0]?.corpo).toEqual({
    encontrada: true, procurou: true, relato_procura: "Esteve na porta hoje cedo.", descumprimento: true, encaminhamentos: ["creas"], observacoes: "Orientada.",
  }));
});

it("nenhum limpa os encaminhamentos", async () => {
  await abrirAna();
  responder(/Encontrou a assistida/, "Sim");
  responder(/Encaminhamento/, "CREAS");
  responder(/Encaminhamento/, "Defensoria");
  expect(within(grupo(/Encaminhamento/)).getByRole("button", { name: "CREAS" })).toHaveAttribute("aria-pressed", "true");
  responder(/Encaminhamento/, "Nenhum");
  expect(within(grupo(/Encaminhamento/)).getByRole("button", { name: "CREAS" })).toHaveAttribute("aria-pressed", "false");
  expect(within(grupo(/Encaminhamento/)).getByRole("button", { name: "Nenhum" })).toHaveAttribute("aria-pressed", "true");
});

it("409 volta para a lista como já registrada", async () => {
  await abrirAna({ "POST /api/guarnicao/visitas/1/registro": new Response(JSON.stringify({ detail: "Esta visita já foi registrada." }), { status: 409 }) });
  responder(/Encontrou a assistida/, "Não");
  fireEvent.click(screen.getByRole("button", { name: "Enviar registro" }));
  expect(await screen.findByText("Esta visita já estava registrada.")).toBeInTheDocument();
  expect(screen.getByText("Visitas de hoje")).toBeInTheDocument();
});

it("404 mantém o texto digitado", async () => {
  await abrirAna({ "POST /api/guarnicao/visitas/1/registro": new Response(JSON.stringify({ detail: "Not Found" }), { status: 404 }) });
  responder(/Encontrou a assistida/, "Não");
  fireEvent.change(screen.getByLabelText("5. Observações"), { target: { value: "Ninguém atendeu." } });
  fireEvent.click(screen.getByRole("button", { name: "Enviar registro" }));
  expect(await screen.findByText("Esta visita não está mais na sua agenda. O que você digitou continua aqui.")).toBeInTheDocument();
  expect(screen.getByLabelText("5. Observações")).toHaveValue("Ninguém atendeu.");
});

it("sem rede mantém a tela e reenvia sozinho", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  let tentativas = 0;
  await abrirAna({
    "POST /api/guarnicao/visitas/1/registro": () => {
      tentativas += 1;
      if (tentativas === 1) throw new TypeError("Failed to fetch");
      return { situacao: "nao_encontrada" };
    },
  });
  responder(/Encontrou a assistida/, "Não");
  fireEvent.change(screen.getByLabelText("5. Observações"), { target: { value: "Sem sinal no bairro." } });
  fireEvent.click(screen.getByRole("button", { name: "Enviar registro" }));
  expect(await screen.findByText("Sem conexão. O registro continua na tela e vamos tentar de novo.")).toBeInTheDocument();
  expect(screen.getByLabelText("5. Observações")).toHaveValue("Sem sinal no bairro.");
  // a nova tentativa é agendada depois que a tela mostra o aviso; avança o relógio até ela sair
  for (let i = 0; i < 10 && registro().length < 2; i++) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
  }
  expect(registro()).toHaveLength(2);
  expect(await screen.findByText("Visita registrada.")).toBeInTheDocument();
});

it("a área da guarnição não grava nada no armazenamento do navegador", async () => {
  const gravar = vi.spyOn(Storage.prototype, "setItem");
  await abrirAna({ "POST /api/guarnicao/visitas/1/registro": { situacao: "feita" } });
  responder(/Encontrou a assistida/, "Sim");
  responder(/procurou ou ameaçou/, "Não");
  responder(/sinais de descumprimento/, "Não");
  fireEvent.click(screen.getByRole("button", { name: "Enviar registro" }));
  await screen.findByText("Visita registrada.");
  expect(gravar).not.toHaveBeenCalled();
});

it("agenda em tempo real recarrega e reiniciar volta para a lista", async () => {
  let lista = agenda;
  montar("/guarnicao/visitas/1", { "/api/guarnicao/agenda": () => lista });
  await screen.findByText("Casa da mãe · Centro · MPU 0012/2026");
  act(() => WSFalso.ultimo().abrir());
  act(() => WSFalso.ultimo().mensagem({ tipo: "reiniciar" }));
  expect(await screen.findByText("Visitas de hoje")).toBeInTheDocument();
  lista = { ...agenda, total: 4, visitas: [...agenda.visitas, { ...beatriz, id: 9, nome_assistida: "Joana (fictícia)" }] };
  act(() => WSFalso.ultimo().mensagem({ tipo: "agenda", medida_id: 31 }));
  expect(await screen.findByText("Joana (fictícia)")).toBeInTheDocument();
});

it("sair encerra a sessão", async () => {
  montar();
  fireEvent.click(await screen.findByRole("button", { name: "Sair" }));
  expect(await screen.findByText("Tela de entrar")).toBeInTheDocument();
  expect(chamadas.some((c) => c.url === "/api/sair" && c.metodo === "POST")).toBe(true);
});

it("recarga automática da agenda não renova a sessão (só a abertura conta como ação)", async () => {
  montar();
  await screen.findByText("Visitas de hoje");
  const agendaCalls = () => chamadas.filter((c) => c.url === "/api/guarnicao/agenda");
  expect(agendaCalls()[0].cabecalhos["X-Acao-Usuario"]).toBe("1");
  act(() => WSFalso.ultimo().abrir());
  act(() => WSFalso.ultimo().mensagem({ tipo: "agenda", medida_id: 12 }));
  await waitFor(() => expect(agendaCalls().length).toBeGreaterThan(1));
  expect(agendaCalls().slice(1).every((c) => c.cabecalhos["X-Acao-Usuario"] === undefined)).toBe(true);
});
