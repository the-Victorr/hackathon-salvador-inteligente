import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Suposicao } from "../../componentes/Suposicao";
import { api, ErroApi } from "../../lib/api";
import { type Encaminhamento, ROTULO_ENCAMINHAMENTO, rotuloMedida } from "../../lib/medida";
import { useGuarnicao, type VisitaGuarnicao } from "./contexto";

const REENVIO_MS = 5000;
const SEM_REDE = "Sem conexão. O registro continua na tela e vamos tentar de novo.";
const FORA_DA_AGENDA = "Esta visita não está mais na sua agenda. O que você digitou continua aqui.";

function SimNao({ rotulo, valor, aoMudar, alerta = false }: { rotulo: string; valor: boolean | null; aoMudar: (v: boolean) => void; alerta?: boolean }) {
  return (
    <div className="sn">
      <button type="button" className={`opcao ${alerta ? "sim-alerta" : ""}`} aria-pressed={valor === true} onClick={() => aoMudar(true)}>
        Sim
      </button>
      <button type="button" className="opcao" aria-pressed={valor === false} onClick={() => aoMudar(false)}>
        Não
      </button>
      <span className="sr-only">{rotulo}</span>
    </div>
  );
}

export default function RegistrarVisita() {
  const id = Number(useParams().id);
  const navegar = useNavigate();
  const { recarregar } = useGuarnicao();
  const [visita, setVisita] = useState<VisitaGuarnicao | null>(null);
  const [foraDaAgenda, setForaDaAgenda] = useState(false);
  const [encontrada, setEncontrada] = useState<boolean | null>(null);
  const [procurou, setProcurou] = useState<boolean | null>(null);
  const [relato, setRelato] = useState("");
  const [descumprimento, setDescumprimento] = useState<boolean | null>(null);
  const [encaminhamentos, setEncaminhamentos] = useState<Encaminhamento[] | null>(null);
  const [observacoes, setObservacoes] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [semRede, setSemRede] = useState(false);
  const ativo = useRef(true);

  useEffect(() => {
    ativo.current = true;
    api<VisitaGuarnicao>(`/api/guarnicao/visitas/${id}`, { acao: true })
      .then(setVisita)
      .catch((e) => e instanceof ErroApi && e.status === 404 && setForaDaAgenda(true));
    return () => {
      ativo.current = false;
    };
  }, [id]);

  const completo = encontrada === false || (encontrada === true && procurou !== null && descumprimento !== null);
  const corpo = {
    encontrada,
    procurou: encontrada ? procurou : null,
    relato_procura: encontrada && procurou ? relato.trim() : "",
    descumprimento: encontrada ? descumprimento : null,
    encaminhamentos: encontrada ? (encaminhamentos ?? []) : [],
    observacoes: observacoes.trim(),
  };

  const enviar = useCallback(async () => {
    setEnviando(true);
    setErro("");
    try {
      await api(`/api/guarnicao/visitas/${id}/registro`, { method: "POST", acao: true, corpo });
      recarregar();
      navegar("/guarnicao", { state: { aviso: "Visita registrada." } });
    } catch (e) {
      if (!ativo.current) return;
      if (e instanceof ErroApi && e.status === 409) {
        recarregar();
        navegar("/guarnicao", { state: { aviso: "Esta visita já estava registrada." } });
      } else if (e instanceof ErroApi && e.status === 404) {
        setSemRede(false);
        setErro(FORA_DA_AGENDA);
      } else if (e instanceof ErroApi && e.status < 500) {
        setSemRede(false);
        setErro(((e.detalhe as { detail?: unknown })?.detail as string) || "Confira as respostas.");
      } else {
        setSemRede(true);
      }
      setEnviando(false);
    }
  }, [id, JSON.stringify(corpo), navegar, recarregar]);

  useEffect(() => {
    if (!semRede) return;
    const t = setTimeout(enviar, REENVIO_MS);
    return () => clearTimeout(t);
  }, [semRede, enviar]);

  const alternarEncaminhamento = (e: Encaminhamento | "nenhum") => {
    if (e === "nenhum") return setEncaminhamentos([]);
    const atuais = encaminhamentos ?? [];
    setEncaminhamentos(atuais.includes(e) ? atuais.filter((x) => x !== e) : [...atuais, e]);
  };

  if (foraDaAgenda) return <p className="erro">Esta visita não está mais na sua agenda.</p>;
  if (!visita) return <p className="carregando">Carregando…</p>;
  return (
    <section className="pilha">
      <Link to="/guarnicao">‹ Visitas</Link>
      <div>
        <h1>{visita.nome_assistida}</h1>
        <p className="suave">{`${visita.local_visita} · ${rotuloMedida(visita.numero)}`}</p>
      </div>
      <div className="pergunta" role="group" aria-label="1. Encontrou a assistida?">
        <span className="q">1. Encontrou a assistida?</span>
        <SimNao rotulo="Encontrou a assistida?" valor={encontrada} aoMudar={setEncontrada} />
      </div>
      {encontrada && (
        <>
          <div className="pergunta" role="group" aria-label="2. Desde a última visita, ele procurou ou ameaçou?">
            <span className="q">2. Desde a última visita, ele procurou ou ameaçou?</span>
            <SimNao rotulo="Procurou ou ameaçou?" valor={procurou} aoMudar={setProcurou} alerta />
            {procurou && (
              <label>
                O que aconteceu
                <textarea rows={2} value={relato} maxLength={2000} onChange={(e) => setRelato(e.target.value)} />
              </label>
            )}
          </div>
          <div className="pergunta" role="group" aria-label="3. Há sinais de descumprimento?">
            <span className="q">3. Há sinais de descumprimento?</span>
            <SimNao rotulo="Sinais de descumprimento?" valor={descumprimento} aoMudar={setDescumprimento} alerta />
            <p className="nota">Vai para avaliação no painel. Não vira violação confirmada.</p>
          </div>
          <div className="pergunta" role="group" aria-label="4. Encaminhamento à rede">
            <span className="q">
              4. Encaminhamento à rede <Suposicao id="rede" curto />
            </span>
            <div className="opcoes">
              {(Object.keys(ROTULO_ENCAMINHAMENTO) as Encaminhamento[]).map((e) => (
                <button key={e} type="button" className="opcao" aria-pressed={(encaminhamentos ?? []).includes(e)} onClick={() => alternarEncaminhamento(e)}>
                  {ROTULO_ENCAMINHAMENTO[e]}
                </button>
              ))}
              <button type="button" className="opcao" aria-pressed={encaminhamentos !== null && encaminhamentos.length === 0} onClick={() => alternarEncaminhamento("nenhum")}>
                Nenhum
              </button>
            </div>
          </div>
        </>
      )}
      <label className="pergunta">
        <span className="q">5. Observações</span>
        <textarea rows={3} value={observacoes} maxLength={2000} onChange={(e) => setObservacoes(e.target.value)} aria-label="5. Observações" />
      </label>
      {semRede && (
        <div role="status" className="estado-rede">
          <p>{SEM_REDE}</p>
          <button type="button" className="botao-secundario" onClick={enviar} disabled={enviando}>
            Tentar agora
          </button>
        </div>
      )}
      {erro && (
        <p role="alert" className="erro">
          {erro}
        </p>
      )}
      <button type="button" className="botao-primario botao-grande" disabled={!completo || enviando} onClick={enviar}>
        Enviar registro
      </button>
    </section>
  );
}
