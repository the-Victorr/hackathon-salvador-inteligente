import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import { formatarEncontro, ROTULO_PRESENCA, type Reeducacao as Dados } from "../../lib/reeducacao";

export default function Reeducacao() {
  const [d, setD] = useState<Dados | null>(null);
  useEffect(() => {
    api<Dados>("/api/submetida/reeducacao").then(setD).catch(() => setD(null));
  }, []);
  if (!d) return <p className="suave">Carregando…</p>;
  if (d.total === 0)
    return (
      <section className="pilha">
        <h1>Reeducação</h1>
        <p className="cartao">Nenhum encontro marcado ainda.</p>
      </section>
    );
  const pct = d.previstos_ate_hoje ? Math.round((100 * d.realizados) / d.previstos_ate_hoje) : 0;
  return (
    <section className="pilha">
      <h1>Reeducação</h1>
      <div className="cartao pilha-compacta">
        <p className="rotulo-pequeno">Seu progresso</p>
        <p className="destaque">
          {d.realizados} de {d.previstos_ate_hoje} encontros
        </p>
        <div className="barra-progresso" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Presença nos encontros">
          <span style={{ width: `${pct}%` }} />
        </div>
        <p className="nota">Programa de {d.total} encontros. Sua presença fica registrada para a equipe e para o juiz.</p>
      </div>
      {d.proximo && (
        <div className="cartao cartao-proximo">
          <p className="rotulo-pequeno">Próximo encontro</p>
          <p className="destaque">{formatarEncontro(d.proximo.inicio)}</p>
          <p>{d.proximo.tema}</p>
          <p className="suave">{d.proximo.local}</p>
        </div>
      )}
      <ul className="lista-cartoes">
        {d.encontros.map((e) => (
          <li key={e.id} className="cartao linha-encontro">
            <span>
              <strong>{e.tema}</strong>
              <span className="nota">{formatarEncontro(e.inicio)}</span>
            </span>
            {new Date(e.inicio) < new Date() && (
              <span className={`selo ${e.presenca === "presente" ? "selo-ok" : e.presenca === "ausente" ? "selo-alerta" : ""}`}>{ROTULO_PRESENCA[e.presenca]}</span>
            )}
          </li>
        ))}
      </ul>
      <p className="nota">Participar do grupo reflexivo faz parte da medida (Lei Maria da Penha, art. 22, VI e VII).</p>
    </section>
  );
}
