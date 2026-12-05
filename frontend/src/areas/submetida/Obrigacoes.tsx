import { useEffect, useState } from "react";
import { FileText, Info } from "lucide-react";
import { api } from "../../lib/api";

type Obrigacoes = { numero: string; vara: string; raio_m: number; obrigacoes: string[] };

const CARD = "rounded-[18px] border border-borda/70 bg-superficie p-5 shadow-[0_1px_2px_rgba(19,26,21,0.04),0_10px_28px_-16px_rgba(19,26,21,0.14)]";

export default function Obrigacoes() {
  const [d, setD] = useState<Obrigacoes | null>(null);
  useEffect(() => {
    api<Obrigacoes>("/api/submetida/obrigacoes").then(setD).catch(() => setD(null));
  }, []);
  return (
    <section className="mx-auto flex w-full max-w-[460px] flex-col gap-4">
      <h1 className="text-[28px] font-semibold tracking-[-0.03em] text-texto">Minhas obrigações</h1>
      {d ? (
        <>
          <div className={`${CARD} flex items-center gap-3`}>
            <span className="grid h-10 w-10 flex-none place-items-center rounded-full bg-fundo text-primaria">
              <FileText className="h-[18px] w-[18px]" strokeWidth={1.9} aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block text-[12.5px] font-semibold uppercase tracking-[0.04em] text-suave">Medida nº {d.numero}</span>
              <span className="block text-[14px] text-suave">{d.vara}</span>
            </span>
          </div>
          <ol className="flex list-none flex-col gap-2.5 pl-0" aria-label="Obrigações da medida">
            {d.obrigacoes.map((o, i) => (
              <li key={o} className={`${CARD} flex items-start gap-3`}>
                <span className="grid h-6 w-6 flex-none place-items-center rounded-full bg-primaria text-[12px] font-bold text-white" aria-hidden="true">{i + 1}</span>
                <span className="text-[15px] leading-[1.4] text-texto">{o}</span>
              </li>
            ))}
          </ol>
          <p className="flex items-start gap-2 text-[13.5px] leading-[1.45] text-suave">
            <Info className="mt-0.5 h-4 w-4 flex-none text-primaria" strokeWidth={2} aria-hidden="true" />
            Se você receber um aviso, afaste-se. O aviso não informa onde a outra pessoa está.
          </p>
        </>
      ) : (
        <p className="text-[14px] text-suave">Carregando…</p>
      )}
    </section>
  );
}
