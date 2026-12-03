import { randomUUID } from "node:crypto";
import { PgBoss } from "pg-boss";
import type { FilaDeTarefas } from "@mosaico-crm/kernel";

/** Schema próprio do pg-boss: não se mistura com as tabelas do Prisma (`acesso`, `infra`...). */
export const SCHEMA_FILA = "infra_fila";

/** Fuso de todo cálculo de horário (restrição global do plano). */
const FUSO = "America/Sao_Paulo";

export type ManipuladorDeTarefa = (dados: Record<string, unknown>) => Promise<void>;

export interface OpcoesFilaPgBoss {
  connectionString: string;
  /** Conexões do pool do pg-boss (padrão 4: o worker é leve, o PostgreSQL é compartilhado). */
  maxConexoes?: number;
  /**
   * Intervalo, em segundos, das passadas do cron (monitor e worker interno). Sem valor, valem os
   * padrões do pg-boss (30 s e 5 s). Os testes usam 1 s para não esperar.
   */
  intervaloCronSegundos?: number;
  /** Intervalo de sondagem dos workers, em segundos (padrão do pg-boss: 2 s). */
  intervaloSondagemSegundos?: number;
  /**
   * Recebe só o nome e o código da falha interna do pg-boss. Nunca a mensagem: erros do
   * PostgreSQL podem citar valores (ex.: `Key (x)=(...)`), e os dados das tarefas não vão para log.
   */
  aoErro?: (falha: { nome: string; codigo?: string }) => void;
}

/**
 * Adaptador da porta `FilaDeTarefas` sobre o pg-boss.
 *
 * As filas são criadas com a política `exclusive` do pg-boss: no máximo um job por
 * `singletonKey` esperando ou em execução. É assim que `chaveUnica` vira garantia; tarefas sem
 * chave recebem uma chave aleatória (nunca colidem), e os jobs do cron chegam sem chave, então
 * uma tarefa periódica nunca roda sobreposta a si mesma.
 */
export class FilaDeTarefasPgBoss implements FilaDeTarefas {
  private readonly boss: PgBoss;
  private readonly filasGarantidas = new Set<string>();
  private readonly intervaloSondagemSegundos: number | undefined;
  private emOperacao = false;

  constructor(opcoes: OpcoesFilaPgBoss) {
    const cron = opcoes.intervaloCronSegundos;
    this.boss = new PgBoss({
      connectionString: opcoes.connectionString,
      schema: SCHEMA_FILA,
      application_name: "crm-fila",
      max: opcoes.maxConexoes ?? 4,
      ...(cron ? { cronMonitorIntervalSeconds: cron, cronWorkerIntervalSeconds: cron } : {}),
    });
    this.intervaloSondagemSegundos = opcoes.intervaloSondagemSegundos;
    // Sem ouvinte de `error`, o EventEmitter derrubaria o processo na primeira falha transitória.
    this.boss.on("error", (erro: Error & { code?: unknown }) => {
      opcoes.aoErro?.({
        nome: erro.name,
        ...(typeof erro.code === "string" ? { codigo: erro.code } : {}),
      });
    });
    // O pg-boss parou (pedido ou falha): o worker deixa de bater e o container fica unhealthy.
    this.boss.on("stopped", () => {
      this.emOperacao = false;
    });
  }

  /** Iniciou e ainda não parou. O batimento do worker só sai com a fila em operação. */
  operando(): boolean {
    return this.emOperacao;
  }

  /** Conecta, cria ou migra o schema `infra_fila` e liga a manutenção e o cron. */
  async iniciar(): Promise<void> {
    await this.boss.start();
    this.emOperacao = true;
  }

  /** Para os workers (espera os jobs em andamento) e fecha o pool. */
  async parar(): Promise<void> {
    this.emOperacao = false;
    await this.boss.stop({ graceful: true, timeout: 10_000 });
  }

  async publicar(
    nome: string,
    dados: Record<string, unknown>,
    opcoes: { atrasoMs?: number; chaveUnica?: string } = {},
  ): Promise<void> {
    await this.garantirFila(nome);
    await this.boss.send(nome, dados, {
      // Chave vazia conta como "sem chave" (não pode colidir com os jobs do cron, que vêm sem chave).
      singletonKey: opcoes.chaveUnica || randomUUID(),
      ...(opcoes.atrasoMs && opcoes.atrasoMs > 0
        ? { startAfter: Math.ceil(opcoes.atrasoMs / 1000) }
        : {}),
    });
  }

  async agendarPeriodica(
    nome: string,
    cron: string,
    dados: Record<string, unknown> = {},
  ): Promise<void> {
    await this.garantirFila(nome);
    await this.boss.schedule(nome, cron, dados, { tz: FUSO });
  }

  /** Remove o agendamento periódico da fila (os jobs já criados continuam). */
  async cancelarPeriodica(nome: string): Promise<void> {
    await this.boss.unschedule(nome);
  }

  /** Registra o executor das tarefas da fila. Uma falha lançada vira nova tentativa do pg-boss. */
  async trabalhar(nome: string, manipulador: ManipuladorDeTarefa): Promise<void> {
    await this.garantirFila(nome);
    const opcoes =
      this.intervaloSondagemSegundos !== undefined
        ? { pollingIntervalSeconds: this.intervaloSondagemSegundos }
        : {};
    await this.boss.work<Record<string, unknown> | null>(nome, opcoes, async (jobs) => {
      for (const job of jobs) await manipulador(job.data ?? {});
    });
  }

  /** Apaga a fila com seus jobs e agendamentos (manutenção e limpeza dos testes). */
  async apagarFila(nome: string): Promise<void> {
    await this.boss.deleteQueue(nome);
    this.filasGarantidas.delete(nome);
  }

  private async garantirFila(nome: string): Promise<void> {
    if (this.filasGarantidas.has(nome)) return;
    // Idempotente no pg-boss (ON CONFLICT DO NOTHING): uma fila já existente mantém a política.
    await this.boss.createQueue(nome, { policy: "exclusive" });
    this.filasGarantidas.add(nome);
  }
}
