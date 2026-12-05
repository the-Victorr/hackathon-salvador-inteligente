import { useCallback, useEffect, useRef, useState } from "react";
import { BotaoSegurar } from "../../componentes/BotaoSegurar";
import { api } from "../../lib/api";
import { useConexao } from "../comum";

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
    // sem internet: sai assim que a conexão volta; depois de erro do servidor: espera 3 s (não vira laço)
    if (estado !== "fila" || !conectado) return;
    const t = setTimeout(enviar, falhou.current ? NOVA_TENTATIVA_MS : 0);
    return () => clearTimeout(t);
  }, [estado, conectado, enviar]);

  return (
    <section className="pilha">
      <h1>Pedir ajuda</h1>
      {estado === "enviado" ? (
        <p className="cartao selo-ok-forte" role="status">
          Pedido enviado (simulação)
        </p>
      ) : estado === "fila" ? (
        <p className="cartao selo-alerta-forte" role="status">
          Sem internet: seu pedido será enviado quando voltar
        </p>
      ) : (
        <BotaoSegurar duracaoMs={3000} rotulo="Segure para pedir ajuda" desativado={estado === "enviando"} aoConfirmar={() => (conectado ? enviar() : setEstado("fila"))} />
      )}
      <p className="suave">Segure o botão por 3 segundos. Isso evita pedidos por toque acidental.</p>
      <div className="cartao">
        <p className="rotulo-pequeno">Telefones de referência</p>
        <div className="linha-botoes">
          <button type="button" className="botao-secundario" disabled>
            Ligar 190
          </button>
          <button type="button" className="botao-secundario" disabled>
            Ligar 180
          </button>
        </div>
        <p className="nota">na demo não liga</p>
      </div>
    </section>
  );
}
