import { Route, Routes } from "react-router-dom";
import Assistidas from "./Assistidas";
import Caso from "./Caso";
import Comunicacoes from "./Comunicacoes";
import Hoje from "./Hoje";
import Indicadores from "./Indicadores";
import Layout from "./Layout";
import MedidasRecebidas from "./MedidasRecebidas";
import MontarComunicacao from "./MontarComunicacao";
import NaoFaz from "./NaoFaz";
import Perguntas from "./Perguntas";
import VisitasDoDia from "./VisitasDoDia";

export default function RotasArea() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Hoje />} />
        <Route path="visitas" element={<VisitasDoDia />} />
        <Route path="medidas-recebidas" element={<MedidasRecebidas />} />
        <Route path="assistidas" element={<Assistidas />} />
        <Route path="casos/:id" element={<Caso />} />
        <Route path="indicadores" element={<Indicadores />} />
        <Route path="nao-faz" element={<NaoFaz />} />
        <Route path="comunicacoes" element={<Comunicacoes />} />
        <Route path="comunicacoes/:id" element={<MontarComunicacao />} />
        <Route path="perguntas" element={<Perguntas />} />
      </Route>
    </Routes>
  );
}
