import { useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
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
      // "Pedir ajuda" segue para a emergência mesmo assim (o pedido em si é outro envio); "Estou segura" fica e avisa
      if (resposta === "segura") {
        setErro(true);
        return;
      }
    }
    navegar(resposta === "ajuda" ? "/protegida/emergencia" : "/protegida", { replace: true });
  };
  return (
    <section className="tela-aviso" aria-live="assertive">
      <h1>Atenção</h1>
      <p className="aviso-texto">Possível aproximação.</p>
      {confianca === "baixa" && <p className="selo selo-alerta">Localização imprecisa</p>}
      <p className="suave">Procure um lugar movimentado e seguro. Se precisar, peça ajuda.</p>
      {erro && (
        <p className="erro" role="alert">
          Não foi possível enviar sua resposta. Tente de novo.
        </p>
      )}
      <div className="pilha">
        <button type="button" className="botao-perigo botao-grande" onClick={() => responder("ajuda")}>
          Pedir ajuda
        </button>
        <button type="button" className="botao-secundario botao-grande" onClick={() => responder("segura")}>
          Estou segura
        </button>
      </div>
    </section>
  );
}
