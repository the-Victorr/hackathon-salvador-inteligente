import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "motion/react";
import { AlertTriangle, ArrowUpRight, FileText, Inbox, MapPin, Radio, ShieldAlert, Users } from "lucide-react";
import { api } from "../../lib/api";
import { rotuloMedida } from "../../lib/medida";
import { formatarHora } from "../comum";
import { useAoAtualizar } from "./contexto";
import { ErroPainel } from "./ErroPainel";
import MapaEvento from "./MapaEvento";

type PorGuarnicao = { id: number; nome: string; feitas: number; total: number; extras_pendentes: number; atrasadas: number; maior_atraso: number };
type Hoje = {
  visitas_planejadas: number; visitas_feitas: number; rota: [number, number][]; eventos_tecnicos: number; relatos: number;
  emergencias_abertas: { id: number; medida_id: number; numero: string; ocorrido_em: string }[];
  medidas_aguardando?: number; comunicacoes_a_preparar?: { numero: string; motivo: string }[];
  extras_alerta?: number; atrasadas?: number; por_guarnicao?: PorGuarnicao[];
};

const plural = (n: number, um: string, varios: string) => (n === 1 ? `1 ${um}` : `${n} ${varios}`);

function notaVisitas(extras: number, atrasadas: number) {
  const partes = [];
  if (extras) partes.push(plural(extras, "extra puxada por alerta", "extras puxadas por alerta"));
  if (atrasadas) partes.push(plural(atrasadas, "atrasada", "atrasadas"));
  return partes.join(" · ");
}

function notaGuarnicao(g: PorGuarnicao) {
  const partes = [];
  if (g.extras_pendentes) partes.push(plural(g.extras_pendentes, "extra pendente", "extras pendentes"));
  if (g.atrasadas) partes.push(`${plural(g.atrasadas, "atrasada", "atrasadas")} (${plural(g.maior_atraso, "dia", "dias")})`);
  return partes.join(" · ");
}

const CARD = "relative block rounded-[20px] border border-borda/70 bg-superficie p-5 shadow-[0_1px_2px_rgba(19,26,21,0.04),0_10px_28px_-16px_rgba(19,26,21,0.14)]";
const ROTULO = "text-[13px] font-semibold uppercase tracking-[0.04em] text-suave";
const NUMERO = "mt-2 text-[40px] font-semibold leading-none tracking-[-0.04em] text-texto";

