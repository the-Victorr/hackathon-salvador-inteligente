import { useEffect, useState } from "react";
import { api, type Eu } from "../lib/api";

export function Identidade() {
  const [eu, setEu] = useState<Eu | null>(null);
  useEffect(() => {
    api<Eu>("/api/eu").then(setEu).catch(() => setEu(null));
  }, []);
  if (!eu) return null;
  return <p className="identidade">{eu.rotulo_identidade}</p>;
}
