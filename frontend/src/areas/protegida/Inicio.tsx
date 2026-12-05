import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { HeartHandshake, Lightbulb, ShieldCheck } from "lucide-react";
import { api } from "../../lib/api";

type Medida = { numero: string; vara: string; raio_m: number; situacao: string };

const CARD = "rounded-[18px] border border-borda/70 bg-superficie p-5 shadow-[0_1px_2px_rgba(19,26,21,0.04),0_10px_28px_-16px_rgba(19,26,21,0.14)]";
const ROTULO = "text-[12.5px] font-semibold uppercase tracking-[0.04em] text-suave";

export default function Inicio() {
  const [m, setM] = useState<Medida | null>(null);
  useEffect(() => {
    api<Medida>("/api/protegida/minha-medida").then(setM).catch(() => setM(null));
  }, []);
  return (
    <section className="mx-auto flex w-full max-w-[460px] flex-col gap-4">
      <div className={CARD}>
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-[18px] w-[18px] text-primaria" strokeWidth={1.9} aria-hidden="true" />
          <span className={ROTULO}>Sua medida protetiva</span>
        </div>
        {m ? (
          <>
            <p className="mt-3 text-[26px] font-semibold tracking-[-0.03em] text-texto">Medida nº {m.numero}</p>
            <p className="mt-0.5 text-[14px] text-suave">{m.vara}</p>
            <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-[color-mix(in_srgb,var(--cor-ok)_14%,transparent)] px-3 py-1 text-[13px] font-semibold text-ok">
              Situação: {m.situacao}
            </p>
          </>
        ) : (
          <p className="mt-3 text-[14px] text-suave">Carregando…</p>
        )}
      </div>

      <Link
        to="/protegida/emergencia"
        className="flex items-center justify-center gap-2.5 rounded-[18px] bg-perigo px-6 py-5 text-[19px] font-semibold text-white shadow-[0_14px_30px_-14px_rgba(164,22,26,0.7)] transition-opacity hover:opacity-95"
      >
        <HeartHandshake className="h-6 w-6" strokeWidth={2} aria-hidden="true" />
        Pedir ajuda
      </Link>

      <div className={CARD}>
        <div className="flex items-center gap-2">
          <Lightbulb className="h-[18px] w-[18px] text-primaria" strokeWidth={1.9} aria-hidden="true" />
          <span className={ROTULO}>Lembretes</span>
        </div>
        <ul className="mt-3 flex list-none flex-col gap-2.5 pl-0 text-[14.5px] leading-[1.45] text-texto">
          <li className="flex gap-2.5"><span className="mt-[9px] h-1.5 w-1.5 flex-none rounded-full bg-primaria" aria-hidden="true" />Se receber um aviso, procure um lugar movimentado e seguro.</li>
          <li className="flex gap-2.5"><span className="mt-[9px] h-1.5 w-1.5 flex-none rounded-full bg-primaria" aria-hidden="true" />Você pode registrar um relato a qualquer momento.</li>
          <li className="flex gap-2.5"><span className="mt-[9px] h-1.5 w-1.5 flex-none rounded-full bg-primaria" aria-hidden="true" />Guarde o celular carregado e com você.</li>
        </ul>
      </div>
    </section>
  );
}
