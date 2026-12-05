import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ChevronLeft, RotateCw, WifiOff } from "lucide-react";
import { Suposicao } from "../../componentes/Suposicao";
import { api, ErroApi } from "../../lib/api";
import { type Encaminhamento, ROTULO_ENCAMINHAMENTO, rotuloMedida } from "../../lib/medida";
import { CARTAO, TITULO, TelaCelular } from "../ui";
import { useGuarnicao, type VisitaGuarnicao } from "./contexto";

const REENVIO_MS = 5000;
const SEM_REDE = "Sem conexão. O registro continua na tela e vamos tentar de novo.";
const FORA_DA_AGENDA = "Esta visita não está mais na sua agenda. O que você digitou continua aqui.";

const OPCAO = "h-11 rounded-full px-5 text-[14.5px] font-semibold transition-colors";
const opcaoClasse = (on: boolean, alerta = false) =>
  on
    ? alerta
      ? "text-white"
      : "bg-primaria text-white"
    : "border-[1.5px] border-borda bg-fundo text-suave hover:text-texto";

function SimNao({ rotulo, valor, aoMudar, alerta = false }: { rotulo: string; valor: boolean | null; aoMudar: (v: boolean) => void; alerta?: boolean }) {
  return (
    <div className="mt-2 flex gap-2.5">
      <button
        type="button"
        className={`${OPCAO} flex-1 ${opcaoClasse(valor === true, alerta)}`}
        style={valor === true && alerta ? { background: "var(--cor-alerta)" } : undefined}
        aria-pressed={valor === true}
        onClick={() => aoMudar(true)}
      >
        Sim
      </button>
      <button type="button" className={`${OPCAO} flex-1 ${opcaoClasse(valor === false)}`} aria-pressed={valor === false} onClick={() => aoMudar(false)}>
        Não
      </button>
      <span className="sr-only">{rotulo}</span>
    </div>
  );
}

const Pergunta = ({ rotulo, children, titulo }: { rotulo: string; titulo: React.ReactNode; children: React.ReactNode }) => (
  <div className={CARTAO} role="group" aria-label={rotulo}>
    <span className="block text-[15px] font-semibold text-texto">{titulo}</span>
    {children}
  </div>
);

const TEXTAREA =
  "mt-2 w-full resize-none rounded-xl border-[1.5px] border-borda bg-fundo p-3 text-[15px] text-texto outline-none transition-[border-color,box-shadow] focus-visible:border-primaria focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--cor-primaria)_20%,transparent)]";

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
    <TelaCelular>
      <Link to="/guarnicao" className="inline-flex w-fit items-center gap-1 text-[14px] font-semibold text-primaria">
        <ChevronLeft className="h-4 w-4" strokeWidth={2.4} aria-hidden="true" /> Visitas
      </Link>
      <div>
        <h1 className={TITULO}>{visita.nome_assistida}</h1>
        <p className="mt-0.5 text-[14px] text-suave">{`${visita.local_visita} · ${rotuloMedida(visita.numero)}`}</p>
      </div>

      <Pergunta rotulo="1. Encontrou a assistida?" titulo="1. Encontrou a assistida?">
        <SimNao rotulo="Encontrou a assistida?" valor={encontrada} aoMudar={setEncontrada} />
      </Pergunta>

      {encontrada && (
        <>
          <Pergunta rotulo="2. Desde a última visita, ele procurou ou ameaçou?" titulo="2. Desde a última visita, ele procurou ou ameaçou?">
            <SimNao rotulo="Procurou ou ameaçou?" valor={procurou} aoMudar={setProcurou} alerta />
            {procurou && (
              <label className="mt-2 grid gap-1.5 text-[13.5px] font-medium text-suave">
                O que aconteceu
                <textarea rows={2} value={relato} maxLength={2000} onChange={(e) => setRelato(e.target.value)} className={TEXTAREA} />
              </label>
            )}
          </Pergunta>

          <Pergunta rotulo="3. Há sinais de descumprimento?" titulo="3. Há sinais de descumprimento?">
            <SimNao rotulo="Sinais de descumprimento?" valor={descumprimento} aoMudar={setDescumprimento} alerta />
            <p className="mt-2 text-[12.5px] text-suave">Vai para avaliação no painel. Não vira violação confirmada.</p>
          </Pergunta>

          <Pergunta rotulo="4. Encaminhamento à rede" titulo={<>4. Encaminhamento à rede <Suposicao id="rede" curto /></>}>
            <div className="mt-2 flex flex-wrap gap-2">
              {(Object.keys(ROTULO_ENCAMINHAMENTO) as Encaminhamento[]).map((e) => (
                <button key={e} type="button" className={`${OPCAO} ${opcaoClasse((encaminhamentos ?? []).includes(e))}`} aria-pressed={(encaminhamentos ?? []).includes(e)} onClick={() => alternarEncaminhamento(e)}>
                  {ROTULO_ENCAMINHAMENTO[e]}
                </button>
              ))}
              <button type="button" className={`${OPCAO} ${opcaoClasse(encaminhamentos !== null && encaminhamentos.length === 0)}`} aria-pressed={encaminhamentos !== null && encaminhamentos.length === 0} onClick={() => alternarEncaminhamento("nenhum")}>
                Nenhum
              </button>
            </div>
          </Pergunta>
        </>
      )}

      <div className={CARTAO}>
        <label className="grid gap-1.5">
          <span className="text-[15px] font-semibold text-texto">5. Observações</span>
          <textarea rows={3} value={observacoes} maxLength={2000} onChange={(e) => setObservacoes(e.target.value)} aria-label="5. Observações" className={TEXTAREA} />
        </label>
      </div>

      {semRede && (
        <div role="status" className={`${CARTAO} flex items-center justify-between gap-3`}>
          <p className="inline-flex items-center gap-2 text-[14px] text-suave"><WifiOff className="h-4 w-4 flex-none text-alerta" strokeWidth={2} aria-hidden="true" />{SEM_REDE}</p>
          <button type="button" className="inline-flex h-10 flex-none items-center gap-1.5 rounded-full border-[1.5px] border-borda bg-fundo px-4 text-[13.5px] font-semibold text-texto disabled:opacity-60" onClick={enviar} disabled={enviando}>
            <RotateCw className="h-4 w-4" strokeWidth={2} aria-hidden="true" /> Tentar agora
          </button>
        </div>
      )}
      {erro && (
        <p role="alert" className="text-[14px] font-semibold text-perigo">
          {erro}
        </p>
      )}
      <button type="button" className="inline-flex h-13 items-center justify-center rounded-[18px] bg-primaria px-6 py-4 text-[16px] font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-50" disabled={!completo || enviando} onClick={enviar}>
        Enviar registro
      </button>
    </TelaCelular>
  );
}
