import { type ReactNode, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { api, type Eu } from "../lib/api";

/** Só mostra a área se a sessão for do papel certo; senão manda para /entrar. */
export function Protegido({ papel, children }: { papel: Eu["papel"]; children: (eu: Eu) => ReactNode }) {
  const [estado, setEstado] = useState<{ eu?: Eu; erro?: boolean }>({});
  useEffect(() => {
    api<Eu>("/api/eu")
      .then((eu) => setEstado({ eu }))
      .catch(() => setEstado({ erro: true }));
  }, []);
  if (estado.erro) return <Navigate to="/entrar" replace />;
  if (!estado.eu) return <p className="carregando">Carregando…</p>;
  if (estado.eu.papel !== papel || estado.eu.precisa_otp) return <Navigate to="/entrar" replace />;
  return <>{children(estado.eu)}</>;
}
