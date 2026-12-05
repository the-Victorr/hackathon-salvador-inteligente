import { createContext, useContext, useEffect, useRef } from "react";
import type { Eu } from "../../lib/api";

export const PainelContexto = createContext<{ eu: Eu | null; conectado: boolean }>({ eu: null, conectado: false });
export const usePainel = () => useContext(PainelContexto);

export type EventoTempoReal = { tipo: string; id?: number; medida_id?: number; evento_tipo?: string };
const NOME = "guarda:painel";

export function emitirAtualizacao(m: EventoTempoReal) {
  window.dispatchEvent(new CustomEvent(NOME, { detail: m }));
}

/** Recarrega quando chega evento em tempo real (filtro opcional por medida). */
export function useAoAtualizar(f: (m: EventoTempoReal) => void, medidaId?: number) {
  const ref = useRef(f);
  ref.current = f;
  useEffect(() => {
    const ouvir = (e: Event) => {
      const m = (e as CustomEvent<EventoTempoReal>).detail;
      if (medidaId === undefined || m.medida_id === undefined || m.medida_id === medidaId || m.tipo === "reiniciar") ref.current(m);
    };
    window.addEventListener(NOME, ouvir);
    return () => window.removeEventListener(NOME, ouvir);
  }, [medidaId]);
}

export type ItemLinha = {
  id: number; tipo: string; rotulo: string; ocorrido_em: string; recebido_em: string; texto: string;
  origem_relato: string | null; confianca: string; retroativo: boolean; relogio_suspeito: boolean;
  area: { lat: number; lon: number; raio_m: number } | null; avaliacao: string; resposta_protegida: string | null; autor: string | null;
  visita?: VisitaDetalhe | null;
  quem_aproximou?: Quem | null; quem_afastou?: Quem | null; encerrado_em?: string | null;
};
export type Quem = "protegida" | "submetida" | "ambos" | "indeterminado";
export type VisitaDetalhe = {
  encontrada: boolean; procurou: boolean | null; relato_procura: string; descumprimento: boolean | null; encaminhamentos: string[]; guarnicao: string | null;
};
