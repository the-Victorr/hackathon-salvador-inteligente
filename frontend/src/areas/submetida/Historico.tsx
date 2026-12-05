import { useEffect, useState } from "react";
import { CalendarDays } from "lucide-react";
import { api } from "../../lib/api";
import { CARTAO, TITULO, TelaCelular } from "../ui";

export default function Historico() {
  const [itens, setItens] = useState<{ data: string }[]>([]);
  useEffect(() => {
    api<{ data: string }[]>("/api/submetida/avisos").then(setItens).catch(() => {});
  }, []);
  const formatar = (iso: string) => iso.split("-").reverse().join("/");
  return (
    <TelaCelular>
      <h1 className={TITULO}>Avisos recebidos</h1>
      <p className="text-[14px] text-suave">Só a data de cada aviso.</p>
      {itens.length === 0 ? (
        <p className={`${CARTAO} text-[15px] text-suave`}>Nenhum aviso.</p>
      ) : (
        <ul className="flex list-none flex-col gap-2.5 pl-0">
          {itens.map((i, k) => (
            <li key={`${i.data}-${k}`} className={`${CARTAO} flex items-center gap-3`}>
              <span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-fundo text-primaria">
                <CalendarDays className="h-[18px] w-[18px]" strokeWidth={1.9} aria-hidden="true" />
              </span>
              <span className="text-[15px] font-medium text-texto">{formatar(i.data)}</span>
            </li>
          ))}
        </ul>
      )}
    </TelaCelular>
  );
}
