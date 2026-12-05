import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { EstadoRede } from "../../componentes/EstadoRede";
import { FaixaDemo } from "../../componentes/FaixaDemo";
import { Identidade } from "../../componentes/Identidade";
import { Protegido } from "../../componentes/Protegido";
import { api } from "../../lib/api";
import { type Mensagem, useTempoReal } from "../../lib/tempoReal";
import { ConexaoContexto } from "../comum";

type Estado = { aviso_pendente: { id: number; confianca: string } | null };

function Conteudo() {
  const navegar = useNavigate();
  const abrirAviso = (id: unknown, confianca: unknown) => navegar(`/protegida/aviso/${id}`, { state: { confianca } });
  const { conectado } = useTempoReal(
    (m: Mensagem) => {
      if (m.tipo === "aviso_aproximacao") abrirAviso(m.id, m.confianca);
      if (m.tipo === "reiniciar") navegar("/protegida", { replace: true });
    },
    () => {
      api<Estado>("/api/protegida/estado")
        .then((e) => e.aviso_pendente && abrirAviso(e.aviso_pendente.id, e.aviso_pendente.confianca))
        .catch(() => {});
    },
  );
  return (
    <ConexaoContexto.Provider value={{ conectado }}>
      <div className="area area-celular area-protegida">
        <FaixaDemo />
        <Identidade />
        <EstadoRede conectado={conectado} />
        <main className="conteudo-celular">
          <Outlet />
        </main>
        <nav className="nav-celular" aria-label="Navegação">
          <NavLink to="/protegida" end>
            Início
          </NavLink>
          <NavLink to="/protegida/relatos">Relatos</NavLink>
          <NavLink to="/protegida/orientacoes">Orientações</NavLink>
        </nav>
      </div>
    </ConexaoContexto.Provider>
  );
}

export default function Layout() {
  return <Protegido papel="protegida">{() => <Conteudo />}</Protegido>;
}
