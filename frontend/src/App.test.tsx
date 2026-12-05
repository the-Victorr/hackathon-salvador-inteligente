import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { Rotas } from "./App";
import { TEXTO_FAIXA_DEMO } from "./componentes/FaixaDemo";
import { fetchFalso, WSFalso } from "./testes/fetchFalso";

vi.mock("maplibre-gl", async () => (await import("./testes/mapaFalso")).moduloMapaFalso());

const eu = (papel: string) => ({ nome: "X", papel, apresentador: false, rotulo_identidade: `Você é: X, ${papel}`, precisa_otp: false });

beforeEach(() => {
  WSFalso.instancias = [];
  vi.stubGlobal("WebSocket", WSFalso);
});

it.each(["protegida", "submetida", "painel"])("área %s mostra a faixa", async (papel) => {
  fetchFalso({ "/api/eu": eu(papel), "/api/csrf": { ok: true } });
  render(
    <MemoryRouter initialEntries={[`/${papel}`]}>
      <Rotas />
    </MemoryRouter>,
  );
  await waitFor(() => expect(screen.getAllByText(TEXTO_FAIXA_DEMO).length).toBeGreaterThan(0));
});

it("login leva à área do papel, com o código no painel", async () => {
  const chamadas = fetchFalso({
    "/api/csrf": { ok: true },
    "/api/eu": new Response("{}", { status: 401 }),
    "POST /api/entrar": { ...eu("painel"), precisa_otp: true },
    "POST /api/entrar/otp": eu("painel"),
  });
  render(
    <MemoryRouter initialEntries={["/entrar"]}>
      <Rotas />
    </MemoryRouter>,
  );
  await userEvent.type(await screen.findByLabelText("Usuário"), "agente");
  await userEvent.type(screen.getByLabelText("Senha"), "x");
  await userEvent.click(screen.getByRole("button", { name: "Entrar" }));
  await userEvent.type(await screen.findByLabelText("Código do autenticador"), "123456");
  await userEvent.click(screen.getByRole("button", { name: "Confirmar código" }));
  await waitFor(() => expect(chamadas.some((c) => c.url === "/api/entrar/otp" && c.metodo === "POST")).toBe(true));
});
