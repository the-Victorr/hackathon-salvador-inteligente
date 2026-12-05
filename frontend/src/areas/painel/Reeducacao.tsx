import { useCallback, useEffect, useState } from "react";
import { api } from "../../lib/api";
import { formatarEncontro, ROTULO_PRESENCA, type Reeducacao as Dados } from "../../lib/reeducacao";

export function Reeducacao({ medidaId, versao }: { medidaId: number; versao: number }) {
  const [d, setD] = useState<Dados | null>(null);
  const carregar = useCallback(() => {
    api<Dados>(`/api/painel/casos/${medidaId}/reeducacao`).then(setD).catch(() => setD(null));
  }, [medidaId]);
  useEffect(() => {
    carregar();
  }, [carregar, versao]);
  if (!d || d.total === 0) return null;
  const marcar = async (id: number, presenca: "presente" | "ausente") => {
    setD(await api<Dados>(`/api/painel/reeducacao/${id}/presenca`, { method: "POST", corpo: { presenca }, acao: true }));
  };
  const agora = new Date();
  return (
    <div className="cartao pilha-compacta">
      <p className="rotulo-pequeno">Reeducação da pessoa submetida</p>
      <p className="destaque">
        Adesão {d.adesao_pct ?? "–"}% · {d.realizados} de {d.previstos_ate_hoje} encontros
      </p>
      {d.proximo && <p className="nota">Próximo: {formatarEncontro(d.proximo.inicio)} · {d.proximo.tema}</p>}
      <ul className="lista-simples">
        {d.encontros
          .filter((e) => new Date(e.inicio) < agora)
          .map((e) => (
            <li key={e.id} className="linha-encontro">
              <span>
                {formatarEncontro(e.inicio)} · {e.tema}
              </span>
              {e.presenca === "pendente" ? (
                <span className="linha-botoes">
                  <button type="button" className="botao-secundario botao-pequeno" onClick={() => marcar(e.id, "presente")}>
                    Presente
                  </button>
                  <button type="button" className="botao-secundario botao-pequeno" onClick={() => marcar(e.id, "ausente")}>
                    Faltou
                  </button>
                </span>
              ) : (
                <span className={`selo ${e.presenca === "presente" ? "selo-ok" : "selo-alerta"}`}>{ROTULO_PRESENCA[e.presenca]}</span>
              )}
            </li>
          ))}
      </ul>
      <p className="nota">Grupo reflexivo (Lei 13.984/2020). Dado fictício.</p>
    </div>
  );
}
