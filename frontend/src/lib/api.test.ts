import { api, definirAoNaoAutenticado } from "./api";
import { fetchFalso } from "../testes/fetchFalso";

it("401 fora do login leva para /entrar", async () => {
  const ao = vi.fn();
  definirAoNaoAutenticado(ao);
  fetchFalso({ "/api/painel/hoje": new Response("{}", { status: 401 }) });
  await expect(api("/api/painel/hoje")).rejects.toThrow();
  expect(ao).toHaveBeenCalledTimes(1);
});

it("senha errada no login não redireciona", async () => {
  const ao = vi.fn();
  definirAoNaoAutenticado(ao);
  fetchFalso({ "/api/csrf": { ok: true }, "POST /api/entrar": new Response("{}", { status: 401 }) });
  await expect(api("/api/entrar", { method: "POST", corpo: {} })).rejects.toThrow();
  expect(ao).not.toHaveBeenCalled();
});
