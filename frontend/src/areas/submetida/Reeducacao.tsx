import { useEffect, useState } from "react";
import { CalendarClock, GraduationCap } from "lucide-react";
import { api } from "../../lib/api";
import { formatarEncontro, ROTULO_PRESENCA, type Reeducacao as Dados } from "../../lib/reeducacao";
import { CARTAO, ROTULO, TITULO, TelaCelular } from "../ui";

export default function Reeducacao() {
  const [d, setD] = useState<Dados | null>(null);
  useEffect(() => {
    api<Dados>("/api/submetida/reeducacao").then(setD).catch(() => setD(null));
  }, []);
  if (!d) return <p className="text-[14px] text-suave">Carregando…</p>;
  if (d.total === 0)
    return (
      <TelaCelular>
        <h1 className={TITULO}>Reeducação</h1>
        <p className={`${CARTAO} text-[15px] text-suave`}>Nenhum encontro marcado ainda.</p>
      </TelaCelular>
    );
  const pct = d.previstos_ate_hoje ? Math.round((100 * d.realizados) / d.previstos_ate_hoje) : 0;
  return (
    <TelaCelular>
      <h1 className={TITULO}>Reeducação</h1>
      <div className={CARTAO}>
        <div className="flex items-center gap-2">
          <GraduationCap className="h-[18px] w-[18px] text-primaria" strokeWidth={1.9} aria-hidden="true" />
          <span className={ROTULO}>Seu progresso</span>
        </div>
        <p className="mt-2 text-[22px] font-semibold tracking-[-0.02em] text-texto">
          {d.realizados} de {d.previstos_ate_hoje} encontros
        </p>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-borda/60" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Presença nos encontros">
          <span className="block h-full rounded-full bg-primaria" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-2 text-[12.5px] text-suave">Programa de {d.total} encontros. Sua presença fica registrada para a equipe e para o juiz.</p>
      </div>
      {d.proximo && (
        <div className={`${CARTAO}`}>
          <div className="flex items-center gap-2">
            <CalendarClock className="h-[18px] w-[18px] text-primaria" strokeWidth={1.9} aria-hidden="true" />
            <span className={ROTULO}>Próximo encontro</span>
          </div>
          <p className="mt-2 text-[18px] font-semibold tracking-[-0.02em] text-texto">{formatarEncontro(d.proximo.inicio)}</p>
          <p className="mt-0.5 text-[15px] text-texto">{d.proximo.tema}</p>
          <p className="text-[14px] text-suave">{d.proximo.local}</p>
        </div>
      )}
      <ul className="flex list-none flex-col gap-2.5 pl-0">
        {d.encontros.map((e) => (
          <li key={e.id} className={`${CARTAO} flex items-center justify-between gap-3`}>
            <span className="min-w-0">
              <strong className="block text-[15px] text-texto">{e.tema}</strong>
              <span className="block text-[12.5px] text-suave">{formatarEncontro(e.inicio)}</span>
            </span>
            {new Date(e.inicio) < new Date() && (
              <span
                className="flex-none rounded-full px-2.5 py-0.5 text-[12px] font-semibold"
                style={{ color: e.presenca === "presente" ? "var(--cor-ok)" : e.presenca === "ausente" ? "var(--cor-alerta)" : "var(--cor-texto-suave)", boxShadow: "inset 0 0 0 1px currentColor" }}
              >
                {ROTULO_PRESENCA[e.presenca]}
              </span>
            )}
          </li>
        ))}
      </ul>
      <p className="text-[12.5px] text-suave">Participar do grupo reflexivo faz parte da medida (Lei Maria da Penha, art. 22, VI e VII).</p>
    </TelaCelular>
  );
}
