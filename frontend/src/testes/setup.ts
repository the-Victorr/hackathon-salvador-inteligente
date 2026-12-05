import "@testing-library/jest-dom/vitest";
import { definirAoNaoAutenticado } from "../lib/api";

// jsdom não navega; nos testes o redirecionamento por 401 vira nada.
beforeEach(() => definirAoNaoAutenticado(() => {}));
