import { Link, useLocation } from "react-router-dom";
import { Check, ChevronRight, Clock, MapPin } from "lucide-react";
import { formatarHora } from "../comum";
import { type ResumoSete, useGuarnicao, type VisitaGuarnicao } from "./contexto";

const contar = (n: number, um: string, varios: string) => (n === 1 ? `1 ${um}` : `${n} ${varios}`);

export function textoResumo(r: ResumoSete) {
  const partes = [];
  if (r.alertas) partes.push(contar(r.alertas, "alerta", "alertas"));
  if (r.relatos) partes.push(contar(r.relatos, "relato", "relatos"));
  if (r.visitas) partes.push(contar(r.visitas, "visita", "visitas"));
  return partes.length ? `Últimos 7 dias: ${partes.join(", ")}` : "Últimos 7 dias: sem registros";
}

function selo(v: VisitaGuarnicao) {
  if (v.destaque) return "Prioridade";
  if (v.dias_atraso) return `Atrasada ${contar(v.dias_atraso, "dia", "dias")}`;
  return "Rotina";
}

const CARD = "rounded-[18px] border border-borda/70 bg-superficie p-4 shadow-[0_1px_2px_rgba(19,26,21,0.04),0_10px_28px_-16px_rgba(19,26,21,0.14)]";

function Pendente({ v }: { v: VisitaGuarnicao }) {
  const cor = v.destaque ? "var(--cor-perigo)" : v.dias_atraso > 0 ? "var(--cor-alerta)" : "var(--cor-primaria)";
  // marcadores semânticos (hooks de teste/estilo legado); as regras .visita.extra/.atrasada só valem junto de .visita, então aqui não conflitam com o card novo
  const marca = [v.destaque && "extra", !v.destaque && v.dias_atraso > 0 && "atrasada"].filter(Boolean).join(" ");
  return (
    <Link to={`/guarnicao/visitas/${v.id}`} className={`${marca} ${CARD} block transition-transform hover:-translate-y-0.5`} style={{ boxShadow: `inset 4px 0 0 ${cor}` }}>
      <span className="flex items-center justify-between gap-2">
        <span className="text-[15.5px] font-semibold text-texto">{v.nome_assistida}</span>
        <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[12px] font-semibold" style={{ color: cor, boxShadow: "inset 0 0 0 1px currentColor" }}>
          {selo(v)}
          <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.4} aria-hidden="true" />
        </span>
      </span>
      {v.destaque && <span className="mt-1 block text-[13.5px] font-medium" style={{ color: cor }}>{v.motivo_texto}.</span>}
      <span className="mt-1 flex items-center gap-1.5 text-[13.5px] text-suave"><MapPin className="h-4 w-4 flex-none text-primaria" strokeWidth={1.9} aria-hidden="true" />{v.local_visita}</span>
      <span className="mt-1 block text-[12.5px] text-suave">{textoResumo(v.resumo_7d)}</span>
    </Link>
  );
}

export default function Visitas() {
  const { agenda } = useGuarnicao();
  const aviso = (useLocation().state as { aviso?: string } | null)?.aviso;
  if (!agenda) return <p className="carregando">Carregando…</p>;
  return (
    <section className="mx-auto flex w-full max-w-[460px] flex-col gap-3">
      {aviso && (
        <p role="status" className="rounded-[14px] bg-[color-mix(in_srgb,var(--cor-ok)_14%,transparent)] px-4 py-3 text-center text-[14px] font-semibold text-ok">
          {aviso}
        </p>
      )}
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-[28px] font-semibold tracking-[-0.03em] text-texto">Visitas de hoje</h1>
        <span className="rounded-full bg-superficie px-3 py-1 text-[13px] font-semibold text-primaria shadow-[inset_0_0_0_1px_var(--cor-borda)]">
          {agenda.feitas} de {agenda.total}
        </span>
      </div>
      {agenda.visitas.map((v) =>
        v.situacao === "pendente" ? (
          <Pendente key={v.id} v={v} />
        ) : (
          <div key={v.id} className={`${CARD} opacity-80`}>
            <span className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[15px] font-medium text-suave">
                <Check className="h-4 w-4 flex-none text-ok" strokeWidth={2.4} aria-hidden="true" />{v.nome_assistida}
              </span>
              <span className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-suave">
                {v.situacao === "feita" ? <Clock className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" /> : null}
                {v.situacao === "feita" ? `Feita ${v.concluida_em ? formatarHora(v.concluida_em) : ""}` : "Não encontrada"}
              </span>
            </span>
          </div>
        ),
      )}
      {agenda.visitas.length === 0 && <p className="text-[14px] text-suave">Nenhuma visita na agenda de hoje.</p>}
      <p className="mt-1 text-[12.5px] text-suave">Você vê só as visitas da {agenda.guarnicao.nome}. Nada fica salvo no aparelho.</p>
    </section>
  );
}
