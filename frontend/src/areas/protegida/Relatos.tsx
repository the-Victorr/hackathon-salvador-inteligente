import { type FormEvent, useEffect, useState } from "react";
import { MessageSquarePlus } from "lucide-react";
import { api } from "../../lib/api";
import { formatarDataHora } from "../comum";
import { CARTAO, TITULO, TelaCelular } from "../ui";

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
    <TelaCelular>
      <h1 className={TITULO}>Meus relatos</h1>
      <form onSubmit={enviar} className={`${CARTAO} flex flex-col gap-3`}>
        <label className="grid gap-1.5 text-[13.5px] font-medium text-suave">
          O que aconteceu?
          <textarea
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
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
      <ul className="flex list-none flex-col gap-2.5 pl-0">
        {itens.map((r) => (
          <li key={r.id} className={CARTAO}>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[color-mix(in_srgb,var(--cor-tipo-relato,#1f5fa6)_12%,transparent)] px-2.5 py-0.5 text-[11.5px] font-semibold" style={{ color: "var(--cor-tipo-relato, #1f5fa6)" }}>
              relato da usuária
            </span>
            <p className="mt-2 text-[15px] leading-[1.45] text-texto">{r.texto}</p>
            <p className="mt-1.5 text-[12.5px] text-suave">{formatarDataHora(r.registrado_em)}</p>
          </li>
        ))}
      </ul>
    </TelaCelular>
  );
}
