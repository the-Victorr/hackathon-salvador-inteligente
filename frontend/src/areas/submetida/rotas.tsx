import { Route, Routes } from "react-router-dom";
import Aviso from "./Aviso";
import Historico from "./Historico";
import Layout from "./Layout";
import Obrigacoes from "./Obrigacoes";
import Reeducacao from "./Reeducacao";
import Relato from "./Relato";

export default function RotasArea() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Obrigacoes />} />
        <Route path="aviso" element={<Aviso />} />
        <Route path="reeducacao" element={<Reeducacao />} />
        <Route path="historico" element={<Historico />} />
        <Route path="relato" element={<Relato />} />
      </Route>
    </Routes>
  );
}
