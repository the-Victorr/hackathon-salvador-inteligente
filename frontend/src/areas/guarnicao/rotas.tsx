import { Route, Routes } from "react-router-dom";
import Layout from "./Layout";
import RegistrarVisita from "./RegistrarVisita";
import Visitas from "./Visitas";

export default function RotasArea() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Visitas />} />
        <Route path="visitas/:id" element={<RegistrarVisita />} />
      </Route>
    </Routes>
  );
}
