import { useEffect, useState } from "react";
import { api } from "../../lib/api";

type Obrigacoes = { numero: string; vara: string; raio_m: number; obrigacoes: string[] };

export default function Obrigacoes() {
  const [d, setD] = useState<Obrigacoes | null>(null);
  useEffect(() => {
    api<Obrigacoes>("/api/submetida/obrigacoes").then(setD).catch(() => setD(null));
  }, []);
  return (
    <section className="pilha">
      <h1>Minhas obrigações</h1>
      {d ? (
        <>
          <div className="cartao">
            <p className="rotulo-pequeno">Medida nº {d.numero}</p>
            <p className="suave">{d.vara}</p>
          </div>
          <ol className="lista-obrigacoes">
            {d.obrigacoes.map((o) => (
              <li key={o} className="cartao">
                {o}
              </li>
            ))}
          </ol>
          <p className="nota">Se você receber um aviso, afaste-se. O aviso não informa onde a outra pessoa está.</p>
        </>
      ) : (
        <p className="suave">Carregando…</p>
      )}
    </section>
  );
}
