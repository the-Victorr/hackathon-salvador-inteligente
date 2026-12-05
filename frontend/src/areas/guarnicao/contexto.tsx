import { createContext, useContext } from "react";

export type ResumoSete = { alertas: number; relatos: number; visitas: number };
export type VisitaGuarnicao = {
  id: number; numero: string; nome_assistida: string; local_visita: string; motivo: string; motivo_texto: string; destaque: boolean;
  situacao: string; dias_atraso: number; concluida_em: string | null; resumo_7d: ResumoSete;
};
export type Agenda = { guarnicao: { nome: string; viatura: string; integrantes: string }; feitas: number; total: number; visitas: VisitaGuarnicao[] };

/** Agenda da guarnição carregada no layout. Fica só na memória da tela: nada é salvo no aparelho. */
export const GuarnicaoContexto = createContext<{ agenda: Agenda | null; recarregar: () => void }>({ agenda: null, recarregar: () => {} });
export const useGuarnicao = () => useContext(GuarnicaoContexto);
