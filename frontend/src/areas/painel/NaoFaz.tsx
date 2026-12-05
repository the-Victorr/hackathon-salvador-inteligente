const ITENS = [
  "Rastreio real de pessoas: não usa o GPS dos aparelhos nem coleta localização verdadeira.",
  "Integração com sistemas da PM, do TJBA, com o 190 ou com viaturas: nada é acionado.",
  "Inteligência artificial preditiva, nota de risco ou decisão automática: nenhuma.",
  "Acusação ou classificação de intenção: o sistema só registra eventos técnicos; quem avalia é a equipe.",
  "Envio ao Judiciário: a comunicação é um modelo fictício; nada sai do sistema.",
  "Login gov.br: a autenticação está preparada para isso, mas não foi implementada.",
  "Aplicativos de loja: os celulares usam um aplicativo web.",
  "Dados reais: todos os nomes, casos e números são fictícios.",
];

export default function NaoFaz() {
  return (
    <section className="pilha">
      <h1>O que esta demonstração não faz</h1>
      <ul className="lista-cartoes">
        {ITENS.map((i) => (
          <li key={i} className="cartao">
            {i}
          </li>
        ))}
      </ul>
      <p className="nota">Antes de qualquer piloto com dados reais: base legal, teste de invasão profissional, revisão de LGPD e ambiente dedicado.</p>
    </section>
  );
}
