import type { Relogio } from "@mosaico-crm/kernel";

/** O que o worker oferece para tarefas em segundo plano (o adaptador pg-boss cumpre isto). */
export interface ExecutorDeTarefasDaCaptacao {
  agendarPeriodica(nome: string, cron: string, dados?: Record<string, unknown>): Promise<void>;
  trabalhar(nome: string, manipulador: (dados: Record<string, unknown>) => Promise<void>): Promise<void>;
}

export const TAREFA_LIMPAR_LIMITES = "captacao.limites.limpar";
/** A cada 10 minutos. */
export const CRON_LIMPAR_LIMITES = "*/10 * * * *";

/**
 * Registra no worker a limpeza dos baldes do limite de envios (`captacao.limite_envio`). Os baldes
 * vencidos há mais de uma janela (`retencaoMs`) são apagados, por tempo e não por contagem de
 * envios: o hash do IP não fica guardado além do necessário, mesmo com pouco tráfego. O log só
 * leva a contagem.
 */
export async function registrarTarefasCaptacao(
  executor: ExecutorDeTarefasDaCaptacao,
  deps: {
    limites: { limparVencidos(corte: Date): Promise<number> };
    relogio: Relogio;
    /** Prazo de retenção depois do vencimento da janela (derivado da janela de envios). */
    retencaoMs: number;
    registro?: { info(dados: { apagados: number }, mensagem: string): void };
  },
): Promise<void> {
  await executor.trabalhar(TAREFA_LIMPAR_LIMITES, async () => {
    const corte = new Date(deps.relogio.agora().getTime() - deps.retencaoMs);
    const apagados = await deps.limites.limparVencidos(corte);
    if (apagados > 0) deps.registro?.info({ apagados }, "baldes de limite vencidos apagados");
  });
  await executor.agendarPeriodica(TAREFA_LIMPAR_LIMITES, CRON_LIMPAR_LIMITES);
}
