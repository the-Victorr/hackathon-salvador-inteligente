import { createContext, useContext } from "react";

export const ConexaoContexto = createContext<{ conectado: boolean }>({ conectado: false });
export const useConexao = () => useContext(ConexaoContexto);

export function formatarHora(iso: string) {
  return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}
export function formatarDataHora(iso: string) {
  return new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}
