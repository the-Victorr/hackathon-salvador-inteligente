import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { WSFalso } from "../../testes/fetchFalso";
import { montarPainel } from "../../testes/painelFalso";

vi.mock("maplibre-gl", async () => (await import("../../testes/mapaFalso")).moduloMapaFalso());

beforeEach(() => {
  WSFalso.instancias = [];
  vi.stubGlobal("WebSocket", WSFalso);
});

const hojeISO = () => new Date().toISOString();
const ontemISO = () => new Date(Date.now() - 86_400_000).toISOString();

it("hoje mostra os cartões novos", async () => {
  montarPainel("/painel");
  expect(await screen.findByText("Medidas aguardando início")).toBeInTheDocument();
  expect(screen.getByText("Chegaram da Justiça e ainda não têm acompanhamento.")).toBeInTheDocument();
  expect(screen.getByText("MPU 0012/2026: sinais de descumprimento em visita.")).toBeInTheDocument();
  expect(screen.getByText("6 de 12")).toBeInTheDocument();
  expect(screen.getByText("2 extras puxadas por alerta · 1 atrasada")).toBeInTheDocument();
  expect(screen.getByText("O sistema sugere a ordem. A equipe decide.")).toBeInTheDocument();
  expect(screen.getByText("3 de 5")).toBeInTheDocument();
  expect(screen.getByText("1 atrasada (2 dias)")).toBeInTheDocument();
});

it("navegação tem as seis seções na ordem da tela aprovada", async () => {
  montarPainel("/painel");
  const nav = await screen.findByRole("navigation", { name: "Seções" });
  expect(within(nav).getAllByRole("link").map((l) => l.textContent)).toEqual([
    "Hoje", "Visitas do dia", "Medidas recebidas", "Assistidas", "Comunicações", "Indicadores",
  ]);
  expect(screen.getByRole("link", { name: "Perguntas para a equipe" })).toHaveAttribute("href", "/painel/perguntas");
});

const recebidas = [
  { id: 49, numero: "0049", vara: "1ª Vara Fictícia de Violência Doméstica", nome_protegida: "Larissa Exemplo", bairro: "Itinga", recebida_em: ontemISO() },
  { id: 52, numero: "0052", vara: "2ª Vara Fictícia de Violência Doméstica", nome_protegida: "Olívia (fictícia)", bairro: "Caji", recebida_em: hojeISO() },
];

it("medidas recebidas lista com há quanto tempo chegou", async () => {
  montarPainel("/painel/medidas-recebidas", { "/api/painel/rotina/medidas-recebidas": recebidas });
  expect(await screen.findByText("Larissa Exemplo")).toBeInTheDocument();
  expect(screen.getByText("MPU 0049/2026")).toBeInTheDocument();
  expect(screen.getByText("1 dia")).toBeInTheDocument();
  expect(screen.getByText("hoje")).toBeInTheDocument();
  expect(screen.getAllByRole("button", { name: /confirmar com a equipe/ }).length).toBeGreaterThan(0);
});

it("iniciar acompanhamento preenche a frequência pelo risco e envia", async () => {
  const chamadas = montarPainel("/painel/medidas-recebidas", {
    "/api/painel/rotina/medidas-recebidas": recebidas,
    "POST /api/painel/rotina/medidas/49/iniciar": { visita_id: 7 },
  });
  fireEvent.click((await screen.findAllByRole("button", { name: "Iniciar acompanhamento" }))[0]);
  const painel = await screen.findByRole("dialog", { name: "Iniciar acompanhamento" });
  const freq = within(painel).getByLabelText(/Visitar a cada/);
  expect(freq).toHaveValue(7);
  fireEvent.click(within(painel).getByRole("button", { name: "Baixo" }));
  expect(freq).toHaveValue(15);
  fireEvent.click(within(painel).getByRole("button", { name: "Alto" }));
  expect(freq).toHaveValue(2);
  await waitFor(() => expect(within(painel).getByLabelText("Guarnição responsável")).toHaveValue("1"));
  fireEvent.change(within(painel).getByLabelText("Guarnição responsável"), { target: { value: "2" } });
  fireEvent.change(within(painel).getByLabelText(/Local de visita combinado/), { target: { value: "Casa da mãe · Itinga" } });
  expect(within(painel).getByText("A primeira visita entra na agenda de hoje da Guarnição Lilás 2.")).toBeInTheDocument();
  fireEvent.click(within(painel).getByRole("button", { name: "Iniciar acompanhamento" }));
  await waitFor(() => expect(chamadas.find((c) => c.url === "/api/painel/rotina/medidas/49/iniciar")?.corpo).toEqual({
    prioridade: "alta", frequencia_visita_dias: 2, guarnicao_id: 2, local_visita: "Casa da mãe · Itinga",
  }));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Iniciar acompanhamento" })).not.toBeInTheDocument());
});

it("iniciar mostra o 409", async () => {
  montarPainel("/painel/medidas-recebidas", {
    "/api/painel/rotina/medidas-recebidas": recebidas,
    "POST /api/painel/rotina/medidas/49/iniciar": new Response(JSON.stringify({ detail: "Esta medida já está em acompanhamento." }), { status: 409 }),
  });
  fireEvent.click((await screen.findAllByRole("button", { name: "Iniciar acompanhamento" }))[0]);
  const painel = await screen.findByRole("dialog", { name: "Iniciar acompanhamento" });
  fireEvent.change(within(painel).getByLabelText(/Local de visita combinado/), { target: { value: "Casa" } });
  fireEvent.click(within(painel).getByRole("button", { name: "Iniciar acompanhamento" }));
  expect(await within(painel).findByRole("alert")).toHaveTextContent("Esta medida já está em acompanhamento.");
});

