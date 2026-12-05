import { useLocation, useNavigate } from "react-router-dom";

/** Mostra só o texto recebido do servidor. Sem mapa, distância, direção ou hora. */
export default function Aviso() {
  const navegar = useNavigate();
  const texto = (useLocation().state as { texto?: string } | null)?.texto ?? "";
  return (
    <section className="tela-aviso tela-aviso-submetida" aria-live="assertive">
      <h1>Aviso da medida</h1>
      <p className="aviso-texto">{texto}</p>
      <button type="button" className="botao-primario botao-grande" onClick={() => navegar("/submetida", { replace: true })}>
        Entendi
      </button>
    </section>
  );
}
