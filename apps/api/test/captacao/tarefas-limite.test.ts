import { RelogioFixo } from "@mosaico-crm/kernel";
import { describe, expect, it } from "vitest";
import {
  CRON_LIMPAR_LIMITES,
  TAREFA_LIMPAR_LIMITES,
  registrarTarefasCaptacao,
  type ExecutorDeTarefasDaCaptacao,
} from "../../src/modules/captacao/index.js";

describe("captacao.tarefas.limite", () => {
  it("limpeza_periodica_apaga_baldes_vencidos_ha_mais_de_uma_janela", async () => {
    const agendadas: Array<[string, string]> = [];
    const manipuladores = new Map<string, (d: Record<string, unknown>) => Promise<void>>();
    const executor: ExecutorDeTarefasDaCaptacao = {
      agendarPeriodica: async (nome, cron) => {
        agendadas.push([nome, cron]);
      },
      trabalhar: async (nome, m) => {
        manipuladores.set(nome, m);
      },
    };
    const cortes: Date[] = [];
    const registros: unknown[] = [];
    const relogio = new RelogioFixo(new Date("2026-12-06T12:00:00.000Z"));
    await registrarTarefasCaptacao(executor, {
      limites: {
        limparVencidos: async (corte) => {
          cortes.push(corte);
          return 3;
        },
      },
      relogio,
      retencaoMs: 600_000,
      registro: { info: (dados) => registros.push(dados) },
    });
    expect(agendadas).toEqual([[TAREFA_LIMPAR_LIMITES, CRON_LIMPAR_LIMITES]]);
    await manipuladores.get(TAREFA_LIMPAR_LIMITES)!({});
    expect(cortes).toEqual([new Date("2026-12-06T11:50:00.000Z")]);
    expect(registros).toEqual([{ apagados: 3 }]);
  });
});
