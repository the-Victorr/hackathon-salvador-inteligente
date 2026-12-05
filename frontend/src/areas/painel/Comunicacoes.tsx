import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Suposicao } from "../../componentes/Suposicao";
import { api } from "../../lib/api";
import { rotuloMedida } from "../../lib/medida";
import { formatarDataHora } from "../comum";
import { useAoAtualizar } from "./contexto";

type APreparar = { medida_id: number; numero: string; nome_protegida: string; vara: string; motivo: string; ocorrido_em: string; guarnicao: string | null; rascunho_id: number | null };
type Enviada = { id: number; numero_oficio: string; medida_numero: string; nome_protegida: string; n_eventos: number; enviada_em: string; autor: string | null };

export default function Comunicacoes() {
  const [d, setD] = useState<{ a_preparar: APreparar[]; enviadas: Enviada[] } | null>(null);
  const navegar = useNavigate();
  const carregar = useCallback((acao = false) => api<{ a_preparar: APreparar[]; enviadas: Enviada[] }>("/api/painel/rotina/comunicacoes", { acao }).then(setD).catch(() => {}), []);
  useEffect(() => {
    carregar(true);
  }, [carregar]);
  useAoAtualizar(() => carregar());
  const montar = async (i: APreparar) => {
    const c = await api<{ id: number }>(`/api/painel/rotina/casos/${i.medida_id}/comunicacao`, { method: "POST", acao: true });
    navegar(`/painel/comunicacoes/${c.id}`);
  };
  if (!d) return <p className="carregando">Carregando…</p>;
  return (
    <section className="pilha">
      <div>
        <h1>Comunicações ao Judiciário</h1>
        <p className="suave">
          Descumprimento de medida é comunicado à Justiça. Aqui a equipe monta o documento a partir da linha do tempo do caso. <Suposicao id="comunicacao" />
        </p>
      </div>
      <div className="cartao pilha-compacta">
        <p className="rotulo-pequeno">A preparar</p>
        {d.a_preparar.map((i) => (
          <div key={i.medida_id} className="entre visita extra">
            <div>
              <p className="linha">
                <strong>
                  {rotuloMedida(i.numero)} · {i.nome_protegida}
                </strong>
                <span className="selo selo-alerta">{i.motivo === "violacao" ? "Violação confirmada" : "Sinais de descumprimento"}</span>
              </p>
              <p className="nota">
                Registrado em {formatarDataHora(i.ocorrido_em)}
                {i.guarnicao ? `, pela ${i.guarnicao}` : ""}. {i.vara}.
              </p>
            </div>
            <button type="button" className="botao-primario" onClick={() => montar(i)}>
              {i.rascunho_id ? "Continuar rascunho" : "Montar comunicação"}
            </button>
          </div>
        ))}
        {d.a_preparar.length === 0 && <p className="suave">Nenhuma comunicação a preparar.</p>}
        <p className="nota">Entra aqui toda medida com violação confirmada ou visita com sinais de descumprimento depois da última comunicação enviada.</p>
      </div>
      <div className="cartao pilha-compacta">
        <p className="rotulo-pequeno">Enviadas (simulação)</p>
        <table className="tabela">
          <thead>
            <tr>
              <th>Ofício</th>
              <th>Medida</th>
              <th>Assistida</th>
              <th>Eventos</th>
              <th>Enviado em</th>
              <th>Por</th>
            </tr>
          </thead>
          <tbody>
            {d.enviadas.map((e) => (
              <tr key={e.id}>
                <td>Ofício {e.numero_oficio} (fictício)</td>
                <td>{rotuloMedida(e.medida_numero)}</td>
                <td>{e.nome_protegida}</td>
                <td>{e.n_eventos}</td>
                <td>{formatarDataHora(e.enviada_em)}</td>
                <td>{e.autor ? `${e.autor} (fictício)` : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
