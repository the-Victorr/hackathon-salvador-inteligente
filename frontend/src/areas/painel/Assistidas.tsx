import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../lib/api";
import { useAoAtualizar } from "./contexto";

type Item = { id: number; numero: string; vara: string; prioridade: string; bairro: string; nome_protegida: string; evento_novo: boolean; recorrencia: boolean };
const PRIORIDADE: Record<string, string> = { alta: "Alta", media: "Média", baixa: "Baixa" };

export default function Assistidas() {
  const [itens, setItens] = useState<Item[]>([]);
  const [filtro, setFiltro] = useState({ bairro: "", prioridade: "", vara: "" });
  const carregar = useCallback((acao = false) => api<Item[]>("/api/painel/casos", { acao }).then(setItens).catch(() => {}), []);
  useEffect(() => {
    carregar(true);
  }, [carregar]);
  useAoAtualizar(() => carregar());
  const opcoes = (campo: keyof Item) => [...new Set(itens.map((i) => String(i[campo])))].sort();
  const visiveis = useMemo(
    () => itens.filter((i) => (!filtro.bairro || i.bairro === filtro.bairro) && (!filtro.prioridade || i.prioridade === filtro.prioridade) && (!filtro.vara || i.vara === filtro.vara)),
    [itens, filtro],
  );
  return (
    <section className="pilha">
      <h1>Assistidas ({visiveis.length})</h1>
      <div className="linha-filtros">
        {(["bairro", "prioridade", "vara"] as const).map((campo) => (
          <label key={campo}>
            {campo === "bairro" ? "Bairro" : campo === "prioridade" ? "Prioridade" : "Vara"}
            <select value={filtro[campo]} onChange={(e) => setFiltro({ ...filtro, [campo]: e.target.value })}>
              <option value="">Todos</option>
              {opcoes(campo).map((o) => (
                <option key={o} value={o}>
                  {campo === "prioridade" ? PRIORIDADE[o] : o}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <table className="tabela">
        <thead>
          <tr>
            <th>Caso</th>
            <th>Assistida</th>
            <th>Bairro</th>
            <th>Prioridade</th>
            <th>Situação</th>
          </tr>
        </thead>
        <tbody>
          {visiveis.map((i) => (
            <tr key={i.id}>
              <td>
                <Link to={`/painel/casos/${i.id}`}>{i.numero}</Link>
              </td>
              <td>{i.nome_protegida}</td>
              <td>{i.bairro}</td>
              <td>{PRIORIDADE[i.prioridade]}</td>
              <td>
                {i.evento_novo && <span className="selo selo-alerta">Evento novo</span>}
                {i.recorrencia && <span className="selo selo-recorrencia">padrão para avaliação da equipe</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
