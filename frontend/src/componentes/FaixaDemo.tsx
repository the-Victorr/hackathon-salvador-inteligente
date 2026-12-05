export const TEXTO_FAIXA_DEMO = "Demonstração: não monitora, não protege, não aciona serviços reais.";

export function FaixaDemo() {
  return (
    <div role="status" className="faixa-demo">
      {TEXTO_FAIXA_DEMO}
    </div>
  );
}
