import { type FormEvent, useState } from "react";
import { api } from "../../lib/api";

export default function Relato() {
  const [texto, setTexto] = useState("");
  const [ok, setOk] = useState(false);
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (!texto.trim()) return;
    await api("/api/submetida/relatos", { method: "POST", corpo: { texto }, acao: true });
    setTexto("");
    setOk(true);
  };
  return (
    <section className="pilha">
      <h1>Registrar explicação</h1>
      <span className="selo selo-relato">relato da pessoa submetida — não serve como prova</span>
      <form onSubmit={enviar} className="pilha">
        <label>
          O que aconteceu?
          <textarea value={texto} onChange={(e) => { setTexto(e.target.value); setOk(false); }} rows={4} maxLength={2000} />
        </label>
        <button type="submit" className="botao-primario">
          Registrar relato
        </button>
      </form>
      {ok && (
        <p className="cartao selo-ok-forte" role="status">
          Relato registrado.
        </p>
      )}
    </section>
  );
}
