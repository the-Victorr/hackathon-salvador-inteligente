import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Phone, WifiOff } from "lucide-react";
import { BotaoSegurar } from "../../componentes/BotaoSegurar";
import { api } from "../../lib/api";
import { useConexao } from "../comum";
import { CARTAO, ROTULO, TITULO, TelaCelular } from "../ui";

const NOVA_TENTATIVA_MS = 3000;

export default function Emergencia() {
  const { conectado } = useConexao();
  const [estado, setEstado] = useState<"pronto" | "fila" | "enviando" | "enviado">("pronto");
  const falhou = useRef(false);

  const enviar = useCallback(async () => {
    setEstado("enviando");
    try {
      await api("/api/protegida/emergencia", { method: "POST", acao: true });
      setEstado("enviado");
    } catch {
      falhou.current = true;
      setEstado("fila");
    }
  }, []);

  useEffect(() => {
    if (estado !== "fila" || !conectado) return;
    const t = setTimeout(enviar, falhou.current ? NOVA_TENTATIVA_MS : 0);
    return () => clearTimeout(t);
  }, [estado, conectado, enviar]);

  return (
    <TelaCelular>
      <h1 className={TITULO}>Pedir ajuda</h1>
      {estado === "enviado" ? (
        <p className={`${CARTAO} flex items-center justify-center gap-2 text-center text-[16px] font-semibold text-ok`} role="status">
          <Check className="h-5 w-5" strokeWidth={2.4} aria-hidden="true" />
          Pedido enviado (simulação)
        </p>
      ) : estado === "fila" ? (
        <p className={`${CARTAO} flex items-center justify-center gap-2 text-center text-[15px] font-semibold text-alerta`} role="status">
          <WifiOff className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
          Sem internet: seu pedido será enviado quando voltar
        </p>
      ) : (
        <BotaoSegurar duracaoMs={3000} rotulo="Segure para pedir ajuda" desativado={estado === "enviando"} aoConfirmar={() => (conectado ? enviar() : setEstado("fila"))} />
      )}
      <p className="text-[14px] text-suave">Segure o botão por 3 segundos. Isso evita pedidos por toque acidental.</p>
      <div className={CARTAO}>
        <div className="flex items-center gap-2">
          <Phone className="h-[18px] w-[18px] text-primaria" strokeWidth={1.9} aria-hidden="true" />
          <span className={ROTULO}>Telefones de referência</span>
        </div>
        <div className="mt-3 flex gap-2.5">
          <button type="button" className="h-11 flex-1 rounded-full border-[1.5px] border-borda bg-fundo text-[14px] font-semibold text-suave disabled:opacity-70" disabled>
            Ligar 190
          </button>
          <button type="button" className="h-11 flex-1 rounded-full border-[1.5px] border-borda bg-fundo text-[14px] font-semibold text-suave disabled:opacity-70" disabled>
            Ligar 180
          </button>
        </div>
        <p className="mt-2 text-[12.5px] text-suave">na demo não liga</p>
      </div>
    </TelaCelular>
  );
}
