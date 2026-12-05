import { render, screen } from "@testing-library/react";
import { fetchFalso } from "../testes/fetchFalso";
import { Identidade } from "./Identidade";

it("mostra o rótulo do servidor", async () => {
  fetchFalso({ "/api/eu": { nome: "Ana", papel: "protegida", apresentador: false, rotulo_identidade: "Você é: Ana, protegida (fictícia)", precisa_otp: false } });
  render(<Identidade />);
  expect(await screen.findByText("Você é: Ana, protegida (fictícia)")).toBeInTheDocument();
});
