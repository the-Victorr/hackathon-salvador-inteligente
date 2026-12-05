import { useSyncExternalStore } from "react";

export type IdSuposicao = "entrada" | "risco" | "frequencia" | "divisao" | "perguntas_visita" | "comunicacao" | "rede";

/** Tudo o que a demo supõe sobre a rotina da equipe de acompanhamento. Alimenta os selos e a página "Perguntas para a equipe". */
export const SUPOSICOES: { id: IdSuposicao; pergunta: string; suposicao: string; tela: string }[] = [
  { id: "entrada", pergunta: "Como a medida chega até vocês?", suposicao: "Supomos uma fila de medidas deferidas pela Justiça, que a equipe busca ou recebe.", tela: "Medidas recebidas" },
  { id: "risco", pergunta: "Como vocês classificam o risco de cada assistida?", suposicao: "Supomos três níveis (alto, médio, baixo).", tela: "Iniciar acompanhamento" },
  { id: "frequencia", pergunta: "De quanto em quanto tempo cada assistida é visitada?", suposicao: "Supomos 2, 7 e 15 dias conforme o risco.", tela: "Iniciar acompanhamento e Visitas do dia" },
  { id: "divisao", pergunta: "Como as guarnições dividem as assistidas?", suposicao: "Supomos uma guarnição responsável por assistida, com reatribuição no dia.", tela: "Visitas do dia" },
  { id: "perguntas_visita", pergunta: "O que a guarnição pergunta e anota em cada visita?", suposicao: "Supomos 5 perguntas curtas.", tela: "celular da guarnição" },
  { id: "comunicacao", pergunta: "Como é feita a comunicação de descumprimento à Justiça hoje?", suposicao: "Supomos um ofício montado a partir dos registros.", tela: "Montar comunicação" },
  { id: "rede", pergunta: "Com quais serviços da rede vocês mais encaminham?", suposicao: "Supomos CREAS, CRAS, centro de atendimento à mulher e Defensoria.", tela: "celular da guarnição" },
];

const CHAVE = "guarda:marcas";
let valor: boolean | null = null;
const ouvintes = new Set<() => void>();

/** Preferência só deste navegador (do apresentador). Sem armazenamento, fica ligada. */
export function marcasVisiveis(): boolean {
  if (valor === null) {
    try {
      valor = window.localStorage.getItem(CHAVE) !== "0";
    } catch {
      valor = true;
    }
  }
  return valor;
}

export function definirMarcasVisiveis(v: boolean): void {
  valor = v;
  try {
    window.localStorage.setItem(CHAVE, v ? "1" : "0");
  } catch {
    /* sem armazenamento: vale só nesta aba */
  }
  ouvintes.forEach((f) => f());
}

const assinar = (f: () => void) => {
  ouvintes.add(f);
  return () => {
    ouvintes.delete(f);
  };
};

export function useMarcasSuposicao(): boolean {
  return useSyncExternalStore(assinar, marcasVisiveis, () => true);
}
