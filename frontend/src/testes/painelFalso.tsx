import { render } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import RotasArea from "../areas/painel/rotas";
import { fetchFalso } from "./fetchFalso";

export const euPainel = { nome: "Agente", papel: "painel", apresentador: true, rotulo_identidade: "Você é: Agente, agente da equipe de acompanhamento (fictício)", precisa_otp: false };

export const hojeFalso = (extra: Record<string, unknown> = {}) => ({
  visitas_planejadas: 12, visitas_feitas: 6, rota: [], eventos_tecnicos: 2, relatos: 1, emergencias_abertas: [],
  medidas_aguardando: 5, comunicacoes_a_preparar: [{ numero: "0012", motivo: "descumprimento" }], extras_alerta: 2, atrasadas: 1,
  por_guarnicao: [
    { id: 1, nome: "Guarnição Lilás 1", feitas: 3, total: 5, extras_pendentes: 1, atrasadas: 0, maior_atraso: 0 },
    { id: 2, nome: "Guarnição Lilás 2", feitas: 2, total: 4, extras_pendentes: 0, atrasadas: 1, maior_atraso: 2 },
  ],
  ...extra,
});

export const guarnicoesFalsas = [
  { id: 1, nome: "Guarnição Lilás 1", viatura: "9.4512" },
  { id: 2, nome: "Guarnição Lilás 2", viatura: "9.4518" },
  { id: 3, nome: "Guarnição Lilás 3", viatura: "9.4523" },
];

/** Monta a área do painel com as rotas falsas básicas e as extras do teste. */
export function montarPainel(rota: string, extra: Record<string, unknown> = {}) {
  const chamadas = fetchFalso({
    "/api/eu": euPainel,
    "/api/csrf": { ok: true },
    "/api/painel/hoje": hojeFalso(),
    "/api/painel/rotina/guarnicoes": guarnicoesFalsas,
    "/api/painel/demo/estado": { cenario: null, velocidade: 1, pausado: false, t_sim: 0, falhas: { protegida: [], submetida: [] } },
    "POST /api/painel/sessao/renovar": { ok: true },
    ...extra,
  });
  render(
    <MemoryRouter initialEntries={[rota]}>
      <Routes>
        <Route path="/painel/*" element={<RotasArea />} />
      </Routes>
    </MemoryRouter>,
  );
  return chamadas;
}
