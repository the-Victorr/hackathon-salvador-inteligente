import { act, fireEvent, render, screen } from "@testing-library/react";
import { BotaoSegurar } from "./BotaoSegurar";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it("só confirma depois de segurar 3 s", () => {
  const aoConfirmar = vi.fn();
  render(<BotaoSegurar duracaoMs={3000} aoConfirmar={aoConfirmar} rotulo="Segure para pedir ajuda" />);
  const botao = screen.getByRole("button", { name: /segure para pedir ajuda/i });
  fireEvent.pointerDown(botao);
  act(() => vi.advanceTimersByTime(2999));
  expect(aoConfirmar).not.toHaveBeenCalled();
  act(() => vi.advanceTimersByTime(1));
  expect(aoConfirmar).toHaveBeenCalledTimes(1);
});

it("soltar antes cancela", () => {
  const aoConfirmar = vi.fn();
  render(<BotaoSegurar duracaoMs={3000} aoConfirmar={aoConfirmar} rotulo="Segure" />);
  const botao = screen.getByRole("button");
  fireEvent.pointerDown(botao);
  act(() => vi.advanceTimersByTime(2000));
  fireEvent.pointerUp(botao);
  act(() => vi.advanceTimersByTime(2000));
  expect(aoConfirmar).not.toHaveBeenCalled();
});
