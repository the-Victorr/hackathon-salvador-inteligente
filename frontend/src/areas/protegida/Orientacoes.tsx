import { LifeBuoy, ShieldAlert } from "lucide-react";
import { CARTAO, ROTULO, TITULO, TelaCelular } from "../ui";

const Item = ({ children }: { children: React.ReactNode }) => (
  <li className="flex gap-2.5"><span className="mt-[9px] h-1.5 w-1.5 flex-none rounded-full bg-primaria" aria-hidden="true" />{children}</li>
);

export default function Orientacoes() {
  return (
    <TelaCelular>
      <h1 className={TITULO}>Orientações</h1>
      <div className={CARTAO}>
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-[18px] w-[18px] text-primaria" strokeWidth={1.9} aria-hidden="true" />
          <span className={ROTULO}>Se receber um aviso</span>
        </div>
        <ul className="mt-3 flex list-none flex-col gap-2.5 pl-0 text-[14.5px] leading-[1.45] text-texto">
          <Item>Vá para um lugar movimentado, como uma loja ou a segurança do local.</Item>
          <Item>Se sentir risco, use "Pedir ajuda".</Item>
          <Item>Depois, registre o que aconteceu em "Relatos".</Item>
        </ul>
      </div>
      <div className={CARTAO}>
        <div className="flex items-center gap-2">
          <LifeBuoy className="h-[18px] w-[18px] text-primaria" strokeWidth={1.9} aria-hidden="true" />
          <span className={ROTULO}>Rede de apoio</span>
        </div>
        <ul className="mt-3 flex list-none flex-col gap-2.5 pl-0 text-[14.5px] leading-[1.45] text-texto">
          <Item>190: Polícia Militar (emergência)</Item>
          <Item>180: Central de Atendimento à Mulher</Item>
          <Item>Ronda Maria da Penha: acompanhamento da sua medida</Item>
        </ul>
        <p className="mt-3 text-[12.5px] text-suave">Nesta demonstração, nada é discado nem enviado de verdade.</p>
      </div>
    </TelaCelular>
  );
}
