import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { definirMarcasVisiveis } from "../../lib/suposicoes";
import { WSFalso } from "../../testes/fetchFalso";
import { montarPainel } from "../../testes/painelFalso";

vi.mock("maplibre-gl", async () => (await import("../../testes/mapaFalso")).moduloMapaFalso());

beforeEach(() => {
  WSFalso.instancias = [];
  vi.stubGlobal("WebSocket", WSFalso);
});
afterEach(() => act(() => definirMarcasVisiveis(true)));

const listaComunicacoes = {
  a_preparar: [{ medida_id: 12, numero: "0012", nome_protegida: "Ana (fictícia)", vara: "1ª Vara Fictícia de Violência Doméstica", motivo: "descumprimento", ocorrido_em: "2026-11-18T14:10:00-03:00", guarnicao: "Guarnição Lilás 1", rascunho_id: null }],
  enviadas: [{ id: 3, numero_oficio: "041/2026", medida_numero: "0027", nome_protegida: "Sônia Modelo", n_eventos: 3, enviada_em: "2026-11-11T16:20:00-03:00", autor: "Agente" }],
};

const item = (id: number, extra: Record<string, unknown>) => ({
  id, tipo: "visita", rotulo: "Visita", ocorrido_em: "2026-11-18T14:10:00-03:00", recebido_em: "2026-11-18T14:10:00-03:00", texto: "", origem_relato: null,
  confianca: "normal", retroativo: false, relogio_suspeito: false, area: null, avaliacao: "pendente", resposta_protegida: null, autor: "guarnicao1", visita: null, ...extra,
});
const visitaGuarnicao = item(1, { visita: { encontrada: true, procurou: true, relato_procura: "Esteve na porta", descumprimento: true, encaminhamentos: ["creas"], guarnicao: "Guarnição Lilás 1" }, texto: "Orientada" });
const tecnico = item(2, { tipo: "evento_tecnico", rotulo: "Evento técnico", texto: "Possível aproximação", autor: null });
const doc = (linhas: { quando: string; titulo: string; texto: string }[]) => ({
  tarja: "MODELO FICTÍCIO · DEMONSTRAÇÃO · SEM VALOR", orgao: "POLÍCIA MILITAR DA BAHIA (FICTÍCIO)", unidade: "Unidade de Proteção à Mulher (fictícia)",
  oficio: "Ofício nº 042/2026 (fictício)", local_data: "Salvador, 18 de novembro de 2026", destino: "À 1ª Vara Fictícia de Violência Doméstica",
  referencia: "Ref.: Medida Protetiva de Urgência nº 0012/2026", texto: "Solicitamos a apreciação.", linhas, responsavel: "Responsável: Agente (fictício), equipe de acompanhamento.",
});
const linhaVisita = { quando: "18/11, 14:10", titulo: "visita da guarnição", texto: "assistida relata que ele procurou ou ameaçou: Esteve na porta" };
const linhaTecnico = { quando: "17/11, 18:40", titulo: "aproximação detectada pelo sistema, não confirmada", texto: "área aproximada de 150 m." };
const rascunho = (extra: Record<string, unknown> = {}) => ({
  id: 7, numero_oficio: "042/2026", situacao: "rascunho", medida_id: 12, numero: "0012", nome_protegida: "Ana (fictícia)", eventos: [1],
  texto: "Solicitamos a apreciação.", disponiveis: [visitaGuarnicao, tecnico], documento: doc([linhaVisita]), ...extra,
});

it("comunicações lista a preparar e enviadas", async () => {
  montarPainel("/painel/comunicacoes", { "/api/painel/rotina/comunicacoes": listaComunicacoes });
  expect(await screen.findByText(/MPU 0012\/2026 · Ana \(fictícia\)/)).toBeInTheDocument();
  expect(screen.getByText("Sinais de descumprimento")).toBeInTheDocument();
  expect(screen.getByText(/pela Guarnição Lilás 1/)).toBeInTheDocument();
  expect(screen.getByText("Ofício 041/2026 (fictício)")).toBeInTheDocument();
  expect(screen.getByText(/Entra aqui toda medida com violação confirmada/)).toBeInTheDocument();
});

