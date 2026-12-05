import { useEffect, useRef, useState } from "react";

type Props = { duracaoMs?: number; aoConfirmar: () => void; rotulo: string; desativado?: boolean };

/** Botão que só dispara depois de segurado por `duracaoMs` (evita toque acidental). */
export function BotaoSegurar({ duracaoMs = 3000, aoConfirmar, rotulo, desativado }: Props) {
  const [segurando, setSegurando] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const cancelar = () => {
    clearTimeout(timer.current);
    setSegurando(false);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <button
      type="button"
      className={`botao-segurar${segurando ? " segurando" : ""}`}
      style={{ ["--duracao" as string]: `${duracaoMs}ms` }}
      disabled={desativado}
      onPointerDown={() => {
        setSegurando(true);
        timer.current = setTimeout(() => {
          setSegurando(false);
          aoConfirmar();
        }, duracaoMs);
      }}
      onPointerUp={cancelar}
      onPointerLeave={cancelar}
      onPointerCancel={cancelar}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span className="botao-segurar-progresso" aria-hidden />
      <span className="botao-segurar-rotulo">{rotulo}</span>
    </button>
  );
}
