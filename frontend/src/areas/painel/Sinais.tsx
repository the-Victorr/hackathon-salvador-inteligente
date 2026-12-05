import { useEffect, useState } from "react";
import { api } from "../../lib/api";

type Sinal = { chave: string; titulo: string; detalhe: string; datas: string[] };
export type Sinais = {
  nivel: "atencao" | "observar" | "sem_sinais";
  sinais: Sinal[];
  contagem_30d: number;
  imparcial: { submetida_entrou: number; protegida_entrou: number; afastou_apos_aviso: number };
  aviso: string;
  resumo: { texto: string; origem: "ia" | "automatico" };
};

const NIVEL: Record<Sinais["nivel"], { texto: string; classe: string }> = {
  atencao: { texto: "Atenção", classe: "selo-alerta" },
  observar: { texto: "Observar", classe: "" },
  sem_sinais: { texto: "Sem sinais", classe: "selo-ok" },
};

const dia = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });

export function SinaisPerseguicao({ medidaId, versao }: { medidaId: number; versao: number }) {
  const [d, setD] = useState<Sinais | null>(null);
  useEffect(() => {
    api<Sinais>(`/api/painel/casos/${medidaId}/sinais`).then(setD).catch(() => setD(null));
  }, [medidaId, versao]);
  if (!d) return null;
  const nivel = NIVEL[d.nivel];
  return (
    <div className={`cartao pilha-compacta cartao-sinais nivel-${d.nivel}`}>
      <div className="item-cabeca">
        <p className="rotulo-pequeno">Sinais de perseguição · 30 dias</p>
        <span className={`selo ${nivel.classe}`}>{nivel.texto}</span>
      </div>
      {d.sinais.length > 0 && (
        <ul className="lista-sinais">
          {d.sinais.map((s) => (
            <li key={s.chave}>
              <strong>{s.titulo}</strong>: {s.detalhe}
              {s.datas.length > 0 && <span className="nota"> ({s.datas.map(dia).join(", ")})</span>}
            </li>
          ))}
        </ul>
      )}
      <div className="resumo-ia">
        <span className="selo">{d.resumo.origem === "ia" ? "Resumo por IA" : "Resumo automático"}</span>
        <p>{d.resumo.texto}</p>
      </div>
      <div className="quadro-imparcial">
        <p className="rotulo-pequeno">Registro imparcial</p>
        <p>
          Quem entrou no raio: pessoa submetida {d.imparcial.submetida_entrou}× · protegida {d.imparcial.protegida_entrou}×
        </p>
        <p>Ele se afastou depois do aviso: {d.imparcial.afastou_apos_aviso}×</p>
      </div>
      <p className="aviso-nao-violacao">{d.aviso}</p>
    </div>
  );
}
