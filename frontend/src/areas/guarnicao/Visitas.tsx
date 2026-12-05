import { Link, useLocation } from "react-router-dom";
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

function Pendente({ v }: { v: VisitaGuarnicao }) {
  const classe = ["visita", v.destaque && "extra", !v.destaque && v.dias_atraso > 0 && "atrasada"].filter(Boolean).join(" ");
  return (
    <Link to={`/guarnicao/visitas/${v.id}`} className={classe}>
      <span className="entre">
        <span className="nome">{v.nome_assistida}</span>
        <span className={`selo ${v.destaque ? "selo-alerta" : ""}`}>{selo(v)}</span>
      </span>
      {v.destaque && <span className="motivo">{v.motivo_texto}.</span>}
      <span className="motivo">{v.local_visita}</span>
      <span className="nota">{textoResumo(v.resumo_7d)}</span>
    </Link>
  );
}

export default function Visitas() {
  const { agenda } = useGuarnicao();
  const aviso = (useLocation().state as { aviso?: string } | null)?.aviso;
  if (!agenda) return <p className="carregando">Carregando…</p>;
  return (
    <section className="pilha">
      {aviso && (
        <p role="status" className="selo-ok-forte">
          {aviso}
        </p>
      )}
      <div className="entre">
        <h1>Visitas de hoje</h1>
        <span className="selo">
          {agenda.feitas} de {agenda.total}
        </span>
      </div>
      {agenda.visitas.map((v) =>
        v.situacao === "pendente" ? (
          <Pendente key={v.id} v={v} />
        ) : (
          <div key={v.id} className="visita feita">
            <span className="entre">
              <span className="nome">{v.nome_assistida}</span>
              <span className="selo">{v.situacao === "feita" ? `Feita ${v.concluida_em ? formatarHora(v.concluida_em) : ""}` : "Não encontrada"}</span>
            </span>
          </div>
        ),
      )}
      {agenda.visitas.length === 0 && <p className="suave">Nenhuma visita na agenda de hoje.</p>}
      <p className="nota">Você vê só as visitas da {agenda.guarnicao.nome}. Nada fica salvo no aparelho.</p>
    </section>
  );
}
