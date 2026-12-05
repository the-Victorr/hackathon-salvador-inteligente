import { useEffect, useState } from "react";
import { api } from "../../lib/api";

export default function Historico() {
  const [itens, setItens] = useState<{ data: string }[]>([]);
  useEffect(() => {
    api<{ data: string }[]>("/api/submetida/avisos").then(setItens).catch(() => {});
  }, []);
  const formatar = (iso: string) => iso.split("-").reverse().join("/");
  return (
    <section className="pilha">
      <h1>Avisos recebidos</h1>
      <p className="suave">Só a data de cada aviso.</p>
      {itens.length === 0 ? (
        <p className="cartao">Nenhum aviso.</p>
      ) : (
        <ul className="lista-cartoes">
          {itens.map((i, k) => (
            <li key={`${i.data}-${k}`} className="cartao">
              {formatar(i.data)}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
