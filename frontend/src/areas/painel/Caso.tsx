import { type FormEvent, useCallback, useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Suposicao } from "../../componentes/Suposicao";
import { api } from "../../lib/api";
import { formatarDataHora } from "../comum";
import { type ItemLinha, useAoAtualizar } from "./contexto";
import { LinhaDoTempo } from "./LinhaDoTempo";
import MapaEvento from "./MapaEvento";
import { Reeducacao } from "./Reeducacao";
import { SinaisPerseguicao } from "./Sinais";

type Caso = {
  id: number; numero: string; vara: string; raio_m: number; prioridade: string; recorrencia: boolean;
  protegida: { nome: string; bairro: string }; submetida: { nome: string; bairro: string };
  aparelhos: { papel: string; ultimo_contato: string | null; indisponivel: boolean }[];
  situacao?: string; frequencia_visita_dias?: number | null; guarnicao?: string | null; local_visita?: string;
};
type Acesso = { usuario: string; acao: string; em: string };

function Registrar({ medidaId, tipo, eventoId, aoConcluir }: { medidaId: number; tipo: "visitas" | "providencias"; eventoId?: number; aoConcluir: () => void }) {
  const [texto, setTexto] = useState("");
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    await api(`/api/painel/casos/${medidaId}/${tipo}`, { method: "POST", corpo: { texto: texto.trim(), evento_id: eventoId ?? null }, acao: true });
    setTexto("");
    aoConcluir();
  };
  const rotulo = tipo === "visitas" ? "Registrar visita" : eventoId ? "Registrar triagem e despacho (simulação)" : "Registrar providência";
  return (
    <form onSubmit={enviar} className="pilha-compacta">
      <label>
        {rotulo}
        <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={2} />
      </label>
      <button type="submit" className="botao-primario" disabled={!texto.trim()}>
        {rotulo}
      </button>
    </form>
  );
}

export default function Caso() {
  const id = Number(useParams().id);
  const emergencia = Number(useSearchParams()[0].get("emergencia")) || undefined;
  const [caso, setCaso] = useState<Caso | null>(null);
  const [linha, setLinha] = useState<ItemLinha[]>([]);
  const [acessos, setAcessos] = useState<Acesso[]>([]);
  const [area, setArea] = useState<ItemLinha["area"]>(null);
  const [versao, setVersao] = useState(0);
  const navegar = useNavigate();
  const montarComunicacao = async () => {
    const c = await api<{ id: number }>(`/api/painel/rotina/casos/${id}/comunicacao`, { method: "POST", acao: true });
    navegar(`/painel/comunicacoes/${c.id}`);
  };

  const carregar = useCallback(
    async (acao = false) => {
      const [c, l, a] = await Promise.all([
        api<Caso>(`/api/painel/casos/${id}`, { acao }),
        api<ItemLinha[]>(`/api/painel/casos/${id}/linha-do-tempo`),
        api<Acesso[]>(`/api/painel/auditoria?caso=${id}`),
      ]).catch(() => [null, [], []] as const);
      if (c) setCaso(c);
      setVersao((v) => v + 1);
      setLinha(l as ItemLinha[]);
      setAcessos(a as Acesso[]);
      const ultimaArea = [...(l as ItemLinha[])].reverse().find((i) => i.area)?.area;
      setArea((atual) => atual ?? ultimaArea ?? null);
    },
    [id],
  );
  useEffect(() => {
    carregar(true);
  }, [carregar]);
  useAoAtualizar(() => carregar(), id);

  if (!caso) return <p className="carregando">Carregando…</p>;
  const emergenciaAberta = emergencia && linha.some((i) => i.id === emergencia && i.avaliacao === "pendente") ? emergencia : undefined;
  return (
    <section className="grade-caso">
      <div className="pilha">
        <div className="cartao">
          <h1>{caso.numero}</h1>
          <p className="suave">{caso.vara} · restrição de {caso.raio_m} m (valor de exemplo)</p>
          <p>
            Assistida: <strong>{caso.protegida.nome}</strong> ({caso.protegida.bairro}) · Pessoa submetida: <strong>{caso.submetida.nome}</strong>
          </p>
          {caso.recorrencia && <span className="selo selo-recorrencia">padrão para avaliação da equipe</span>}
          {caso.guarnicao && (
            <p className="linha">
              Guarnição responsável: {caso.guarnicao} · Visitar a cada {caso.frequencia_visita_dias ?? "?"} dias <Suposicao id="frequencia" curto />
            </p>
          )}
          {caso.local_visita && <p>Local de visita: {caso.local_visita}</p>}
          <span className="linha">
            <label htmlFor="nivel-risco">Nível de risco</label> <Suposicao id="risco" />
          </span>
          <div className="linha-inline">
            <select
              id="nivel-risco"
              value={caso.prioridade}
              onChange={async (e) => {
                await api(`/api/painel/casos/${id}`, { method: "PATCH", corpo: { prioridade: e.target.value }, acao: true });
                carregar();
              }}
            >
              <option value="alta">Alto</option>
              <option value="media">Médio</option>
              <option value="baixa">Baixo</option>
            </select>
          </div>
          <div className="linha-botoes">
            <button type="button" className="botao-secundario" onClick={montarComunicacao}>
              Montar comunicação
            </button>
          </div>
          <div className="linha-botoes">
            {caso.aparelhos.map((a) => (
              <span key={a.papel} className={`selo ${a.indisponivel ? "selo-alerta" : "selo-ok"}`}>
                {a.papel === "protegida" ? "Celular da protegida" : "Celular da pessoa submetida"}: {a.ultimo_contato ? `último contato ${formatarDataHora(a.ultimo_contato)}` : "sem contato"}
                {a.indisponivel && (
                  <>
                    {" · "}
                    <strong>Aparelho indisponível</strong>
                  </>
                )}
              </span>
            ))}
          </div>
        </div>
        {emergenciaAberta && (
          <div className="cartao cartao-emergencia-acao">
            <Registrar medidaId={id} tipo="providencias" eventoId={emergenciaAberta} aoConcluir={carregar} />
          </div>
        )}
        <SinaisPerseguicao medidaId={id} versao={versao} />
        <div className="cartao">
          <p className="rotulo-pequeno">Linha do tempo</p>
          <LinhaDoTempo itens={linha} aoMudar={carregar} aoSelecionarArea={(i) => setArea(i.area)} />
        </div>
      </div>
      <div className="pilha">
        <div className="cartao">
          <p className="rotulo-pequeno">Área aproximada do evento</p>
          {area ? <MapaEvento area={area} /> : <p className="suave">Nenhum evento com área.</p>}
          <p className="nota">Círculo de {area?.raio_m ?? 150} m. Não mostra o trajeto de ninguém.</p>
        </div>
        <Reeducacao medidaId={id} versao={versao} />
        <div className="cartao pilha-compacta">
          <Registrar medidaId={id} tipo="visitas" aoConcluir={carregar} />
          <Registrar medidaId={id} tipo="providencias" aoConcluir={carregar} />
        </div>
        <div className="cartao">
          <p className="rotulo-pequeno">Quem acessou este caso</p>
          <ul className="lista-simples">
            {acessos.slice(0, 12).map((a, k) => (
              <li key={k}>
                {a.usuario} · {a.acao.replaceAll("_", " ")} · {formatarDataHora(a.em)}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
