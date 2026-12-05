import { useCallback, useEffect, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { EstadoRede } from "../../componentes/EstadoRede";
import { FaixaDemo } from "../../componentes/FaixaDemo";
import { Protegido } from "../../componentes/Protegido";
import { api } from "../../lib/api";
import { type Mensagem, useTempoReal } from "../../lib/tempoReal";
import { ConexaoContexto } from "../comum";
import { type Agenda, GuarnicaoContexto } from "./contexto";

function Conteudo() {
  const navegar = useNavigate();
  const [agenda, setAgenda] = useState<Agenda | null>(null);
  // só a abertura da tela conta como ação da pessoa; recargas por tempo real não renovam os 15 min
  const recarregar = useCallback((acao = false) => {
    api<Agenda>("/api/guarnicao/agenda", { acao }).then(setAgenda).catch(() => {});
  }, []);
  useEffect(() => {
    recarregar(true);
  }, [recarregar]);
  const { conectado } = useTempoReal(
    (m: Mensagem) => {
      if (m.tipo === "reiniciar") navegar("/guarnicao", { replace: true });
      if (m.tipo === "agenda" || m.tipo === "reiniciar") recarregar();
    },
    () => recarregar(),
  );
  const sair = async () => {
    await api("/api/sair", { method: "POST" }).catch(() => {});
    navegar("/entrar", { replace: true });
  };
  return (
    <ConexaoContexto.Provider value={{ conectado }}>
      <GuarnicaoContexto.Provider value={{ agenda, recarregar: () => recarregar() }}>
        <div className="area area-celular area-guarnicao">
          <FaixaDemo />
          <header className="cabecalho-celular">
            <p>
              <strong>Guarda</strong>
              {agenda ? ` · ${agenda.guarnicao.nome}` : ""}
            </p>
            {agenda && <p className="nota">{`Viatura ${agenda.guarnicao.viatura} (fictícia) · ${agenda.guarnicao.integrantes}`}</p>}
          </header>
          <EstadoRede conectado={conectado} />
          <main className="conteudo-celular">
            <Outlet />
          </main>
          <nav className="nav-celular" aria-label="Navegação">
            <NavLink to="/guarnicao" end>
              Visitas
            </NavLink>
            <button type="button" className="link-nav" onClick={sair}>
              Sair
            </button>
          </nav>
        </div>
      </GuarnicaoContexto.Provider>
    </ConexaoContexto.Provider>
  );
}

export default function Layout() {
  return <Protegido papel="guarnicao">{() => <Conteudo />}</Protegido>;
}
