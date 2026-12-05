import { render, screen } from "@testing-library/react";
import { FaixaDemo } from "./FaixaDemo";

it("mostra o texto exato", () => {
  render(<FaixaDemo />);
  expect(screen.getByRole("status")).toHaveTextContent(
    "Demonstração: não monitora, não protege, não aciona serviços reais.",
  );
});
