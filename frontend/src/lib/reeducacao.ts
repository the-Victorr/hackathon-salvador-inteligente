import { api } from "./api";

export type Encontro = {
  id: number;
  inicio: string;
  tema: string;
  local: string;
  presenca: "pendente" | "presente" | "ausente";
  ponto_lat?: number | null;
  ponto_lon?: number | null;
  checkin_aberto?: boolean;
};
export type Reeducacao = {
  realizados: number;
  previstos_ate_hoje: number;
  total: number;
  adesao_pct: number | null;
  proximo: { inicio: string; tema: string; local: string } | null;
  encontros: Encontro[];
};

export const ROTULO_PRESENCA: Record<Encontro["presenca"], string> = { pendente: "a marcar", presente: "presente", ausente: "faltou" };

export function formatarEncontro(iso: string) {
  return new Date(iso).toLocaleString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

/** Bate o ponto do encontro: a própria pessoa envia selfie e localização. Devolve o resumo atualizado. */
export function registrarCheckin(id: number, lat: number, lon: number, selfie: string) {
  return api<Reeducacao>(`/api/submetida/reeducacao/${id}/checkin`, { method: "POST", corpo: { lat, lon, selfie }, acao: true });
}
