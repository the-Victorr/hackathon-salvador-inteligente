import { type FormEvent, useState } from "react";
import { Check, MessageSquarePlus } from "lucide-react";
import { api } from "../../lib/api";
import { CARTAO, TITULO, TelaCelular } from "../ui";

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
    <TelaCelular>
      <h1 className={TITULO}>Registrar explicação</h1>
      <span className="inline-flex w-fit items-center rounded-full bg-fundo px-3 py-1 text-[12.5px] font-semibold text-suave">relato da pessoa submetida — não serve como prova</span>
      <form onSubmit={enviar} className={`${CARTAO} flex flex-col gap-3`}>
        <label className="grid gap-1.5 text-[13.5px] font-medium text-suave">
          O que aconteceu?
          <textarea
            value={texto}
            onChange={(e) => { setTexto(e.target.value); setOk(false); }}
            rows={4}
            maxLength={2000}
            className="w-full resize-none rounded-xl border-[1.5px] border-borda bg-fundo p-3 text-[15px] text-texto outline-none transition-[border-color,box-shadow] focus-visible:border-primaria focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--cor-primaria)_20%,transparent)]"
          />
        </label>
        <button type="submit" className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-primaria px-6 text-[15px] font-semibold text-white transition-opacity hover:opacity-95">
          <MessageSquarePlus className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
          Registrar relato
        </button>
      </form>
      {ok && (
        <p className={`${CARTAO} flex items-center justify-center gap-2 text-center text-[15px] font-semibold text-ok`} role="status">
          <Check className="h-5 w-5" strokeWidth={2.4} aria-hidden="true" />
          Relato registrado.
        </p>
      )}
    </TelaCelular>
  );
}
