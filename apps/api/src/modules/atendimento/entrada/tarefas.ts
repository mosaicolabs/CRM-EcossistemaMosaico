import type { Id, Relogio } from "@mosaico-crm/kernel";
import { CRON_VERIFICAR_PRAZOS, TAREFA_VERIFICAR_PRAZOS, type Prazos } from "../casos-de-uso/prazos.js";

/** O que o worker oferece para tarefas em segundo plano (o adaptador pg-boss cumpre isto). */
export interface ExecutorDeTarefasPeriodicas {
  agendarPeriodica(nome: string, cron: string, dados?: Record<string, unknown>): Promise<void>;
  trabalhar(nome: string, manipulador: (dados: Record<string, unknown>) => Promise<void>): Promise<void>;
}

export interface RegistroDeVerificacao {
  info(dados: { alertados: number; redistribuidos: number; falharam: number }, mensagem: string): void;
  /** Uma tarefa da passada falhou: só o id da tarefa e o código. */
  error(dados: { tarefaId: string; codigo: string }, mensagem: string): void;
}

/**
 * Registra no worker as tarefas periódicas do atendimento: o verificador de prazos, a cada minuto.
 * O pg-boss (política `exclusive`, jobs do cron sem chave) não deixa duas passadas sobrepostas,
 * mesmo com vários workers; e cada tarefa é travada e conferida de novo dentro do `Prazos`. Uma
 * exceção vira nova tentativa do pg-boss. O log só leva contagens.
 */
export async function registrarTarefasAtendimento<U extends { id: Id }>(
  executor: ExecutorDeTarefasPeriodicas,
  deps: { prazos: Pick<Prazos<U>, "verificar">; relogio: Relogio; registro?: RegistroDeVerificacao },
): Promise<void> {
  await executor.trabalhar(TAREFA_VERIFICAR_PRAZOS, async () => {
    const r = await deps.prazos.verificar(deps.relogio.agora(), {
      aoFalhar: (f) => deps.registro?.error(f, "falha ao verificar o prazo da tarefa"),
    });
    if (r.ok && (r.valor.alertados > 0 || r.valor.redistribuidos > 0 || r.valor.falharam > 0)) {
      deps.registro?.info(r.valor, "prazos verificados");
    }
  });
  await executor.agendarPeriodica(TAREFA_VERIFICAR_PRAZOS, CRON_VERIFICAR_PRAZOS);
}
