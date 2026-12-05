/** Número da medida como aparece nas telas novas (ano fictício fixo da demo). */
export const rotuloMedida = (numero: string) => `MPU ${numero}/2026`;

export const ROTULO_RISCO = { alta: "Alto", media: "Médio", baixa: "Baixo" } as const;

export const ROTULO_ENCAMINHAMENTO = {
  creas: "CREAS",
  cras: "CRAS",
  centro_mulher: "Centro de atendimento à mulher",
  defensoria: "Defensoria",
} as const;
export type Encaminhamento = keyof typeof ROTULO_ENCAMINHAMENTO;
