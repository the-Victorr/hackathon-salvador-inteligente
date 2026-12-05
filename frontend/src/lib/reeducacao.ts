export type Encontro = { id: number; inicio: string; tema: string; local: string; presenca: "pendente" | "presente" | "ausente" };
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
