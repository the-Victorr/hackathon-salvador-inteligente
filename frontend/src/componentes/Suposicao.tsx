import { useState } from "react";
import { type IdSuposicao, SUPOSICOES, useMarcasSuposicao } from "../lib/suposicoes";

/** Selo "confirmar com a equipe": marca o que é suposição nossa. Tocar mostra a pergunta para a reunião. */
export function Suposicao({ id, curto = false }: { id: IdSuposicao; curto?: boolean }) {
  const visivel = useMarcasSuposicao();
  const [aberta, setAberta] = useState(false);
  if (!visivel) return null;
  const s = SUPOSICOES.find((x) => x.id === id);
  return (
    <span className="sup-envoltorio">
      <button type="button" className="sup" aria-expanded={aberta} onClick={() => setAberta((a) => !a)}>
        {curto ? "confirmar" : "confirmar com a equipe"}
      </button>
      {aberta && s && (
        <span role="note" className="sup-pergunta">
          {s.pergunta}
        </span>
      )}
    </span>
  );
}
