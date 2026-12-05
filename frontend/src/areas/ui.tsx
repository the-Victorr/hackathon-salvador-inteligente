import type { ReactNode } from "react";

/** Estilo compartilhado das telas de celular (protegida, submetida, guarnição),
    na mesma linguagem do painel: cards arredondados, tokens da identidade. */
export const CARTAO =
  "rounded-[18px] border border-borda/70 bg-superficie p-5 shadow-[0_1px_2px_rgba(19,26,21,0.04),0_10px_28px_-16px_rgba(19,26,21,0.14)]";
export const ROTULO = "text-[12.5px] font-semibold uppercase tracking-[0.04em] text-suave";
export const TITULO = "text-[28px] font-semibold tracking-[-0.03em] text-texto";

export function TelaCelular({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`mx-auto flex w-full max-w-[460px] flex-col gap-4 ${className}`}>{children}</section>;
}
