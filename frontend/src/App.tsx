import { lazy, Suspense, useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Entrar } from "./entrar/Entrar";
import { api, type Eu } from "./lib/api";

const AreaProtegida = lazy(() => import("./areas/protegida/rotas"));
const AreaSubmetida = lazy(() => import("./areas/submetida/rotas"));
const AreaPainel = lazy(() => import("./areas/painel/rotas"));
const AreaGuarnicao = lazy(() => import("./areas/guarnicao/rotas"));

function Inicio() {
  const [destino, setDestino] = useState<string | null>(null);
  useEffect(() => {
    api<Eu>("/api/eu")
      .then((eu) => setDestino(eu.precisa_otp ? "/entrar" : `/${eu.papel}`))
      .catch(() => setDestino("/entrar"));
  }, []);
  return destino ? <Navigate to={destino} replace /> : null;
}

export function Rotas() {
  return (
    <Suspense fallback={<p className="carregando">Carregando…</p>}>
      <Routes>
        <Route path="/" element={<Inicio />} />
        <Route path="/entrar" element={<Entrar />} />
        <Route path="/protegida/*" element={<AreaProtegida />} />
        <Route path="/submetida/*" element={<AreaSubmetida />} />
        <Route path="/painel/*" element={<AreaPainel />} />
        <Route path="/guarnicao/*" element={<AreaGuarnicao />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Rotas />
    </BrowserRouter>
  );
}
