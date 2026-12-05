import { useLocation, useNavigate } from "react-router-dom";
import { Info } from "lucide-react";

/** Mostra só o texto recebido do servidor. Sem mapa, distância, direção ou hora. */
export default function Aviso() {
  const navegar = useNavigate();
  const texto = (useLocation().state as { texto?: string } | null)?.texto ?? "";
  return (
    <section className="mx-auto flex min-h-[70dvh] w-full max-w-[460px] flex-col items-center justify-center gap-5 px-2 text-center" aria-live="assertive">
      <span className="grid h-16 w-16 place-items-center rounded-full bg-fundo text-texto">
        <Info className="h-8 w-8" strokeWidth={1.9} aria-hidden="true" />
      </span>
      <h1 className="text-[26px] font-semibold tracking-[-0.03em] text-texto">Aviso da medida</h1>
      <p className="max-w-[36ch] text-[19px] leading-[1.4] text-texto">{texto}</p>
      <button type="button" className="mt-2 w-full rounded-[18px] bg-primaria px-6 py-4 text-[17px] font-semibold text-white transition-opacity hover:opacity-95" onClick={() => navegar("/submetida", { replace: true })}>
        Entendi
      </button>
    </section>
  );
}
