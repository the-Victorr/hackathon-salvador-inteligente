import { type FormEvent, useCallback, useEffect, useState } from "react";
import { Suposicao } from "../../componentes/Suposicao";
import { api } from "../../lib/api";
import { rotuloMedida } from "../../lib/medida";
import { formatarHora } from "../comum";
import { useAoAtualizar } from "./contexto";
import { detalheErro, type GuarnicaoItem } from "./MedidasRecebidas";

export type VisitaPainel = {
  id: number; medida_id: number; numero: string; nome_protegida: string; bairro: string; motivo: string; motivo_texto: string; nota: string;
  prioridade: string; frequencia_visita_dias: number | null; situacao: string; dias_atraso: number; concluida_em: string | null; guarnicao_id: number | null;
};
type Coluna = { id: number; nome: string; feitas: number; total: number; visitas: VisitaPainel[] };
type Caso = { id: number; numero: string; nome_protegida: string };

const dias = (n: number) => (n === 1 ? "1 dia" : `${n} dias`);

function dataPorExtenso(iso: string) {
  const [a, m, d] = iso.split("-").map(Number);
  const t = new Date(a, m - 1, d).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function Item({ v, guarnicoes, aoReatribuir }: { v: VisitaPainel; guarnicoes: GuarnicaoItem[]; aoReatribuir: (id: number, g: number) => void }) {
  const pendente = v.situacao === "pendente";
  const extra = v.motivo !== "rotina";
  const atrasada = !extra && v.dias_atraso > 0;
  const classe = ["visita", pendente && extra && "extra", pendente && atrasada && "atrasada", !pendente && "feita"].filter(Boolean).join(" ");
  const selo = v.motivo === "extra_alerta" ? "Extra por alerta" : v.motivo === "extra_manual" ? "Extra pela equipe" : atrasada ? `Atrasada ${dias(v.dias_atraso)}` : v.motivo_texto;
  let motivo;
  if (v.motivo === "extra_alerta") motivo = <>{v.motivo_texto}. {rotuloMedida(v.numero)} · {v.bairro}</>;
  else if (v.motivo === "extra_manual") motivo = <>{v.nota || "Pedido da equipe"}. {rotuloMedida(v.numero)} · {v.bairro}</>;
  else if (atrasada) motivo = <>{v.nota ? `${v.nota} · ` : ""}{v.bairro}</>;
  else if (pendente && v.frequencia_visita_dias)
    motivo = (
      <>
        A cada {dias(v.frequencia_visita_dias)} <Suposicao id="frequencia" curto /> · {v.bairro}
      </>
    );
  else motivo = <>{v.bairro}</>;
  return (
    <div className={classe}>
      <div className="entre">
        <span className="nome">{v.nome_protegida}</span>
        <span className={`selo ${extra ? "selo-alerta" : ""}`}>{selo}</span>
      </div>
      <span className="motivo">{motivo}</span>
      <div className="linha">
        {pendente && (
          <>
            <span className="selo">Pendente</span>
            <select aria-label={`Reatribuir ${v.nome_protegida}`} value="" onChange={(e) => e.target.value && aoReatribuir(v.id, Number(e.target.value))}>
              <option value="">Reatribuir…</option>
              {guarnicoes
                .filter((g) => g.id !== v.guarnicao_id)
                .map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.nome}
                  </option>
                ))}
            </select>
          </>
        )}
        {v.situacao === "feita" && <span className="selo selo-ok">Feita {v.concluida_em ? formatarHora(v.concluida_em) : ""}</span>}
        {v.situacao === "nao_encontrada" && (
          <>
            <span className="selo selo-alerta">Não encontrada</span>
            <span className="nota">volta amanhã</span>
          </>
        )}
      </div>
    </div>
  );
}

