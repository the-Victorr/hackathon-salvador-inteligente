import { useCallback, useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Activity, Clock, ShieldAlert, Users } from "lucide-react";
import { api } from "../../lib/api";
import { ErroPainel } from "./ErroPainel";

type Ind = { assistidas_ativas: number; visitas_realizadas_30d: number; eventos_por_tipo: Record<string, number>; tempo_ate_providencia_min: number | null };
type CasoItem = { id: number; prioridade: string };
const ROTULOS: Record<string, string> = { visita: "Visitas", evento_tecnico: "Eventos técnicos", relato: "Relatos", providencia: "Providências", violacao_confirmada: "Violações confirmadas", emergencia: "Emergências", lacuna: "Períodos sem dados" };

// Cores do medidor, escopadas aqui (não mexem nos tokens globais). O "Médio"
// usa um âmbar próprio, mais claro, para separar bem do vermelho do "Alto".
const RISCOS = [
  { chave: "alta", rotulo: "Alto", cor: "var(--cor-perigo)" },
  { chave: "media", rotulo: "Médio", cor: "#c2740a" },
  { chave: "baixa", rotulo: "Baixo", cor: "var(--cor-ok)" },
];
const E_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];
const CARD = "rounded-[20px] border border-borda/70 bg-superficie p-5 shadow-[0_1px_2px_rgba(19,26,21,0.04),0_10px_28px_-16px_rgba(19,26,21,0.14)]";
const ROTULO = "text-[13px] font-semibold uppercase tracking-[0.04em] text-suave";
const NUMERO = "mt-2 text-[40px] font-semibold leading-none tracking-[-0.04em] text-texto";

type PorRisco = { chave: string; rotulo: string; cor: string; n: number };

function Medidor({ dist, total }: { dist: PorRisco[]; total: number }) {
  const reduzir = useReducedMotion();
  const base = total || 1;
  let at = 0;
  const segs = dist.map((r) => {
    const len = (r.n / base) * 100;
    const s = { ...r, len, off: -at };
    at += len;
    return s;
  });
  const altoPct = Math.round(((dist.find((r) => r.chave === "alta")?.n ?? 0) / base) * 100);
  const D = "M32 120a98 98 0 0 1 196 0";
  return (
    <div className="relative mx-auto grid w-full max-w-[290px] place-items-end">
      <svg viewBox="0 0 260 142" className="h-auto w-full overflow-visible" aria-hidden="true">
        <path d={D} pathLength={100} fill="none" strokeWidth={40} strokeLinecap="round" style={{ stroke: "var(--cor-borda)" }} />
        {[...segs].reverse().map((s) => (
          <motion.path key={s.chave} d={D} pathLength={100} fill="none" strokeWidth={40} strokeLinecap="round" style={{ stroke: s.cor }}
            initial={reduzir ? false : { strokeDasharray: "0 100" }} animate={{ strokeDasharray: `${s.len} 100`, strokeDashoffset: s.off, opacity: s.len < 0.5 ? 0 : 1 }}
            transition={{ duration: 1.1, ease: E_OUT }} />
        ))}
      </svg>
      <p className="absolute inset-x-0 bottom-0 grid justify-items-center">
        <span className="text-[44px] font-semibold leading-none tracking-[-0.05em] text-texto">{altoPct}%</span>
        <span className="mt-1 text-[13px] text-suave">em prioridade alta</span>
      </p>
    </div>
  );
}

function CartaoNumero({ rotulo, valor, Icon }: { rotulo: string; valor: React.ReactNode; Icon: typeof Users }) {
  const reduzir = useReducedMotion();
  return (
    <motion.div className={`${CARD} flex min-h-[140px] flex-col`} initial={reduzir ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: E_OUT }}>
      <div className="flex items-start justify-between gap-2.5">
        <span className={ROTULO}>{rotulo}</span>
        <span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-fundo text-primaria"><Icon className="h-[18px] w-[18px]" strokeWidth={1.9} /></span>
      </div>
      <span className={`${NUMERO} mt-auto pt-3`}>{valor}</span>
    </motion.div>
  );
}

export default function Indicadores() {
  const reduzir = useReducedMotion();
  const [d, setD] = useState<Ind | null>(null);
  const [casos, setCasos] = useState<CasoItem[]>([]);
  const [erro, setErro] = useState(false);
  const carregar = useCallback(() => {
    setErro(false);
    return Promise.all([
      api<Ind>("/api/painel/indicadores", { acao: true }).then(setD),
      api<CasoItem[]>("/api/painel/casos").then(setCasos).catch(() => {}),
    ]).catch(() => setErro(true));
  }, []);
  useEffect(() => {
    carregar();
  }, [carregar]);
  if (erro && !d) return <ErroPainel aoTentar={() => carregar()} />;
  if (!d) return <p className="carregando">Carregando…</p>;

  const total = casos.length;
  const dist: PorRisco[] = RISCOS.map((r) => ({ ...r, n: casos.filter((c) => c.prioridade === r.chave).length }));

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-[32px] font-semibold leading-[1.1] tracking-[-0.035em] text-texto">Indicadores (30 dias, fictícios)</h1>

      <div className="grid gap-4 md:grid-cols-3">
        <CartaoNumero rotulo="Assistidas ativas" valor={d.assistidas_ativas} Icon={Users} />
        <CartaoNumero rotulo="Visitas realizadas" valor={d.visitas_realizadas_30d} Icon={Activity} />
        <CartaoNumero rotulo="Tempo até a 1ª providência" valor={d.tempo_ate_providencia_min === null ? "—" : `${d.tempo_ate_providencia_min} min`} Icon={Clock} />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className={`${CARD} flex flex-col`}>
          <span className="inline-flex items-center gap-2 text-[17px] font-semibold tracking-[-0.02em] text-texto">
            <ShieldAlert className="h-[18px] w-[18px] text-primaria" strokeWidth={1.9} /> Distribuição de risco
          </span>
          <div className="mt-2">
            <Medidor dist={dist} total={total} />
          </div>
          <ul className="mt-5 flex list-none flex-wrap justify-center gap-x-4 gap-y-2 pl-0 text-[13px] text-suave">
            {dist.map((r) => (
              <li key={r.chave} className="inline-flex items-center gap-2">
                <span className="h-3.5 w-3.5 rounded-full" style={{ background: r.cor }} />
                {r.rotulo}: {r.n}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-center text-[12.5px] text-suave">
            {total > 0 ? `Derivado da prioridade das ${total} assistidas ativas.` : "Sem assistidas ativas para calcular."}
          </p>
        </div>

        <div className={`${CARD} flex flex-col`}>
          <span className={ROTULO}>Registros por tipo</span>
          <ul className="mt-4 grid list-none gap-2.5 pl-0">
            {Object.entries(d.eventos_por_tipo).map(([tipo, n]) => {
              const max = Math.max(1, ...Object.values(d.eventos_por_tipo));
              return (
                <li key={tipo} className="grid gap-1">
                  <span className="text-[14px] text-texto">{ROTULOS[tipo] ?? tipo}: {n}</span>
                  <span className="h-1.5 overflow-hidden rounded-full bg-borda/60" aria-hidden="true">
                    <motion.span className="block h-full rounded-full bg-primaria" initial={reduzir ? false : { width: 0 }} animate={{ width: `${Math.round((100 * n) / max)}%` }}
                      transition={{ duration: 0.7, ease: E_OUT }} />
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
