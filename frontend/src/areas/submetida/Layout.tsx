import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { EstadoRede } from "../../componentes/EstadoRede";
import { FaixaDemo } from "../../componentes/FaixaDemo";
import { Identidade } from "../../componentes/Identidade";
import { Protegido } from "../../componentes/Protegido";
import { api } from "../../lib/api";
import { type Mensagem, useTempoReal } from "../../lib/tempoReal";
import { ConexaoContexto } from "../comum";

type Aviso = { tipo: string; texto: string };

function Conteudo() {
  const navegar = useNavigate();
  const mostrar = (aviso: Aviso) => navegar("/submetida/aviso", { state: { texto: aviso.texto } });
  const { conectado } = useTempoReal(
    (m: Mensagem) => {
      if (m.tipo === "aviso_afastamento") mostrar(m as unknown as Aviso);
      if (m.tipo === "reiniciar") navegar("/submetida", { replace: true });
    },
    () => {
      api<{ aviso: Aviso | null }>("/api/submetida/estado")
        .then((e) => e.aviso && mostrar(e.aviso))
        .catch(() => {});
    },
  );
  return (
    <ConexaoContexto.Provider value={{ conectado }}>
      <div className="area area-celular area-submetida">
        <FaixaDemo />
        <Identidade />
        <EstadoRede conectado={conectado} />
        <main className="conteudo-celular">
          <Outlet />
        </main>
        <nav className="nav-celular" aria-label="Navegação">
          <NavLink to="/submetida" end>
            Obrigações
          </NavLink>
          <NavLink to="/submetida/reeducacao">Reeducação</NavLink>
          <NavLink to="/submetida/historico">Histórico</NavLink>
          <NavLink to="/submetida/relato">Relato</NavLink>
        </nav>
      </div>
    </ConexaoContexto.Provider>
  );
}

export default function Layout() {
  return <Protegido papel="submetida">{() => <Conteudo />}</Protegido>;
}
