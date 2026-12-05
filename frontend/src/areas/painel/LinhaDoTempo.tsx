import { useState } from "react";
import { Suposicao } from "../../componentes/Suposicao";
import { api } from "../../lib/api";
import { type Encaminhamento, ROTULO_ENCAMINHAMENTO } from "../../lib/medida";
import { formatarDataHora } from "../comum";
import type { ItemLinha, VisitaDetalhe } from "./contexto";

const simNao = (v: boolean | null) => (v ? "Sim" : "Não");

function RegistroVisita({ v }: { v: VisitaDetalhe }) {
  return (
    <div className="pilha-compacta">
      <p className="linha">
        <strong>Registro da {v.guarnicao ?? "guarnição"}</strong> <Suposicao id="perguntas_visita" curto />
      </p>
      <p>Assistida encontrada: {simNao(v.encontrada)}</p>
      {v.encontrada && <p>{`Procurou ou ameaçou: ${simNao(v.procurou)}${v.relato_procura ? ` · ${v.relato_procura}` : ""}`}</p>}
      {v.descumprimento && (
        <p>
          <span className="selo selo-alerta">Sinais de descumprimento</span>
          <span className="nota">Vai para avaliação da equipe; não é violação confirmada.</span>
        </p>
      )}
      {v.encaminhamentos.length > 0 && (
        <p>{`Encaminhamentos: ${v.encaminhamentos.map((e) => ROTULO_ENCAMINHAMENTO[e as Encaminhamento] ?? e).join(", ")}`}</p>
      )}
    </div>
  );
}

const RESPOSTA: Record<string, string> = { ajuda: "pediu ajuda", segura: "disse que está segura" };

function Avaliar({ item, aoConcluir }: { item: ItemLinha; aoConcluir: () => void }) {
  const [decisao, setDecisao] = useState<"confirmar" | "descartar" | null>(null);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  if (!decisao)
    return (
      <div className="linha-botoes">
        <button type="button" className="botao-secundario" onClick={() => setDecisao("confirmar")}>
          Confirmar
        </button>
        <button type="button" className="botao-secundario" onClick={() => setDecisao("descartar")}>
          Descartar
        </button>
      </div>
    );
  return (
    <form
      className="pilha-compacta"
      onSubmit={async (e) => {
        e.preventDefault();
        if (enviando) return;
        setEnviando(true);
        try {
          await api(`/api/painel/eventos/${item.id}/avaliacao`, { method: "POST", corpo: { decisao, texto: texto.trim() }, acao: true });
        } finally {
          setEnviando(false);
          aoConcluir();
        }
      }}
    >
      <label>
        Motivo da avaliação
        <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={2} />
      </label>
      <p className="nota">{decisao === "confirmar" ? "Confirmar registra uma violação confirmada por você." : "Descartar registra o motivo como providência."}</p>
      <div className="linha-botoes">
        <button type="submit" className="botao-primario" disabled={!texto.trim() || enviando}>
          Registrar avaliação
        </button>
        <button type="button" className="botao-secundario" onClick={() => setDecisao(null)}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

export function LinhaDoTempo({ itens, aoMudar, aoSelecionarArea }: { itens: ItemLinha[]; aoMudar: () => void; aoSelecionarArea: (i: ItemLinha) => void }) {
  if (itens.length === 0) return <p className="suave">Sem registros.</p>;
  return (
    <ol className="linha-do-tempo">
      {[...itens].reverse().map((i) => (
        <li key={i.id} className={`item-linha tipo-${i.tipo}`}>
          <div className="item-cabeca">
            <span className="selo selo-tipo">{i.rotulo}</span>
            {i.retroativo && <span className="selo selo-alerta">Retroativo</span>}
            {i.confianca === "baixa" && <span className="selo selo-alerta">Baixa confiança</span>}
            {i.relogio_suspeito && <span className="selo selo-alerta">Relógio suspeito</span>}
            {i.tipo === "relato" && <span className="selo selo-relato">relato {i.origem_relato === "submetida" ? "da pessoa submetida" : "da protegida"}</span>}
            {(i.tipo === "evento_tecnico" || i.tipo === "emergencia") && i.avaliacao !== "pendente" && (
              <span className="selo">{i.tipo === "emergencia" ? "atendida" : i.avaliacao}</span>
            )}
            <span className="nota">{formatarDataHora(i.ocorrido_em)}</span>
          </div>
          {i.visita && <RegistroVisita v={i.visita} />}
          {i.texto && <p>{i.texto}</p>}
          {i.resposta_protegida && <p className="nota">Protegida {RESPOSTA[i.resposta_protegida]}.</p>}
          {i.autor && <p className="nota">por {i.autor}</p>}
          {i.tipo === "evento_tecnico" && i.avaliacao === "pendente" && (
            <>
              <p className="aviso-nao-violacao">não é violação confirmada</p>
              <Avaliar item={i} aoConcluir={aoMudar} />
            </>
          )}
          {i.area && (
            <button type="button" className="link-botao" onClick={() => aoSelecionarArea(i)}>
              Ver área aproximada no mapa
            </button>
          )}
        </li>
      ))}
    </ol>
  );
}