it("montar comunicação navega para o rascunho", async () => {
  const chamadas = montarPainel("/painel/comunicacoes", {
    "/api/painel/rotina/comunicacoes": listaComunicacoes,
    "POST /api/painel/rotina/casos/12/comunicacao": rascunho(),
    "/api/painel/rotina/comunicacoes/7": rascunho(),
  });
  fireEvent.click(await screen.findByRole("button", { name: "Montar comunicação" }));
  expect(await screen.findByText("Montar comunicação · Ana (fictícia)")).toBeInTheDocument();
  expect(chamadas.some((c) => c.metodo === "POST" && c.url === "/api/painel/rotina/casos/12/comunicacao")).toBe(true);
});

it("prévia tem a tarja e o técnico não confirmado", async () => {
  montarPainel("/painel/comunicacoes/7", { "/api/painel/rotina/comunicacoes/7": rascunho({ eventos: [1, 2], documento: doc([linhaTecnico, linhaVisita]) }) });
  const documento = await screen.findByRole("article", { name: "Prévia do documento" });
  expect(within(documento).getByText("MODELO FICTÍCIO · DEMONSTRAÇÃO · SEM VALOR")).toBeInTheDocument();
  expect(within(documento).getByText(/17\/11, 18:40, aproximação detectada pelo sistema, não confirmada:/)).toBeInTheDocument();
  expect(within(documento).getByText("Ref.: Medida Protetiva de Urgência nº 0012/2026")).toBeInTheDocument();
  expect(screen.getAllByText("Não confirmado").length).toBeGreaterThan(0);
});

it("marcar evento faz PATCH e atualiza a prévia", async () => {
  const chamadas = montarPainel("/painel/comunicacoes/7", {
    "/api/painel/rotina/comunicacoes/7": rascunho(),
    "PATCH /api/painel/rotina/comunicacoes/7": rascunho({ eventos: [1, 2], documento: doc([linhaTecnico, linhaVisita]) }),
  });
  const caixa = await screen.findByRole("checkbox", { name: /Evento técnico/ });
  expect(caixa).not.toBeChecked();
  fireEvent.click(caixa);
  await waitFor(() => expect(chamadas.find((c) => c.metodo === "PATCH")?.corpo).toEqual({ eventos: [1, 2], texto: "Solicitamos a apreciação." }));
  expect(await screen.findByText(/aproximação detectada pelo sistema, não confirmada:/)).toBeInTheDocument();
});

it("registrar envio desabilita a edição", async () => {
  montarPainel("/painel/comunicacoes/7", {
    "/api/painel/rotina/comunicacoes/7": rascunho(),
    "POST /api/painel/rotina/comunicacoes/7/enviar": rascunho({ situacao: "enviada" }),
  });
  fireEvent.click(await screen.findByRole("button", { name: "Registrar envio (simulação)" }));
  expect(await screen.findByText("Enviada (simulação)")).toBeInTheDocument();
  expect(screen.getByRole("checkbox", { name: /Visita/ })).toBeDisabled();
  expect(screen.getByLabelText("Texto da equipe")).toBeDisabled();
  expect(screen.queryByRole("button", { name: "Registrar envio (simulação)" })).not.toBeInTheDocument();
});

it("perguntas lista as 7 suposições", async () => {
  montarPainel("/painel/perguntas");
  expect(await screen.findByRole("heading", { name: "Perguntas para a equipe" })).toBeInTheDocument();
  expect(screen.getByText("Como a medida chega até vocês?")).toBeInTheDocument();
  expect(screen.getByText("Com quais serviços da rede vocês mais encaminham?")).toBeInTheDocument();
  expect(screen.getAllByRole("listitem")).toHaveLength(7);
  expect(screen.getByText(/Supomos 2, 7 e 15 dias conforme o risco\. Tela: Iniciar acompanhamento e Visitas do dia\./)).toBeInTheDocument();
});

