import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../../lib/api";
import { rotuloMedida } from "../../lib/medida";
import { formatarDataHora } from "../comum";
import type { ItemLinha } from "./contexto";
import { detalheErro } from "./MedidasRecebidas";

type Linha = { quando: string; titulo: string; texto: string };
type Documento = { tarja: string; orgao: string; unidade: string; oficio: string; local_data: string; destino: string; referencia: string; texto: string; linhas: Linha[]; responsavel: string };
type Comunicacao = { id: number; numero_oficio: string; situacao: string; medida_id: number; numero: string; nome_protegida: string; eventos: number[]; texto: string; disponiveis: ItemLinha[]; documento: Documento };

function seloEvento(i: ItemLinha) {
  if (i.tipo === "evento_tecnico") return i.avaliacao === "confirmado" ? "Confirmado pela equipe" : i.avaliacao === "descartado" ? "Descartado" : "Não confirmado";
  if (i.visita?.descumprimento) return "Sinais de descumprimento";
  return null;
}

export function Previa({ doc }: { doc: Documento }) {
  return (
    <article className="documento-oficio" aria-label="Prévia do documento">
      <p className="marcaagua">{doc.tarja}</p>
      <h3>{doc.orgao}</h3>
      <p style={{ textAlign: "center" }}>{doc.unidade}</p>
      <p>
        {doc.oficio} · {doc.local_data}
      </p>
      <p>{doc.destino}</p>
      <p>{doc.referencia}</p>
      {doc.texto && <p>{doc.texto}</p>}
      <ul>
        {doc.linhas.map((l, k) => (
          <li key={k}>
            <strong>{`${l.quando}, ${l.titulo}:`}</strong> {l.texto}
          </li>
        ))}
      </ul>
      <p>{doc.responsavel}</p>
    </article>
  );
}

export default function MontarComunicacao() {
  const id = Number(useParams().id);
  const [com, setCom] = useState<Comunicacao | null>(null);
  const [texto, setTexto] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    api<Comunicacao>(`/api/painel/rotina/comunicacoes/${id}`, { acao: true })
      .then((c) => {
        setCom(c);
        setTexto(c.texto);
      })
      .catch(() => setErro("Não foi possível abrir a comunicação."));
    return () => {
      if (espera.current) clearTimeout(espera.current);
    };
  }, [id]);

  const salvar = useCallback(
    async (eventos: number[], t: string) => {
      setErro("");
      try {
        setCom(await api<Comunicacao>(`/api/painel/rotina/comunicacoes/${id}`, { method: "PATCH", acao: true, corpo: { eventos, texto: t } }));
      } catch (e) {
        setErro(detalheErro(e, "Não foi possível salvar."));
      }
    },
    [id],
  );

  if (!com) return <p className="carregando">{erro || "Carregando…"}</p>;
  const enviada = com.situacao === "enviada";
  const alternar = (evento: number) => {
    const eventos = com.eventos.includes(evento) ? com.eventos.filter((e) => e !== evento) : [...com.eventos, evento].sort((a, b) => a - b);
    setCom({ ...com, eventos });
    salvar(eventos, texto);
  };
  const mudarTexto = (t: string) => {
    setTexto(t);
    if (espera.current) clearTimeout(espera.current);
    espera.current = setTimeout(() => salvar(com.eventos, t), 600);
  };
  const enviar = async () => {
    setErro("");
    setEnviando(true);
    if (espera.current) {
      clearTimeout(espera.current);
      espera.current = null;
    }
    try {
      if (texto !== com.texto) {
        // o texto digitado por último entra no documento antes do envio
        await api<Comunicacao>(`/api/painel/rotina/comunicacoes/${id}`, { method: "PATCH", acao: true, corpo: { eventos: com.eventos, texto } });
      }
      setCom(await api<Comunicacao>(`/api/painel/rotina/comunicacoes/${id}/enviar`, { method: "POST", acao: true }));
    } catch (e) {
      setErro(detalheErro(e, "Não foi possível registrar o envio."));
    } finally {
      setEnviando(false);
    }
  };
  return (
    <section className="pilha">
      <div className="entre">
        <div>
          <p className="suave">
            <Link to="/painel/comunicacoes">Comunicações</Link> › {rotuloMedida(com.numero)}
          </p>
          <h1>Montar comunicação · {com.nome_protegida}</h1>
        </div>
        <span className={`selo ${enviada ? "selo-ok" : ""}`}>{enviada ? "Enviada (simulação)" : "Rascunho"}</span>
      </div>
      {erro && (
        <p role="alert" className="erro">
          {erro}
        </p>
      )}
      <div className="grade-comunicacao">
        <div className="pilha">
          <div className="cartao">
            <p className="rotulo-pequeno">Eventos da linha do tempo</p>
            {[...com.disponiveis].reverse().map((i) => {
              const selo = seloEvento(i);
              return (
                <label key={i.id} className="evento-escolha">
                  <input type="checkbox" checked={com.eventos.includes(i.id)} disabled={enviada} onChange={() => alternar(i.id)} aria-label={`${i.rotulo} · ${formatarDataHora(i.ocorrido_em)}`} />
                  <span className="pilha-compacta">
                    <span className="linha">
                      <strong>
                        {i.rotulo} · {formatarDataHora(i.ocorrido_em)}
                      </strong>
                      {selo && <span className={`selo ${selo === "Não confirmado" ? "selo-recorrencia" : "selo-alerta"}`}>{selo}</span>}
                    </span>
                    {(i.visita?.relato_procura || i.texto) && <span className="nota">{i.visita?.relato_procura || i.texto}</span>}
                  </span>
                </label>
              );
            })}
          </div>
          <label>
            Texto da equipe
            <textarea rows={3} value={texto} disabled={enviada} maxLength={4000} onChange={(e) => mudarTexto(e.target.value)} />
          </label>
          <div className="linha-botoes">
            <button type="button" className="botao-secundario" onClick={() => window.print()}>
              Imprimir / salvar PDF
            </button>
            {!enviada && (
              <button type="button" className="botao-primario" disabled={enviando || com.eventos.length === 0} onClick={enviar}>
                Registrar envio (simulação)
              </button>
            )}
          </div>
        </div>
        <Previa doc={com.documento} />
      </div>
    </section>
  );
}