function Extra({ guarnicoes, aoFechar }: { guarnicoes: GuarnicaoItem[]; aoFechar: (feito: boolean) => void }) {
  const [casos, setCasos] = useState<Caso[]>([]);
  const [medida, setMedida] = useState("");
  const [guarnicao, setGuarnicao] = useState("");
  const [nota, setNota] = useState("");
  const [erro, setErro] = useState("");
  useEffect(() => {
    api<Caso[]>("/api/painel/casos").then(setCasos).catch(() => {});
  }, []);
  const escolhida = medida || String(casos[0]?.id ?? "");
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setErro("");
    try {
      await api("/api/painel/rotina/visitas-extra", { method: "POST", acao: true, corpo: { medida_id: Number(escolhida), guarnicao_id: guarnicao ? Number(guarnicao) : null, nota: nota.trim() } });
      aoFechar(true);
    } catch (err) {
      setErro(detalheErro(err, "Não foi possível criar a visita extra."));
    }
  };
  return (
    <>
      <div className="veu" onClick={() => aoFechar(false)} />
      <aside role="dialog" aria-label="Visita extra" className="painel-lateral">
        <h2>Visita extra</h2>
        <form className="pilha" onSubmit={enviar}>
          <label>
            Medida
            <select value={escolhida} onChange={(e) => setMedida(e.target.value)}>
              {casos.map((c) => (
                <option key={c.id} value={c.id}>
                  {rotuloMedida(c.numero)} · {c.nome_protegida}
                </option>
              ))}
            </select>
          </label>
          <label>
            Guarnição
            <select value={guarnicao} onChange={(e) => setGuarnicao(e.target.value)}>
              <option value="">A responsável pela medida</option>
              {guarnicoes.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.nome}
                </option>
              ))}
            </select>
          </label>
          <label>
            Motivo da visita extra
            <textarea rows={2} value={nota} maxLength={160} onChange={(e) => setNota(e.target.value)} />
          </label>
          {erro && (
            <p role="alert" className="erro">
              {erro}
            </p>
          )}
          <div className="linha-botoes">
            <button type="button" className="botao-secundario" onClick={() => aoFechar(false)}>
              Cancelar
            </button>
            <button type="submit" className="botao-primario" disabled={!escolhida || !nota.trim()}>
              Criar visita extra
            </button>
          </div>
        </form>
      </aside>
    </>
  );
}

export default function VisitasDoDia() {
  const [d, setD] = useState<{ data: string; guarnicoes: Coluna[] } | null>(null);
  const [guarnicoes, setGuarnicoes] = useState<GuarnicaoItem[]>([]);
  const [extra, setExtra] = useState(false);
  const [erro, setErro] = useState("");
  const carregar = useCallback((acao = false) => api<{ data: string; guarnicoes: Coluna[] }>("/api/painel/rotina/visitas-do-dia", { acao }).then(setD).catch(() => {}), []);
  useEffect(() => {
    carregar(true);
    api<GuarnicaoItem[]>("/api/painel/rotina/guarnicoes").then(setGuarnicoes).catch(() => {});
  }, [carregar]);
  useAoAtualizar(() => carregar());
  const reatribuir = async (id: number, guarnicao_id: number) => {
    setErro("");
    try {
      await api(`/api/painel/rotina/visitas/${id}/reatribuir`, { method: "POST", acao: true, corpo: { guarnicao_id } });
    } catch (e) {
      setErro(detalheErro(e, "Não foi possível reatribuir."));
    }
    carregar();
  };
  if (!d) return <p className="carregando">Carregando…</p>;
  return (
    <section className="pilha">
      <div className="entre">
        <div>
          <h1>Visitas do dia</h1>
          <p className="suave">{dataPorExtenso(d.data)}</p>
        </div>
        <button type="button" className="botao-primario" onClick={() => setExtra(true)}>
          + Visita extra
        </button>
      </div>
      <p className="faixa-info">
        O sistema sugere a ordem: primeiro as puxadas por alerta, depois as atrasadas, depois a rotina pelo nível de risco. A equipe decide.{" "}
        <Suposicao id="divisao" />
      </p>
      {erro && (
        <p role="alert" className="erro">
          {erro}
        </p>
      )}
      <div className="grade-3">
        {d.guarnicoes.map((g) => (
          <div key={g.id} className="coluna">
            <div className="entre">
              <h2>{g.nome}</h2>
              <span className="selo">
                {g.feitas} de {g.total}
              </span>
            </div>
            {g.visitas.map((v) => (
              <Item key={v.id} v={v} guarnicoes={guarnicoes} aoReatribuir={reatribuir} />
            ))}
            {g.visitas.length === 0 && <p className="nota">Nenhuma visita hoje.</p>}
          </div>
        ))}
      </div>
      {extra && (
        <Extra
          guarnicoes={guarnicoes}
          aoFechar={(feito) => {
            setExtra(false);
            if (feito) carregar();
          }}
        />
      )}
    </section>
  );
}
