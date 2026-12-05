import { type FormEvent, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronRight, Eye, EyeOff, KeyRound, ShieldCheck } from "lucide-react";
import { FaixaDemo } from "../componentes/FaixaDemo";
import { api, ErroApi, type Eu, garantirCsrf } from "../lib/api";

const CAMPO =
  "h-12 w-full rounded-xl border-[1.5px] border-borda bg-fundo px-3.5 text-[15px] text-texto outline-none transition-[border-color,box-shadow] focus-visible:border-primaria focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--cor-primaria)_20%,transparent)]";
const ROTULO = "grid gap-1.5 text-[13.5px] font-medium text-suave";

export function Entrar() {
  const navegar = useNavigate();
  const [usuario, setUsuario] = useState("");
  const [senha, setSenha] = useState("");
  const [verSenha, setVerSenha] = useState(false);
  const [codigo, setCodigo] = useState("");
  const [etapa, setEtapa] = useState<"senha" | "codigo">("senha");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const campoCodigo = useRef<HTMLInputElement>(null);
  useEffect(() => {
    garantirCsrf();
  }, []);
  useEffect(() => {
    if (etapa === "codigo") campoCodigo.current?.focus();
  }, [etapa]);

  const seguir = (eu: Eu) => (eu.precisa_otp ? setEtapa("codigo") : navegar(`/${eu.papel}`, { replace: true }));
  const falhou = (e: unknown) => {
    const detalhe = e instanceof ErroApi ? (e.detalhe as { detail?: string })?.detail : undefined;
    setErro(detalhe ?? "Não foi possível entrar.");
  };

  const enviarSenha = async (ev: FormEvent) => {
    ev.preventDefault();
    setErro("");
    setEnviando(true);
    try {
      seguir(await api<Eu>("/api/entrar", { method: "POST", corpo: { usuario, senha }, acao: true }));
    } catch (e) {
      falhou(e);
    } finally {
      setEnviando(false);
    }
  };
  const enviarCodigo = async (ev: FormEvent) => {
    ev.preventDefault();
    setErro("");
    setEnviando(true);
    try {
      const eu = await api<Eu>("/api/entrar/otp", { method: "POST", corpo: { codigo }, acao: true });
      navegar(`/${eu.papel}`, { replace: true });
    } catch (e) {
      falhou(e);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="flex min-h-[100dvh] flex-col bg-superficie">
      <FaixaDemo />
      <div className="grid flex-1 lg:grid-cols-2">
      {/* painel de marca (identidade do Guarda) */}
      <aside aria-hidden="true" className="relative hidden overflow-hidden lg:flex lg:flex-col lg:justify-end" style={{ background: "linear-gradient(135deg, var(--cor-primaria), color-mix(in srgb, var(--cor-primaria) 46%, #000))" }}>
        <div className="absolute inset-0 opacity-[0.12]" style={{ background: "repeating-radial-gradient(circle at 78% 70%, transparent 0 16px, #fff 17px 18px)" }} />
        <div className="relative p-12 text-white">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white/15"><ShieldCheck className="h-6 w-6" strokeWidth={2} /></span>
          <p className="mt-6 max-w-md text-[28px] font-semibold leading-9">Proteção que começa por avisar a tempo.</p>
          <p className="mt-3 max-w-md text-[15px] leading-6 text-white/85">
            Acompanhamento de medidas protetivas, com a equipe no comando e a decisão sempre humana.
          </p>
        </div>
      </aside>

      {/* formulário */}
      <main className="flex items-center justify-center px-4 py-8 sm:px-10">
        <div className="w-full max-w-[400px]">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-xl text-white" style={{ background: "var(--cor-primaria)" }}><ShieldCheck className="h-6 w-6" strokeWidth={2} aria-hidden="true" /></span>
            <span className="text-[24px] font-semibold tracking-[-0.03em] text-texto">Guarda</span>
          </div>

          {etapa === "senha" ? (
            <div className="mt-8">
              <h1 className="text-[26px] font-semibold tracking-[-0.03em] text-texto">Entre na sua conta</h1>
              <p className="mt-2 text-[14.5px] text-suave">Demonstração com dados fictícios.</p>
              <form onSubmit={enviarSenha} className="mt-7 flex flex-col gap-5">
                <label className={ROTULO}>
                  Usuário
                  <input className={CAMPO} value={usuario} onChange={(e) => setUsuario(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} required />
                </label>
                <label className={ROTULO}>
                  Senha
                  <span className="relative">
                    <input className={`${CAMPO} pr-11`} type={verSenha ? "text" : "password"} value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="current-password" required />
                    <button type="button" onClick={() => setVerSenha((v) => !v)} aria-label={verSenha ? "Ocultar senha" : "Mostrar senha"} className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-suave hover:text-texto">
                      {verSenha ? <EyeOff className="h-[18px] w-[18px]" strokeWidth={1.9} /> : <Eye className="h-[18px] w-[18px]" strokeWidth={1.9} />}
                    </button>
                  </span>
                </label>
                {erro && <p className="rounded-xl bg-[color-mix(in_srgb,var(--cor-perigo)_10%,transparent)] px-3.5 py-2.5 text-[13.5px] font-medium text-perigo" role="alert">{erro}</p>}
                <button type="submit" disabled={enviando} className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-primaria px-6 text-[15px] font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-60">
                  {enviando ? "Entrando…" : "Entrar"}
                  {!enviando && <ChevronRight className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" />}
                </button>
              </form>
            </div>
          ) : (
            <div className="mt-8">
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-fundo text-primaria"><KeyRound className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" /></span>
              <h1 className="mt-4 text-[26px] font-semibold tracking-[-0.03em] text-texto">Verificação em duas etapas</h1>
              <p className="mt-2 text-[14.5px] text-suave">Digite o código do seu aplicativo autenticador.</p>
              <form onSubmit={enviarCodigo} className="mt-7 flex flex-col gap-5">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="codigo-otp" className="text-[13.5px] font-medium text-suave">Código de 6 dígitos</label>
                  <input id="codigo-otp" ref={campoCodigo} aria-describedby="ajuda-otp" className={`${CAMPO} max-w-[220px] text-[22px] font-semibold tracking-[0.25em] tabular-nums`} inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={codigo} onChange={(e) => setCodigo(e.target.value.replace(/\D/g, "").slice(0, 6))} autoComplete="one-time-code" required />
                  <span id="ajuda-otp" className="text-[12.5px] text-suave">O código muda a cada 30 segundos.</span>
                </div>
                {erro && <p className="rounded-xl bg-[color-mix(in_srgb,var(--cor-perigo)_10%,transparent)] px-3.5 py-2.5 text-[13.5px] font-medium text-perigo" role="alert">{erro}</p>}
                <button type="submit" disabled={enviando} className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-primaria px-6 text-[15px] font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-60">
                  {enviando ? "Confirmando…" : "Confirmar código"}
                </button>
              </form>
            </div>
          )}
        </div>
      </main>
      </div>
    </div>
  );
}
