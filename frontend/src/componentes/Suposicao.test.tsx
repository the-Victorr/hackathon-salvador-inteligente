import { act, fireEvent, render, screen } from "@testing-library/react";
import { definirMarcasVisiveis, marcasVisiveis, SUPOSICOES } from "../lib/suposicoes";
import { Suposicao } from "./Suposicao";

afterEach(() => {
  vi.restoreAllMocks();
  act(() => definirMarcasVisiveis(true));
});

it("há 7 suposições, cada uma com pergunta e tela", () => {
  expect(SUPOSICOES).toHaveLength(7);
  expect(SUPOSICOES.every((s) => s.pergunta.endsWith("?") && s.tela)).toBe(true);
});

it("selo abre a pergunta ao tocar", () => {
  render(<Suposicao id="frequencia" />);
  const selo = screen.getByRole("button", { name: /confirmar com a equipe/ });
  expect(selo).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(selo);
  expect(selo).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByRole("note")).toHaveTextContent("De quanto em quanto tempo cada assistida é visitada?");
});

it("versão curta diz só confirmar", () => {
  render(<Suposicao id="rede" curto />);
  expect(screen.getByRole("button")).toHaveTextContent(/^confirmar$/);
});

it("selo some quando as marcas estão desligadas", () => {
  render(<Suposicao id="risco" />);
  expect(screen.getByRole("button")).toBeInTheDocument();
  act(() => definirMarcasVisiveis(false));
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});

it("marcas ligadas por padrão mesmo sem localStorage", () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new Error("bloqueado");
  });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("bloqueado");
  });
  expect(marcasVisiveis()).toBe(true);
  expect(() => definirMarcasVisiveis(false)).not.toThrow();
  expect(marcasVisiveis()).toBe(false);
});
