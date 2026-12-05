export default function Orientacoes() {
  return (
    <section className="pilha">
      <h1>Orientações</h1>
      <div className="cartao">
        <p className="rotulo-pequeno">Se receber um aviso</p>
        <ul className="lista-simples">
          <li>Vá para um lugar movimentado, como uma loja ou a segurança do local.</li>
          <li>Se sentir risco, use "Pedir ajuda".</li>
          <li>Depois, registre o que aconteceu em "Relatos".</li>
        </ul>
      </div>
      <div className="cartao">
        <p className="rotulo-pequeno">Rede de apoio</p>
        <ul className="lista-simples">
          <li>190: Polícia Militar (emergência)</li>
          <li>180: Central de Atendimento à Mulher</li>
          <li>Ronda Maria da Penha: acompanhamento da sua medida</li>
        </ul>
        <p className="nota">Nesta demonstração, nada é discado nem enviado de verdade.</p>
      </div>
    </section>
  );
}
