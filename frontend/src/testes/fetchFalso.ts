import { vi } from "vitest";

type Resposta = unknown | ((init: RequestInit | undefined, url: string) => unknown);
export type Chamada = { url: string; metodo: string; corpo?: unknown; cabecalhos: Record<string, string> };

/** Troca o fetch global por respostas fixas por "MÉTODO caminho" (ou só caminho = GET). */
export function fetchFalso(rotas: Record<string, Resposta>) {
  const chamadas: Chamada[] = [];
  const fn = vi.fn(async (entrada: RequestInfo | URL, init?: RequestInit) => {
    const url = String(entrada);
    const metodo = (init?.method ?? "GET").toUpperCase();
    const corpo = init?.body ? JSON.parse(String(init.body)) : undefined;
    chamadas.push({ url, metodo, corpo, cabecalhos: (init?.headers ?? {}) as Record<string, string> });
    const caminho = url.split("?")[0];
    const chave = rotas[`${metodo} ${url}`] !== undefined ? `${metodo} ${url}` : rotas[`${metodo} ${caminho}`] !== undefined ? `${metodo} ${caminho}` : metodo === "GET" && rotas[caminho] !== undefined ? caminho : undefined;
    if (chave === undefined) return new Response(JSON.stringify({ detail: "não mapeado" }), { status: 404 });
    const r = rotas[chave];
    const valor = typeof r === "function" ? (r as (i: RequestInit | undefined, u: string) => unknown)(init, url) : r;
    if (valor instanceof Response) return valor.clone();
    return new Response(JSON.stringify(valor), { status: 200, headers: { "Content-Type": "application/json" } });
  });
  vi.stubGlobal("fetch", fn);
  return chamadas;
}

/** WebSocket falso controlável pelos testes. */
export class WSFalso {
  static instancias: WSFalso[] = [];
  onopen: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  enviados: string[] = [];
  readyState = 0;
  constructor(public url: string) {
    WSFalso.instancias.push(this);
  }
  send(dado: string) {
    this.enviados.push(dado);
  }
  close() {
    this.readyState = 3;
    this.onclose?.();
  }
  abrir() {
    this.readyState = 1;
    this.onopen?.();
  }
  mensagem(obj: unknown) {
    this.onmessage?.({ data: JSON.stringify(obj) });
  }
  static ultimo() {
    return WSFalso.instancias[WSFalso.instancias.length - 1];
  }
}