function StatLink({ to, rotulo, valor, nota, Icon, hero = false, children }: {
  to: string; rotulo: string; valor: React.ReactNode; nota?: React.ReactNode; Icon: typeof Inbox; hero?: boolean; children?: React.ReactNode;
}) {
  const reduzir = useReducedMotion();
  return (
    <motion.div initial={reduzir ? false : { opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}>
      <Link
        to={to}
        className={`${CARD} flex min-h-[150px] flex-col transition-transform hover:-translate-y-0.5 ${
          hero ? "border-transparent !bg-primaria text-white shadow-[0_14px_30px_-16px_rgba(31,78,95,0.7)]" : ""
        }`}
      >
        <div className="flex items-start justify-between gap-2.5">
          <span className={hero ? "text-[13px] font-semibold uppercase tracking-[0.04em] text-white/80" : ROTULO}>{rotulo}</span>
          <span
            className={`grid h-9 w-9 flex-none place-items-center rounded-full ${
              hero ? "bg-white/15 text-white" : "bg-fundo text-primaria"
            }`}
          >
            <Icon className="h-[18px] w-[18px]" strokeWidth={1.9} />
          </span>
        </div>
        <span className={`${NUMERO} ${hero ? "!text-white" : ""} mt-auto pt-3`}>{valor}</span>
        {nota ? <span className={`mt-1 text-[13px] ${hero ? "text-white/80" : "text-suave"}`}>{nota}</span> : null}
        {children}
        <ArrowUpRight className={`absolute bottom-4 right-4 h-4 w-4 ${hero ? "text-white/60" : "text-suave/50"}`} />
      </Link>
    </motion.div>
  );
}

export default function Hoje() {
  const reduzir = useReducedMotion();
  const [d, setD] = useState<Hoje | null>(null);
  const [erro, setErro] = useState(false);
  const carregar = useCallback(
    (acao = false) => api<Hoje>("/api/painel/hoje", { acao }).then((r) => { setD(r); setErro(false); }).catch(() => setErro(true)),
    [],
  );
  useEffect(() => {
    carregar(true);
  }, [carregar]);
  useAoAtualizar(() => carregar());
  if (erro && !d) return <ErroPainel aoTentar={() => carregar(true)} />;
  if (!d) return <p className="carregando">Carregando…</p>;
  const preparar = d.comunicacoes_a_preparar ?? [];
  const guarnicoes = d.por_guarnicao ?? [];

  return (
    <section className="flex flex-col gap-4">
      {d.emergencias_abertas.length > 0 && (
        <div className="grid gap-2" role="alert">
          {d.emergencias_abertas.map((e) => (
            <Link
              key={e.id}
              to={`/painel/casos/${e.medida_id}?emergencia=${e.id}`}
              className="flex items-center gap-3 rounded-[16px] border border-perigo/30 bg-perigo px-4 py-3 text-white shadow-[0_10px_24px_-12px_rgba(164,22,26,0.6)]"
            >
              <span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-white/15">
                <ShieldAlert className="h-5 w-5" />
              </span>
              <span className="text-[14.5px]">
                <strong>Emergência aberta</strong> · caso {e.numero} · {formatarHora(e.ocorrido_em)} · abrir caso
              </span>
              <ArrowUpRight className="ml-auto h-4 w-4 flex-none opacity-80" />
            </Link>
          ))}
        </div>
      )}

      <h1 className="text-[32px] font-semibold leading-[1.1] tracking-[-0.035em] text-texto">Hoje</h1>

      <div className="grid gap-4 md:grid-cols-3">
        <StatLink to="/painel/medidas-recebidas" rotulo="Medidas aguardando início" valor={d.medidas_aguardando ?? 0}
          nota="Chegaram da Justiça e ainda não têm acompanhamento." Icon={Inbox} hero />
        <StatLink to="/painel/comunicacoes" rotulo="Comunicações a preparar" valor={preparar.length} Icon={FileText}>
          {preparar.map((c) => (
            <span key={c.numero} className="mt-1 block text-[13px] text-suave">
              {rotuloMedida(c.numero)}: {c.motivo === "violacao" ? "violação confirmada." : "sinais de descumprimento em visita."}
            </span>
          ))}
        </StatLink>
        <StatLink to="/painel/visitas" rotulo="Visitas de hoje" valor={`${d.visitas_feitas} de ${d.visitas_planejadas}`}
          nota={notaVisitas(d.extras_alerta ?? 0, d.atrasadas ?? 0)} Icon={Users} />
      </div>

      {guarnicoes.length > 0 && (
        <div className={CARD}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-[17px] font-semibold tracking-[-0.02em] text-texto">
              <Users className="h-[18px] w-[18px] text-primaria" strokeWidth={1.9} /> Visitas por guarnição
            </span>
            <span className="text-[13px] text-suave">O sistema sugere a ordem. A equipe decide.</span>
          </div>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            {guarnicoes.map((g) => {
              const pct = g.total ? Math.round((100 * g.feitas) / g.total) : 0;
              return (
                <div key={g.id} className="rounded-[14px] bg-fundo p-4">
                  <div className="flex items-center justify-between gap-2">
                    <strong className="text-[14.5px] text-texto">{g.nome}</strong>
                    <span className="rounded-full bg-superficie px-2.5 py-0.5 text-[12.5px] font-semibold text-primaria shadow-[inset_0_0_0_1px_var(--cor-borda)]">
                      {g.feitas} de {g.total}
                    </span>
                  </div>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-borda/60" aria-hidden="true">
                    <motion.span className="block h-full rounded-full bg-primaria" initial={reduzir ? false : { width: 0 }} animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }} />
                  </div>
                  {notaGuarnicao(g) && <p className="mt-2 text-[13px] text-suave">{notaGuarnicao(g)}</p>}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <div className={CARD}>
          <div className="flex items-start justify-between gap-2.5">
            <span className={ROTULO}>Eventos técnicos</span>
            <span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-fundo text-primaria"><Radio className="h-[18px] w-[18px]" strokeWidth={1.9} /></span>
          </div>
          <p className={NUMERO}>{d.eventos_tecnicos}</p>
          <p className="mt-1 text-[13px] text-suave">Aproximações detectadas, aguardando avaliação.</p>
        </div>
        <div className={CARD}>
          <div className="flex items-start justify-between gap-2.5">
            <span className={ROTULO}>Relatos</span>
            <span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-fundo text-primaria"><AlertTriangle className="h-[18px] w-[18px]" strokeWidth={1.9} /></span>
          </div>
          <p className={NUMERO}>{d.relatos}</p>
        </div>
      </div>

      <div className={CARD}>
        <span className="inline-flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[0.04em] text-suave">
          <MapPin className="h-4 w-4 text-primaria" strokeWidth={2} /> Rota da guarnição (fictícia)
        </span>
        <div className="mt-3">
          <MapaEvento rota={d.rota} />
        </div>
      </div>
    </section>
  );
}
