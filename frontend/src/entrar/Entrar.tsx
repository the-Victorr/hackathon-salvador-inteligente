import { type FormEvent, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FaixaDemo } from "../componentes/FaixaDemo";
import { api, ErroApi, type Eu, garantirCsrf } from "../lib/api";

export function Entrar() {
  const navegar = useNavigate();
  const [usuario, setUsuario] = useState("");
  const [senha, setSenha] = useState("");
  const [codigo, setCodigo] = useState("");
  const [etapa, setEtapa] = useState<"senha" | "codigo">("senha");
  const [erro, setErro] = useState("");
  useEffect(() => {
    garantirCsrf();
  }, []);

  const seguir = (eu: Eu) => (eu.precisa_otp ? setEtapa("codigo") : navegar(`/${eu.papel}`, { replace: true }));
  const falhou = (e: unknown) => {
    const detalhe = e instanceof ErroApi ? (e.detalhe as { detail?: string })?.detail : undefined;
    setErro(detalhe ?? "Não foi possível entrar.");
  };

  const enviarSenha = async (ev: FormEvent) => {
    ev.preventDefault();
    setErro("");
    try {
      seguir(await api<Eu>("/api/entrar", { method: "POST", corpo: { usuario, senha }, acao: true }));
    } catch (e) {
      falhou(e);
    }
  };
  const enviarCodigo = async (ev: FormEvent) => {
    ev.preventDefault();
    setErro("");
    try {
      const eu = await api<Eu>("/api/entrar/otp", { method: "POST", corpo: { codigo }, acao: true });
      navegar(`/${eu.papel}`, { replace: true });
    } catch (e) {
      falhou(e);
    }
  };

  return (
    <div className="tela-entrar">
      <FaixaDemo />
      <main className="cartao-entrar">
        <h1>Guarda</h1>
        <p className="suave">Demonstração com dados fictícios</p>
        {etapa === "senha" ? (
          <form onSubmit={enviarSenha}>
            <label>
              Usuário
              <input value={usuario} onChange={(e) => setUsuario(e.target.value)} autoComplete="username" autoCapitalize="none" required />
            </label>
            <label>
              Senha
              <input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="current-password" required />
            </label>
            <button type="submit" className="botao-primario">
              Entrar
            </button>
          </form>
        ) : (
          <form onSubmit={enviarCodigo}>
            <label>
              Código do autenticador
              <input inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={codigo} onChange={(e) => setCodigo(e.target.value)} autoComplete="one-time-code" required />
            </label>
            <button type="submit" className="botao-primario">
              Confirmar código
            </button>
          </form>
        )}
        {erro && (
          <p className="erro" role="alert">
            {erro}
          </p>
        )}
      </main>
    </div>
  );
}
