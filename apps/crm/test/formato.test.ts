import { describe, expect, it } from "vitest";
import { tempoRelativo } from "../src/componentes/formato";

// EXEMPLO FICTÍCIO: instante fixo, para o teste não depender do relógio.
const AGORA = Date.parse("2026-12-06T12:00:00.000Z");
const ha = (ms: number) => new Date(AGORA - ms).toISOString();
const daqui = (ms: number) => new Date(AGORA + ms).toISOString();
const MIN = 60_000;
const HORA = 3_600_000;

describe("tempoRelativo (pt-BR)", () => {
  it("menos de 1 minuto é agora, nunca 'há 0 segundos'", () => {
    expect(tempoRelativo(ha(0), AGORA)).toBe("agora");
    expect(tempoRelativo(ha(30_000), AGORA)).toBe("agora");
    expect(tempoRelativo(daqui(30_000), AGORA)).toBe("agora");
  });

  it("não arredonda 23,6 horas para 'há 24 horas'", () => {
    expect(tempoRelativo(ha(23.6 * HORA), AGORA)).toBe("há 23 horas");
    expect(tempoRelativo(ha(23.99 * HORA), AGORA)).toBe("há 23 horas");
  });

  it("unidades exatas e futuro", () => {
    expect(tempoRelativo(ha(5 * MIN), AGORA)).toBe("há 5 minutos");
    expect(tempoRelativo(ha(24 * HORA), AGORA)).toBe("há 1 dia");
    expect(tempoRelativo(daqui(10 * MIN), AGORA)).toBe("em 10 minutos");
  });

  it("sem dado ou data inválida: traço", () => {
    expect(tempoRelativo(null, AGORA)).toBe("—");
    expect(tempoRelativo("nao-e-data", AGORA)).toBe("—");
  });
});
