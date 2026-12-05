import { useEffect, useState } from "react";
import { api } from "../../lib/api";

type Ind = { assistidas_ativas: number; visitas_realizadas_30d: number; eventos_por_tipo: Record<string, number>; tempo_ate_providencia_min: number | null };
const ROTULOS: Record<string, string> = { visita: "Visitas", evento_tecnico: "Eventos técnicos", relato: "Relatos", providencia: "Providências", violacao_confirmada: "Violações confirmadas", emergencia: "Emergências", lacuna: "Períodos sem dados" };

export default function Indicadores() {
  const [d, setD] = useState<Ind | null>(null);
  useEffect(() => {
    api<Ind>("/api/painel/indicadores", { acao: true }).then(setD).catch(() => {});
  }, []);
  if (!d) return <p className="carregando">Carregando…</p>;
  return (
    <section className="pilha">
      <h1>Indicadores (30 dias, fictícios)</h1>
      <div className="grade-numeros">
        <div className="cartao">
          <p className="rotulo-pequeno">Assistidas ativas</p>
          <p className="numero-grande">{d.assistidas_ativas}</p>
        </div>
        <div className="cartao">
          <p className="rotulo-pequeno">Visitas realizadas</p>
          <p className="numero-grande">{d.visitas_realizadas_30d}</p>
        </div>
        <div className="cartao">
          <p className="rotulo-pequeno">Tempo até a 1ª providência</p>
          <p className="numero-grande">{d.tempo_ate_providencia_min === null ? "—" : `${d.tempo_ate_providencia_min} min`}</p>
        </div>
      </div>
      <div className="cartao">
        <p className="rotulo-pequeno">Registros por tipo</p>
        <ul className="lista-simples">
          {Object.entries(d.eventos_por_tipo).map(([tipo, n]) => (
            <li key={tipo}>
              {ROTULOS[tipo] ?? tipo}: {n}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
