import { type FormEvent, useEffect, useState } from "react";
import { api } from "../../lib/api";
import { formatarDataHora } from "../comum";

type Relato = { id: number; texto: string; origem: string; registrado_em: string };

export default function Relatos() {
  const [itens, setItens] = useState<Relato[]>([]);
  const [texto, setTexto] = useState("");
  const carregar = () => api<Relato[]>("/api/protegida/relatos").then(setItens).catch(() => {});
  useEffect(() => {
    carregar();
  }, []);
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (!texto.trim()) return;
    await api("/api/protegida/relatos", { method: "POST", corpo: { texto }, acao: true });
    setTexto("");
    carregar();
  };
  return (
    <section className="pilha">
      <h1>Meus relatos</h1>
      <form onSubmit={enviar} className="pilha">
        <label>
          O que aconteceu?
          <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={4} maxLength={2000} />
        </label>
        <button type="submit" className="botao-primario">
          Registrar relato
        </button>
      </form>
      <ul className="lista-cartoes">
        {itens.map((r) => (
          <li key={r.id} className="cartao">
            <span className="selo selo-relato">relato da usuária</span>
            <p>{r.texto}</p>
            <p className="nota">{formatarDataHora(r.registrado_em)}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
