import { describe, expect, it } from "vitest";
import { iniciarLacoOutbox } from "../../src/infra/outbox/laco-outbox.js";

describe("laco-outbox", () => {
  it("roda_periodicamente_sem_sobrepor_e_para_limpo", async () => {
    let chamadas = 0;
    let simultaneas = 0;
    let maxSimultaneas = 0;
    const executor = {
      async processarPendentes() {
        chamadas++;
        simultaneas++;
        maxSimultaneas = Math.max(maxSimultaneas, simultaneas);
        await new Promise((r) => setTimeout(r, 30));
        simultaneas--;
        return { processados: 1, falharam: 0 };
      },
    };
    const laco = iniciarLacoOutbox({ executor, intervaloMs: 10 });
    await new Promise((r) => setTimeout(r, 150));
    await laco.parar();
    const aoParar = chamadas;
    expect(chamadas).toBeGreaterThanOrEqual(2);
    expect(maxSimultaneas).toBe(1);
    await new Promise((r) => setTimeout(r, 50));
    expect(chamadas).toBe(aoParar);
    expect(simultaneas).toBe(0);
  });

  it("rodada_que_lanca_nao_derruba_o_laco", async () => {
    let chamadas = 0;
    const executor = {
      async processarPendentes(): Promise<{ processados: number; falharam: number }> {
        chamadas++;
        throw new Error("boom");
      },
    };
    const sinais: unknown[] = [];
    const laco = iniciarLacoOutbox({ executor, intervaloMs: 5, aoRodar: (r) => sinais.push(r) });
    await new Promise((r) => setTimeout(r, 60));
    await laco.parar();
    expect(chamadas).toBeGreaterThanOrEqual(2);
    expect(sinais[0]).toBeNull();
  });
});
