import { type FormEvent, useCallback, useEffect, useId, useState } from "react";
import { Suposicao } from "../../componentes/Suposicao";
import { api, ErroApi } from "../../lib/api";
import { ROTULO_RISCO, rotuloMedida } from "../../lib/medida";
import { useAoAtualizar } from "./contexto";

type Recebida = { id: number; numero: string; vara: string; nome_protegida: string; bairro: string; recebida_em: string };
export type GuarnicaoItem = { id: number; nome: string; viatura: string };
type Risco = keyof typeof ROTULO_RISCO;
const FREQUENCIA: Record<Risco, number> = { alta: 2, media: 7, baixa: 15 };

function chegouHa(iso: string) {
  const dia = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const dias = Math.round((dia(new Date()) - dia(new Date(iso))) / 86_400_000);
  return dias <= 0 ? "hoje" : dias === 1 ? "1 dia" : `${dias} dias`;
}

export function detalheErro(e: unknown, padrao: string) {
  return (e instanceof ErroApi && (e.detalhe as { detail?: string })?.detail) || padrao;
}

function Iniciar({ medida, guarnicoes, aoFechar }: { medida: Recebida; guarnicoes: GuarnicaoItem[]; aoFechar: (feito: boolean) => void }) {
  const [risco, setRisco] = useState<Risco>("media");
  const [frequencia, setFrequencia] = useState(FREQUENCIA.media);
  const [guarnicao, setGuarnicao] = useState("");
  const [local, setLocal] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const idFrequencia = useId();
  const escolhida = guarnicao || String(guarnicoes[0]?.id ?? "");
  const nomeGuarnicao = guarnicoes.find((g) => String(g.id) === escolhida)?.nome ?? "guarnição";
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setEnviando(true);
    setErro("");
    try {
      await api(`/api/painel/rotina/medidas/${medida.id}/iniciar`, {
        method: "POST", acao: true,
        corpo: { prioridade: risco, frequencia_visita_dias: frequencia, guarnicao_id: Number(escolhida), local_visita: local.trim() },
      });
      aoFechar(true);
    } catch (err) {
      setErro(detalheErro(err, "Não foi possível iniciar o acompanhamento."));
      setEnviando(false);
    }
  };
  return (
    <>
      <div className="veu" onClick={() => aoFechar(false)} />
      <aside role="dialog" aria-label="Iniciar acompanhamento" className="painel-lateral">
        <h2>Iniciar acompanhamento</h2>
        <p>
          <strong>
            {rotuloMedida(medida.numero)} · {medida.nome_protegida}
          </strong>
          <br />
          <span className="suave">
            {medida.vara} · {medida.bairro}
          </span>
        </p>
        <form className="pilha" onSubmit={enviar}>
          <div className="pilha-compacta" role="group" aria-label="Nível de risco">
            <span className="linha">
              <strong>Nível de risco</strong> <Suposicao id="risco" />
            </span>
            <div className="opcoes">
              {(Object.keys(ROTULO_RISCO) as Risco[]).map((r) => (
                <button key={r} type="button" className="opcao" aria-pressed={risco === r} onClick={() => { setRisco(r); setFrequencia(FREQUENCIA[r]); }}>
                  {ROTULO_RISCO[r]}
                </button>
              ))}
            </div>
            <p className="nota">Pela avaliação de risco que a equipe já faz.</p>
          </div>
          <div className="pilha-compacta">
            <span className="linha">
              <label htmlFor={idFrequencia}>Visitar a cada (dias)</label> <Suposicao id="frequencia" />
            </span>
            <input id={idFrequencia} type="number" min={1} max={60} value={frequencia} onChange={(e) => setFrequencia(Number(e.target.value))} />
            <span className="nota">Sugerido pelo nível: alto 2, médio 7, baixo 15 dias.</span>
          </div>
          <label>
            Guarnição responsável
            <select value={escolhida} onChange={(e) => setGuarnicao(e.target.value)}>
              {guarnicoes.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.nome}
                </option>
              ))}
            </select>
          </label>
          <label>
            Local de visita combinado com a assistida
            <input value={local} onChange={(e) => setLocal(e.target.value)} maxLength={200} />
            <span className="nota">Guardado cifrado. Só o painel e a guarnição responsável veem.</span>
          </label>
          <p className="faixa-info">A primeira visita entra na agenda de hoje da {nomeGuarnicao}.</p>
          {erro && (
            <p role="alert" className="erro">
              {erro}
            </p>
          )}
          <div className="linha-botoes">
            <button type="button" className="botao-secundario" onClick={() => aoFechar(false)}>
              Cancelar
            </button>
            <button type="submit" className="botao-primario" disabled={enviando || !local.trim() || !escolhida || frequencia < 1 || frequencia > 60}>
              Iniciar acompanhamento
            </button>
          </div>
        </form>
      </aside>
    </>
  );
}

export default function MedidasRecebidas() {
  const [itens, setItens] = useState<Recebida[] | null>(null);
  const [guarnicoes, setGuarnicoes] = useState<GuarnicaoItem[]>([]);
  const [aberta, setAberta] = useState<Recebida | null>(null);
  const carregar = useCallback((acao = false) => api<Recebida[]>("/api/painel/rotina/medidas-recebidas", { acao }).then(setItens).catch(() => {}), []);
  useEffect(() => {
    carregar(true);
    api<GuarnicaoItem[]>("/api/painel/rotina/guarnicoes").then(setGuarnicoes).catch(() => {});
  }, [carregar]);
  useAoAtualizar(() => carregar());
  if (!itens) return <p className="carregando">Carregando…</p>;
  return (
    <section className="pilha">
      <div>
        <h1>Medidas recebidas</h1>
        <p className="suave">
          Medidas protetivas deferidas pela Justiça que ainda aguardam o início do acompanhamento. <Suposicao id="entrada" />
        </p>
      </div>
      <table className="tabela">
        <thead>
          <tr>
            <th>Medida</th>
            <th>Vara</th>
            <th>Assistida</th>
            <th>Bairro</th>
            <th>Chegou há</th>
            <th>
              <span className="sr-only">Ação</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {itens.map((m) => (
            <tr key={m.id}>
              <td>
                <strong>{rotuloMedida(m.numero)}</strong>
              </td>
              <td>{m.vara}</td>
              <td>{m.nome_protegida}</td>
              <td>{m.bairro}</td>
              <td>{chegouHa(m.recebida_em)}</td>
              <td>
                <button type="button" className="botao-primario" onClick={() => setAberta(m)}>
                  Iniciar acompanhamento
                </button>
              </td>
            </tr>
          ))}
          {itens.length === 0 && (
            <tr>
              <td colSpan={6} className="suave">
                Nenhuma medida aguardando início.
              </td>
            </tr>
          )}
        </tbody>
      </table>
      <p className="nota">Enquanto a medida não tem acompanhamento, os aplicativos da assistida e da pessoa submetida ficam desligados e não há detecção.</p>
      {aberta && (
        <Iniciar
          medida={aberta}
          guarnicoes={guarnicoes}
          aoFechar={(feito) => {
            setAberta(null);
            if (feito) carregar();
          }}
        />
      )}
    </section>
  );
}
