import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../lib/api";

type Medida = { numero: string; vara: string; raio_m: number; situacao: string };

export default function Inicio() {
  const [m, setM] = useState<Medida | null>(null);
  useEffect(() => {
    api<Medida>("/api/protegida/minha-medida").then(setM).catch(() => setM(null));
  }, []);
  return (
    <section className="pilha">
      <div className="cartao">
        <p className="rotulo-pequeno">Sua medida protetiva</p>
        {m ? (
          <>
            <p className="destaque">Medida nº {m.numero}</p>
            <p className="suave">{m.vara}</p>
            <p className="selo selo-ok">Situação: {m.situacao}</p>
          </>
        ) : (
          <p className="suave">Carregando…</p>
        )}
      </div>
      <Link to="/protegida/emergencia" className="botao-perigo botao-grande">
        Pedir ajuda
      </Link>
      <div className="cartao">
        <p className="rotulo-pequeno">Lembretes</p>
        <ul className="lista-simples">
          <li>Se receber um aviso, procure um lugar movimentado e seguro.</li>
          <li>Você pode registrar um relato a qualquer momento.</li>
          <li>Guarde o celular carregado e com você.</li>
        </ul>
      </div>
    </section>
  );
}
