export class ErroApi extends Error {
  constructor(public status: number, public detalhe: unknown) {
    super(`HTTP ${status}`);
  }
}

type Opcoes = Omit<RequestInit, "body"> & { corpo?: unknown; acao?: boolean };

let ultimaAcao = Date.now();
const ouvintesAcao = new Set<() => void>();
export const marcarAcao = () => {
  ultimaAcao = Date.now();
  ouvintesAcao.forEach((f) => f());
};
export const tempoDesdeAcao = () => Date.now() - ultimaAcao;
export const aoMarcarAcao = (f: () => void) => {
  ouvintesAcao.add(f);
  return () => ouvintesAcao.delete(f);
};

function cookie(nome: string): string {
  return document.cookie.split("; ").find((c) => c.startsWith(`${nome}=`))?.split("=")[1] ?? "";
}

let aoNaoAutenticado: () => void = () => window.location.assign("/entrar");
/** O que fazer quando a sessão cai (401). Padrão: ir para /entrar. */
export const definirAoNaoAutenticado = (f: () => void) => {
  aoNaoAutenticado = f;
};

let csrfPronto: Promise<unknown> | null = null;
export function garantirCsrf() {
  csrfPronto ??= fetch("/api/csrf", { credentials: "same-origin" }).catch(() => null);
  return csrfPronto;
}

/** Chamada à API na mesma origem, com cookie de sessão e CSRF. `acao: true` = disparada pela pessoa (renova o painel). */
export async function api<T>(caminho: string, opcoes: Opcoes = {}): Promise<T> {
  const metodo = (opcoes.method ?? "GET").toUpperCase();
  if (metodo !== "GET") await garantirCsrf();
  const cabecalhos: Record<string, string> = { Accept: "application/json" };
  if (opcoes.corpo !== undefined) cabecalhos["Content-Type"] = "application/json";
  if (metodo !== "GET") cabecalhos["X-CSRFToken"] = decodeURIComponent(cookie("csrftoken"));
  if (opcoes.acao) {
    cabecalhos["X-Acao-Usuario"] = "1";
    marcarAcao();
  }
  const r = await fetch(caminho, {
    ...opcoes,
    method: metodo,
    credentials: "same-origin",
    headers: { ...cabecalhos, ...(opcoes.headers as Record<string, string>) },
    body: opcoes.corpo !== undefined ? JSON.stringify(opcoes.corpo) : undefined,
  });
  const texto = await r.text();
  const dado = texto ? JSON.parse(texto) : null;
  if (r.status === 401 && !caminho.startsWith("/api/entrar") && !caminho.startsWith("/api/eu")) aoNaoAutenticado();
  if (!r.ok) throw new ErroApi(r.status, dado);
  return dado as T;
}

export type Eu = { nome: string; papel: "protegida" | "submetida" | "painel" | "guarnicao"; apresentador: boolean; rotulo_identidade: string; precisa_otp: boolean };
