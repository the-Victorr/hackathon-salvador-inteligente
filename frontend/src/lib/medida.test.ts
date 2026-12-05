import { rotuloMedida, ROTULO_ENCAMINHAMENTO, ROTULO_RISCO } from "./medida";

it("rotuloMedida formata MPU 0012/2026", () => {
  expect(rotuloMedida("0012")).toBe("MPU 0012/2026");
  expect(ROTULO_RISCO.media).toBe("Médio");
  expect(ROTULO_ENCAMINHAMENTO.centro_mulher).toBe("Centro de atendimento à mulher");
});
