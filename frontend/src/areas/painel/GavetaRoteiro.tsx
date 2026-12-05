import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import { definirMarcasVisiveis, useMarcasSuposicao } from "../../lib/suposicoes";

type Estado = { cenario: string | null; velocidade: number; pausado: boolean; t_sim: number; falhas: Record<string, string[]> };
const CENARIOS = [
  ["A", "A · Encontro no shopping"],
  ["B", "B · Recorrência"],
  ["C", "C · Emergência"],
  ["R", "R · Sem internet (retroativo)"],
] as const;
const FALHAS = [
  ["sem_internet", "Sem internet"],
  ["gps_impreciso", "GPS impreciso"],
  ["indisponivel", "Aparelho indisponível"],
] as const;

/** Controles do apresentador. Escondida; abre com Ctrl+Shift+D. */
export function GavetaRoteiro() {
  const [aberta, setAberta] = useState(false);
  const [velocidade, setVelocidade] = useState(5);
  const [estado, setEstado] = useState<Estado | null>(null);
  const marcas = useMarcasSuposicao();

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "d") {
        e.preventDefault();
        setAberta((a) => !a);
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, []);
  useEffect(() => {
    if (aberta) api<Estado>("/api/painel/demo/estado").then(setEstado).catch(() => {});
  }, [aberta]);

  const chamar = (caminho: string, corpo?: unknown) =>
    api<Estado>(`/api/painel/demo/${caminho}`, { method: "POST", corpo, acao: true }).then(setEstado).catch(() => {});

  if (!aberta) return null;
  return (
    <aside role="dialog" aria-label="Roteiro da demo" className="gaveta">
      <div className="gaveta-topo">
        <strong>Roteiro da demo</strong>
        <button type="button" className="botao-secundario" onClick={() => setAberta(false)}>
          Fechar
        </button>
      </div>
      <p className="rotulo-pequeno">Velocidade do deslocamento</p>
      <div className="linha-botoes">
        {[1, 5, 20].map((v) => (
          <button key={v} type="button" aria-pressed={velocidade === v} className={velocidade === v ? "botao-primario" : "botao-secundario"} onClick={() => setVelocidade(v)}>
            {v}×
          </button>
        ))}
      </div>
      <p className="rotulo-pequeno">Cenários</p>
      <div className="pilha-compacta">
        {CENARIOS.map(([c, rotulo]) => (
          <button key={c} type="button" className="botao-secundario" onClick={() => chamar("iniciar", { cenario: c, velocidade })}>
            {rotulo}
          </button>
        ))}
      </div>
      <div className="linha-botoes">
        <button type="button" className="botao-secundario" onClick={() => chamar(estado?.pausado ? "retomar" : "pausar")}>
          {estado?.pausado ? "Retomar" : "Pausar"}
        </button>
        <button type="button" className="botao-perigo" onClick={() => chamar("reiniciar")}>
          Reiniciar tudo
        </button>
      </div>
      {(["protegida", "submetida"] as const).map((ator) => (
        <div key={ator}>
          <p className="rotulo-pequeno">Falhas · {ator === "protegida" ? "celular da protegida" : "celular da pessoa submetida"}</p>
          <div className="linha-botoes">
            {FALHAS.map(([tipo, rotulo]) => {
              const ativa = estado?.falhas?.[ator]?.includes(tipo) ?? false;
              return (
                <button key={tipo} type="button" aria-pressed={ativa} className={ativa ? "botao-perigo" : "botao-secundario"} onClick={() => chamar("falha", { ator, tipo, ativa: !ativa })}>
                  {rotulo}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <label className="linha-inline">
        <input type="checkbox" checked={marcas} onChange={(e) => definirMarcasVisiveis(e.target.checked)} />
        Mostrar marcas de suposição
      </label>
      {estado && (
        <p className="nota">
          Cenário: {estado.cenario ?? "nenhum"} · tempo simulado: {Math.round(estado.t_sim)} s{estado.pausado ? " · pausado" : ""}
        </p>
      )}
    </aside>
  );
}
