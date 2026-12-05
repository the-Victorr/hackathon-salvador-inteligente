import { Suposicao } from "../../componentes/Suposicao";
import { SUPOSICOES } from "../../lib/suposicoes";

export default function Perguntas() {
  return (
    <section className="pilha">
      <div>
        <h1>Perguntas para a equipe</h1>
        <p className="suave">
          Montamos estas telas a partir do que é público sobre a Ronda Maria da Penha. Cada marca <Suposicao id="entrada" /> é uma suposição nossa. Queremos ouvir como é de verdade.
        </p>
      </div>
      <ol className="lista-perguntas">
        {SUPOSICOES.map((s, k) => (
          <li key={s.id} className="cartao">
            <span className="num" aria-hidden="true">
              {k + 1}
            </span>
            <div>
              <p>
                <strong>{s.pergunta}</strong>
              </p>
              <p className="suave">{`${s.suposicao} Tela: ${s.tela}.`}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