const visita = (extra: Record<string, unknown>) => ({
  id: 1, medida_id: 12, numero: "0012", nome_protegida: "Ana", bairro: "Centro", motivo: "rotina", motivo_texto: "Rotina · risco alto",
  nota: "", prioridade: "alta", frequencia_visita_dias: 2, situacao: "pendente", dias_atraso: 0, concluida_em: null, guarnicao_id: 1, ...extra,
});
const visitasDoDia = {
  data: "2026-11-18",
  guarnicoes: [
    { id: 1, nome: "Guarnição Lilás 1", feitas: 1, total: 3, visitas: [
      visita({ id: 1, motivo: "extra_alerta", motivo_texto: "Aproximação detectada ontem, 18:40, aguardando avaliação" }),
      visita({ id: 2, nome_protegida: "Beatriz Exemplo", numero: "0003", bairro: "Ipitanga" }),
      visita({ id: 3, nome_protegida: "Carla Modelo", situacao: "feita", concluida_em: "2026-11-18T09:20:00-03:00" }),
    ] },
    { id: 2, nome: "Guarnição Lilás 2", feitas: 1, total: 2, visitas: [
      visita({ id: 4, nome_protegida: "Fabiana Silva Fictício", dias_atraso: 2, motivo_texto: "Atrasada 2 dias · Não encontrada em 16/11", nota: "Não encontrada em 16/11", bairro: "Caji" }),
      visita({ id: 5, nome_protegida: "Iara Teste", situacao: "nao_encontrada", concluida_em: "2026-11-18T10:00:00-03:00" }),
    ] },
    { id: 3, nome: "Guarnição Lilás 3", feitas: 0, total: 0, visitas: [] },
  ],
};

it("visitas do dia: colunas, motivo e texto fixo", async () => {
  montarPainel("/painel/visitas", { "/api/painel/rotina/visitas-do-dia": visitasDoDia });
  expect(await screen.findByText("Guarnição Lilás 1")).toBeInTheDocument();
  expect(screen.getByText(/O sistema sugere a ordem: primeiro as puxadas por alerta, depois as atrasadas, depois a rotina pelo nível de risco\. A equipe decide\./)).toBeInTheDocument();
  expect(screen.getByText("Extra por alerta")).toBeInTheDocument();
  expect(screen.getByText(/Aproximação detectada ontem, 18:40, aguardando avaliação\. MPU 0012\/2026 · Centro/)).toBeInTheDocument();
  expect(screen.getByText("Atrasada 2 dias")).toBeInTheDocument();
  expect(screen.getByText(/Não encontrada em 16\/11 · Caji/)).toBeInTheDocument();
  expect(screen.getByText(/A cada 2 dias/)).toBeInTheDocument();
  expect(screen.getByText(/Feita/)).toBeInTheDocument();
  expect(screen.getByText("volta amanhã")).toBeInTheDocument();
  expect(screen.getByText("1 de 3")).toBeInTheDocument();
});

it("reatribuir chama a rota com a nova guarnição", async () => {
  const chamadas = montarPainel("/painel/visitas", {
    "/api/painel/rotina/visitas-do-dia": visitasDoDia,
    "POST /api/painel/rotina/visitas/2/reatribuir": { ok: true },
  });
  fireEvent.change(await screen.findByLabelText("Reatribuir Beatriz Exemplo"), { target: { value: "3" } });
  await waitFor(() => expect(chamadas.find((c) => c.url === "/api/painel/rotina/visitas/2/reatribuir")?.corpo).toEqual({ guarnicao_id: 3 }));
  expect(screen.queryByLabelText("Reatribuir Carla Modelo")).not.toBeInTheDocument();
});

it("visita extra envia medida, guarnição e nota", async () => {
  const chamadas = montarPainel("/painel/visitas", {
    "/api/painel/rotina/visitas-do-dia": visitasDoDia,
    "/api/painel/casos": [{ id: 12, numero: "0012", vara: "v", prioridade: "alta", bairro: "Itinga", nome_protegida: "Ana", evento_novo: false, recorrencia: false }],
    "POST /api/painel/rotina/visitas-extra": { visita_id: 9 },
  });
  fireEvent.click(await screen.findByRole("button", { name: "+ Visita extra" }));
  const painel = await screen.findByRole("dialog", { name: "Visita extra" });
  await waitFor(() => expect(within(painel).getByLabelText("Medida")).toHaveValue("12"));
  fireEvent.change(within(painel).getByLabelText("Motivo da visita extra"), { target: { value: "pedido da assistida" } });
  fireEvent.click(within(painel).getByRole("button", { name: "Criar visita extra" }));
  await waitFor(() => expect(chamadas.find((c) => c.url === "/api/painel/rotina/visitas-extra")?.corpo).toEqual({
    medida_id: 12, guarnicao_id: null, nota: "pedido da assistida",
  }));
});
