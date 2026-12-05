import { WifiOff } from "lucide-react";

/** Estado de erro de carregamento: deixa claro que o dado não chegou (em vez de
    ficar preso em "Carregando…") e oferece tentar de novo. */
export function ErroPainel({ aoTentar }: { aoTentar: () => void }) {
  return (
    <div
      role="alert"
      className="mx-auto mt-6 flex max-w-[420px] flex-col items-center gap-3 rounded-[20px] border border-borda/70 bg-superficie p-8 text-center shadow-[0_10px_28px_-16px_rgba(19,26,21,0.14)]"
    >
      <span className="grid h-12 w-12 place-items-center rounded-full bg-fundo text-perigo">
        <WifiOff className="h-6 w-6" strokeWidth={1.9} />
      </span>
      <p className="text-[16px] font-semibold text-texto">Não foi possível carregar os dados</p>
      <p className="text-[13.5px] text-suave">Verifique a conexão. O painel não está mostrando dados atualizados.</p>
      <button
        type="button"
        onClick={aoTentar}
        className="mt-1 rounded-full bg-primaria px-5 py-2.5 text-[14px] font-semibold text-white transition-opacity hover:opacity-90"
      >
        Tentar de novo
      </button>
    </div>
  );
}
