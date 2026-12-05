import { useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { HeartHandshake, ShieldCheck, TriangleAlert } from "lucide-react";
import { api } from "../../lib/api";

export default function Aviso() {
  const { id } = useParams();
  const navegar = useNavigate();
  const confianca = (useLocation().state as { confianca?: string } | null)?.confianca ?? "normal";
  const [erro, setErro] = useState(false);
  const responder = async (resposta: "ajuda" | "segura") => {
    try {
      await api(`/api/protegida/avisos/${id}/resposta`, { method: "POST", corpo: { resposta }, acao: true });
    } catch {
      if (resposta === "segura") {
        setErro(true);
        return;
      }
    }
    navegar(resposta === "ajuda" ? "/protegida/emergencia" : "/protegida", { replace: true });
  };
  return (
    <section className="mx-auto flex min-h-[70dvh] w-full max-w-[460px] flex-col items-center justify-center gap-4 px-2 text-center" aria-live="assertive">
      <span className="grid h-16 w-16 place-items-center rounded-full bg-[color-mix(in_srgb,var(--cor-alerta)_14%,transparent)] text-alerta">
        <TriangleAlert className="h-8 w-8" strokeWidth={2} aria-hidden="true" />
      </span>
      <h1 className="text-[30px] font-semibold tracking-[-0.03em] text-texto">Atenção</h1>
      <p className="text-[22px] font-semibold text-alerta">Possível aproximação.</p>
      {confianca === "baixa" && (
        <p className="inline-flex items-center gap-1.5 rounded-full bg-[color-mix(in_srgb,var(--cor-alerta)_12%,transparent)] px-3 py-1 text-[13px] font-semibold text-alerta">Localização imprecisa</p>
      )}
      <p className="text-[15px] text-suave">Procure um lugar movimentado e seguro. Se precisar, peça ajuda.</p>
      {erro && (
        <p className="text-[14px] font-semibold text-perigo" role="alert">
          Não foi possível enviar sua resposta. Tente de novo.
        </p>
      )}
      <div className="mt-2 flex w-full flex-col gap-3">
        <button type="button" className="flex items-center justify-center gap-2.5 rounded-[18px] bg-perigo px-6 py-4 text-[18px] font-semibold text-white" onClick={() => responder("ajuda")}>
          <HeartHandshake className="h-6 w-6" strokeWidth={2} aria-hidden="true" />
          Pedir ajuda
        </button>
        <button type="button" className="flex items-center justify-center gap-2.5 rounded-[18px] border-[1.5px] border-borda bg-superficie px-6 py-4 text-[17px] font-semibold text-texto" onClick={() => responder("segura")}>
          <ShieldCheck className="h-5 w-5 text-ok" strokeWidth={2} aria-hidden="true" />
          Estou segura
        </button>
      </div>
    </section>
  );
}
