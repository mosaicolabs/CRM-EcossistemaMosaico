import { ok, RelogioFixo } from "@mosaico-crm/kernel";
import { describe, expect, it } from "vitest";
import {
  CRON_VERIFICAR_PRAZOS,
  TAREFA_VERIFICAR_PRAZOS,
  registrarTarefasAtendimento,
  type ExecutorDeTarefasPeriodicas,
} from "../../src/modules/atendimento/index.js";

describe("atendimento.tarefas.worker", () => {
  it("verificador_de_prazos_registrado_a_cada_minuto_com_o_relogio", async () => {
    const agendadas: Array<[string, string]> = [];
    const manipuladores = new Map<string, (d: Record<string, unknown>) => Promise<void>>();
    const executor: ExecutorDeTarefasPeriodicas = {
      agendarPeriodica: async (nome, cron) => {
        agendadas.push([nome, cron]);
      },
      trabalhar: async (nome, m) => {
        manipuladores.set(nome, m);
      },
    };
    const instantes: Date[] = [];
    const relogio = new RelogioFixo(new Date("2026-12-03T13:31:00.000Z"));
    const registros: unknown[] = [];
    await registrarTarefasAtendimento(executor, {
      prazos: {
        verificar: async (instante: Date) => {
          instantes.push(instante);
          return ok({ alertados: 2, redistribuidos: 0, falharam: 0 });
        },
      },
      relogio,
      registro: { info: (dados) => registros.push(dados), error: () => undefined },
    });

    expect(agendadas).toEqual([[TAREFA_VERIFICAR_PRAZOS, CRON_VERIFICAR_PRAZOS]]);
    expect(CRON_VERIFICAR_PRAZOS).toBe("* * * * *");
    await manipuladores.get(TAREFA_VERIFICAR_PRAZOS)!({});
    expect(instantes).toEqual([relogio.agora()]);
    // O log só leva contagens.
    expect(registros).toEqual([{ alertados: 2, redistribuidos: 0, falharam: 0 }]);
  });
});