const caso = {
  id: 12, numero: "0012", vara: "1ª Vara Fictícia", raio_m: 300, prioridade: "alta", protegida: { nome: "Ana", bairro: "Itinga" }, submetida: { nome: "Carlos", bairro: "Portão" },
  recorrencia: false, aparelhos: [], situacao: "acompanhando", frequencia_visita_dias: 2, guarnicao: "Guarnição Lilás 1", local_visita: "Casa da mãe · Centro",
};
const rotasCaso = { "/api/painel/casos/12": caso, "/api/painel/casos/12/linha-do-tempo": [visitaGuarnicao], "/api/painel/auditoria": [] };

it("caso mostra Nível de risco com a marca, guarnição e local", async () => {
  montarPainel("/painel/casos/12", rotasCaso);
  expect(await screen.findByText("Nível de risco")).toBeInTheDocument();
  expect(screen.getByText(/Guarnição responsável: Guarnição Lilás 1 · Visitar a cada 2 dias/)).toBeInTheDocument();
  expect(screen.getByText(/Local de visita: Casa da mãe · Centro/)).toBeInTheDocument();
  expect(screen.queryByText("Prioridade (definida pela equipe)")).not.toBeInTheDocument();
});

it("caso abre a comunicação pelo botão", async () => {
  montarPainel("/painel/casos/12", { ...rotasCaso, "POST /api/painel/rotina/casos/12/comunicacao": rascunho(), "/api/painel/rotina/comunicacoes/7": rascunho() });
  fireEvent.click(await screen.findByRole("button", { name: "Montar comunicação" }));
  expect(await screen.findByText("Montar comunicação · Ana (fictícia)")).toBeInTheDocument();
});

it("linha do tempo mostra descumprimento sem chamar de violação", async () => {
  montarPainel("/painel/casos/12", rotasCaso);
  expect(await screen.findByText("Registro da Guarnição Lilás 1")).toBeInTheDocument();
  expect(screen.getByText("Assistida encontrada: Sim")).toBeInTheDocument();
  expect(screen.getByText("Procurou ou ameaçou: Sim · Esteve na porta")).toBeInTheDocument();
  expect(screen.getByText("Sinais de descumprimento")).toBeInTheDocument();
  expect(screen.getByText("Vai para avaliação da equipe; não é violação confirmada.")).toBeInTheDocument();
  expect(screen.getByText("Encaminhamentos: CREAS")).toBeInTheDocument();
});

it("gaveta desliga as marcas", async () => {
  montarPainel("/painel/medidas-recebidas", { "/api/painel/rotina/medidas-recebidas": [] });
  expect((await screen.findAllByRole("button", { name: /confirmar com a equipe/ })).length).toBeGreaterThan(0);
  fireEvent.keyDown(window, { key: "D", ctrlKey: true, shiftKey: true });
  const gaveta = await screen.findByRole("dialog", { name: "Roteiro da demo" });
  fireEvent.click(within(gaveta).getByRole("checkbox", { name: "Mostrar marcas de suposição" }));
  expect(screen.queryByRole("button", { name: /confirmar com a equipe/ })).not.toBeInTheDocument();
});

it("registrar envio salva antes o texto que acabou de ser digitado", async () => {
  const chamadas = montarPainel("/painel/comunicacoes/7", {
    "/api/painel/rotina/comunicacoes/7": rascunho(),
    "PATCH /api/painel/rotina/comunicacoes/7": rascunho({ texto: "Texto novo" }),
    "POST /api/painel/rotina/comunicacoes/7/enviar": rascunho({ situacao: "enviada", texto: "Texto novo" }),
  });
  fireEvent.change(await screen.findByLabelText("Texto da equipe"), { target: { value: "Texto novo" } });
  fireEvent.click(screen.getByRole("button", { name: "Registrar envio (simulação)" }));
  expect(await screen.findByText("Enviada (simulação)")).toBeInTheDocument();
  const ordem = chamadas.filter((c) => c.metodo !== "GET").map((c) => `${c.metodo} ${c.url}`);
  expect(ordem.indexOf("PATCH /api/painel/rotina/comunicacoes/7")).toBeLessThan(ordem.indexOf("POST /api/painel/rotina/comunicacoes/7/enviar"));
  expect(chamadas.find((c) => c.metodo === "PATCH")?.corpo).toEqual({ eventos: [1], texto: "Texto novo" });
  expect(chamadas.filter((c) => c.metodo === "PATCH")).toHaveLength(1);
});
