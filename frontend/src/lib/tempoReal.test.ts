import { act, renderHook } from "@testing-library/react";
import { WSFalso } from "../testes/fetchFalso";
import { useTempoReal } from "./tempoReal";

beforeEach(() => {
  vi.useFakeTimers();
  WSFalso.instancias = [];
  vi.stubGlobal("WebSocket", WSFalso);
});
afterEach(() => vi.useRealTimers());

it("reconecta com espera crescente até 10 s e ressincroniza a cada reconexão", () => {
  const aoReconectar = vi.fn();
  renderHook(() => useTempoReal(() => {}, aoReconectar));
  act(() => WSFalso.ultimo().abrir());
  expect(aoReconectar).not.toHaveBeenCalled();
  const esperas = [1000, 2000, 4000, 8000, 10000, 10000];
  for (const espera of esperas) {
    const antes = WSFalso.instancias.length;
    act(() => WSFalso.ultimo().close());
    act(() => vi.advanceTimersByTime(espera - 1));
    expect(WSFalso.instancias.length).toBe(antes);
    act(() => vi.advanceTimersByTime(1));
    expect(WSFalso.instancias.length).toBe(antes + 1);
  }
  act(() => WSFalso.ultimo().abrir());
  expect(aoReconectar).toHaveBeenCalledTimes(1);
  // depois de abrir, a espera volta para 1 s
  act(() => WSFalso.ultimo().close());
  const antes = WSFalso.instancias.length;
  act(() => vi.advanceTimersByTime(1000));
  expect(WSFalso.instancias.length).toBe(antes + 1);
});

it("entrega as mensagens e informa conexão", () => {
  const recebidas: unknown[] = [];
  const { result } = renderHook(() => useTempoReal((m) => recebidas.push(m), () => {}));
  expect(result.current.conectado).toBe(false);
  act(() => WSFalso.ultimo().abrir());
  expect(result.current.conectado).toBe(true);
  act(() => WSFalso.ultimo().mensagem({ tipo: "aviso_afastamento", texto: "x" }));
  expect(recebidas).toEqual([{ tipo: "aviso_afastamento", texto: "x" }]);
});

it("manda ping a cada 25 s e ignora pong", () => {
  const recebidas: unknown[] = [];
  renderHook(() => useTempoReal((m) => recebidas.push(m), () => {}));
  act(() => WSFalso.ultimo().abrir());
  act(() => vi.advanceTimersByTime(25000));
  expect(WSFalso.ultimo().enviados).toEqual([JSON.stringify({ tipo: "ping" })]);
  act(() => WSFalso.ultimo().mensagem({ tipo: "pong" }));
  expect(recebidas).toEqual([]);
});

it("sem pong em 10 s, derruba e reconecta (conexão morta)", () => {
  renderHook(() => useTempoReal(() => {}, () => {}));
  act(() => WSFalso.ultimo().abrir());
  const antes = WSFalso.instancias.length;
  act(() => vi.advanceTimersByTime(25000)); // ping
  act(() => vi.advanceTimersByTime(10000)); // sem pong
  act(() => vi.advanceTimersByTime(1000)); // espera de reconexão
  expect(WSFalso.instancias.length).toBe(antes + 1);
});

it("com pong, não reconecta", () => {
  renderHook(() => useTempoReal(() => {}, () => {}));
  act(() => WSFalso.ultimo().abrir());
  const antes = WSFalso.instancias.length;
  act(() => vi.advanceTimersByTime(25000));
  act(() => WSFalso.ultimo().mensagem({ tipo: "pong" }));
  act(() => vi.advanceTimersByTime(11000));
  expect(WSFalso.instancias.length).toBe(antes);
});

it("evento 'online' do navegador força reconexão imediata", () => {
  renderHook(() => useTempoReal(() => {}, () => {}));
  act(() => WSFalso.ultimo().abrir());
  const antes = WSFalso.instancias.length;
  act(() => {
    window.dispatchEvent(new Event("online"));
  });
  act(() => vi.advanceTimersByTime(0));
  expect(WSFalso.instancias.length).toBe(antes + 1);
});
