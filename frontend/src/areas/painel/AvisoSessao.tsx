import { useEffect, useState } from "react";
import { api, aoMarcarAcao, tempoDesdeAcao } from "../../lib/api";

const AVISO_MS = 840_000;

/** Aos 14 min sem ação, avisa que a sessão (15 min) vai expirar. */
export function AvisoSessao() {
  const [aberto, setAberto] = useState(false);
  useEffect(() => {
    const i = setInterval(() => setAberto(tempoDesdeAcao() >= AVISO_MS), 1000);
    const parar = aoMarcarAcao(() => setAberto(false));
    return () => {
      clearInterval(i);
      parar();
    };
  }, []);
  if (!aberto) return null;
  return (
    <div className="fundo-modal">
      <div role="alertdialog" aria-label="Sessão" className="modal">
        <p>Sua sessão vai expirar. Continuar conectado?</p>
        <button type="button" className="botao-primario" onClick={() => api("/api/painel/sessao/renovar", { method: "POST", acao: true }).catch(() => {})}>
          Continuar conectado
        </button>
      </div>
    </div>
  );
}
