import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../lib/api";
import { rotuloMedida } from "../../lib/medida";
import { formatarHora } from "../comum";
import { useAoAtualizar } from "./contexto";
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

export default function Hoje() {
  const [d, setD] = useState<Hoje | null>(null);
  const carregar = useCallback((acao = false) => api<Hoje>("/api/painel/hoje", { acao }).then(setD).catch(() => {}), []);
  useEffect(() => {
    carregar(true);
  }, [carregar]);
  useAoAtualizar(() => carregar());
  if (!d) return <p className="carregando">Carregando…</p>;
  const preparar = d.comunicacoes_a_preparar ?? [];
  return (
    <section className="pilha">
      {d.emergencias_abertas.length > 0 && (
        <div className="fila-emergencias" role="alert">
          {d.emergencias_abertas.map((e) => (
            <Link key={e.id} to={`/painel/casos/${e.medida_id}?emergencia=${e.id}`} className="cartao-emergencia">
              <strong>Emergência aberta</strong> · caso {e.numero} · {formatarHora(e.ocorrido_em)} · abrir caso
            </Link>
          ))}
        </div>
      )}
      <h1>Hoje</h1>
      <div className="grade-3">
        <Link to="/painel/medidas-recebidas" className="cartao link-cartao">
          <p className="rotulo-pequeno">Medidas aguardando início</p>
          <p className="numero-grande">{d.medidas_aguardando ?? 0}</p>
          <p className="nota">Chegaram da Justiça e ainda não têm acompanhamento.</p>
        </Link>
        <Link to="/painel/comunicacoes" className="cartao link-cartao">
          <p className="rotulo-pequeno">Comunicações a preparar</p>
          <p className="numero-grande">{preparar.length}</p>
          {preparar.map((c) => (
            <p key={c.numero} className="nota">
              {rotuloMedida(c.numero)}: {c.motivo === "violacao" ? "violação confirmada." : "sinais de descumprimento em visita."}
            </p>
          ))}
        </Link>
        <Link to="/painel/visitas" className="cartao link-cartao">
          <p className="rotulo-pequeno">Visitas de hoje</p>
          <p className="numero-grande">
            {d.visitas_feitas} de {d.visitas_planejadas}
          </p>
          <p className="nota">{notaVisitas(d.extras_alerta ?? 0, d.atrasadas ?? 0)}</p>
        </Link>
      </div>
      {(d.por_guarnicao ?? []).length > 0 && (
        <div className="cartao">
          <div className="entre">
            <p className="rotulo-pequeno">Visitas por guarnição</p>
            <span className="nota">O sistema sugere a ordem. A equipe decide.</span>
          </div>
          <div className="grade-3">
            {(d.por_guarnicao ?? []).map((g) => (
              <div key={g.id} className="coluna">
                <div className="entre">
                  <strong>{g.nome}</strong>
                  <span className="selo">
                    {g.feitas} de {g.total}
                  </span>
                </div>
                <div className="barra" aria-hidden="true">
                  <span style={{ width: `${g.total ? Math.round((100 * g.feitas) / g.total) : 0}%` }} />
                </div>
                {notaGuarnicao(g) && <p className="nota">{notaGuarnicao(g)}</p>}
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="grade-2">
        <div className="cartao">
          <p className="rotulo-pequeno">Eventos técnicos</p>
          <p className="numero-grande">{d.eventos_tecnicos}</p>
          <p className="nota">Aproximações detectadas, aguardando avaliação.</p>
        </div>
        <div className="cartao">
          <p className="rotulo-pequeno">Relatos</p>
          <p className="numero-grande">{d.relatos}</p>
        </div>
      </div>
      <div className="cartao">
        <p className="rotulo-pequeno">Rota da guarnição (fictícia)</p>
        <MapaEvento rota={d.rota} />
      </div>
    </section>
  );
}
