import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { EstadoRede } from "../../componentes/EstadoRede";
import { FaixaDemo } from "../../componentes/FaixaDemo";
import { Protegido } from "../../componentes/Protegido";
import { api, type Eu } from "../../lib/api";
import { type Mensagem, useTempoReal } from "../../lib/tempoReal";
import { AvisoSessao } from "./AvisoSessao";
import { emitirAtualizacao, PainelContexto } from "./contexto";
import { GavetaRoteiro } from "./GavetaRoteiro";

function Conteudo({ eu }: { eu: Eu }) {
  const navegar = useNavigate();
  const sair = async () => {
    await api("/api/sair", { method: "POST" }).catch(() => {});
    navegar("/entrar", { replace: true });
  };
  const { conectado } = useTempoReal(
    (m: Mensagem) => {
      if (m.tipo === "reiniciar") navegar("/painel");
      emitirAtualizacao(m as never);
    },
    () => emitirAtualizacao({ tipo: "ressincronizar" }),
  );
  return (
    <PainelContexto.Provider value={{ eu, conectado }}>
      <div className="area area-painel">
        <FaixaDemo />
        <header className="cabecalho-painel">
          <div>
            <strong>Guarda</strong> <span className="suave">· Painel da equipe (demonstração)</span>
          </div>
          <nav aria-label="Seções">
            <NavLink to="/painel" end>
              Hoje
            </NavLink>
            <NavLink to="/painel/visitas">Visitas do dia</NavLink>
            <NavLink to="/painel/medidas-recebidas">Medidas recebidas</NavLink>
            <NavLink to="/painel/assistidas">Assistidas</NavLink>
            <NavLink to="/painel/comunicacoes">Comunicações</NavLink>
            <NavLink to="/painel/indicadores">Indicadores</NavLink>
          </nav>
          <span className="suave">
            {eu.rotulo_identidade}
            {" · "}
            <button type="button" className="link-nav" onClick={sair}>
              Sair
            </button>
          </span>
        </header>
        <EstadoRede conectado={conectado} />
        <main className="conteudo-painel">
          <Outlet />
        </main>
        <footer className="rodape-painel">
          <span>
            <NavLink to="/painel/nao-faz">O que esta demonstração não faz</NavLink>
            {" · "}
            <NavLink to="/painel/perguntas">Perguntas para a equipe</NavLink>
          </span>
          <span className="suave">Mapa © OpenStreetMap (ODbL) · Protomaps</span>
        </footer>
        <AvisoSessao />
        {eu.apresentador && <GavetaRoteiro />}
      </div>
    </PainelContexto.Provider>
  );
}

export default function Layout() {
  return <Protegido papel="painel">{(eu) => <Conteudo eu={eu} />}</Protegido>;
}
