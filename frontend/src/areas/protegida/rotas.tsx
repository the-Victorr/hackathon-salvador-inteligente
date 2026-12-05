import { Route, Routes } from "react-router-dom";
import Aviso from "./Aviso";
import Emergencia from "./Emergencia";
import Inicio from "./Inicio";
import Layout from "./Layout";
import Orientacoes from "./Orientacoes";
import Relatos from "./Relatos";

export default function RotasArea() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Inicio />} />
        <Route path="aviso/:id" element={<Aviso />} />
        <Route path="emergencia" element={<Emergencia />} />
        <Route path="relatos" element={<Relatos />} />
        <Route path="orientacoes" element={<Orientacoes />} />
      </Route>
    </Routes>
  );
}
