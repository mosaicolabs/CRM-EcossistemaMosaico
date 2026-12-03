import type { PrismaClient } from "@mosaico-crm/database";
import type { EventoDeDominio, Id, ManipuladorDeEvento, Relogio } from "@mosaico-crm/kernel";

export interface OpcoesExecutorOutbox {
  lote: number;
  maxTentativas: number;
  backoffBaseMs: number;
  travaMs: number;
}

/**
 * Log de falhas definitivas (compatível com o `error(obj, msg)` do pino). Recebe só tipo, id e
 * tentativas: nunca os dados do evento nem o `ultimoErro`, que podem carregar dados pessoais.
 */
export interface LogDoOutbox {
  error(dados: { tipo: string; id: string; tentativas: number }, mensagem: string): void;
}

interface LinhaReivindicada {
  id: string;
  tipo: string;
  versao: number;
  dados: unknown;
  ocorridoEm: Date;
  tentativas: number;
  estado: string;
  travadoAte: Date;
}

const LIMITE_ERRO = 300;

/** `nome: mensagem`, truncado. Nunca inclui os dados do evento. */
function descreverErro(erro: unknown): string {
  const nome = erro instanceof Error ? erro.name : "ErroDesconhecido";
  const mensagem = erro instanceof Error ? erro.message : "valor lançado não é um Error";
  return `${nome}: ${mensagem}`.slice(0, LIMITE_ERRO);
}

/**
 * Processa eventos do outbox. Reivindica um lote numa transação curta (FOR UPDATE SKIP LOCKED),
 * chama os manipuladores FORA da transação e grava o desfecho. Vários executores podem rodar
 * em paralelo sem processar o mesmo evento duas vezes.
 */
export class ExecutorOutbox {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly manipuladores: Record<string, ManipuladorDeEvento>,
    private readonly relogio: Relogio,
    private readonly opcoes: OpcoesExecutorOutbox,
    private readonly log?: LogDoOutbox,
  ) {}

  async processarPendentes(): Promise<{ processados: number; falharam: number }> {
    const linhas = await this.reivindicar();
    let processados = 0;
    let falharam = 0;

    for (const reivindicada of linhas) {
      if (reivindicada.estado === "FALHOU") {
        // Trava expirada vezes demais (worker caiu ou travou): o claim já marcou FALHOU.
        falharam++;
        this.avisarFalhou(reivindicada, reivindicada.tentativas);
        continue;
      }
      // Renova a trava só deste item e confirma que ainda somos o dono.
      const linha = await this.renovarTrava(reivindicada);
      if (!linha) continue;

      const manipulador = this.manipuladores[linha.tipo];
      if (!manipulador) {
        if (await this.registrarFalha(linha, "SEM_MANIPULADOR", true)) falharam++;
        continue;
      }
      const evento: EventoDeDominio = {
        id: linha.id as Id,
        tipo: linha.tipo,
        versao: linha.versao,
        ocorridoEm: linha.ocorridoEm,
        dados: linha.dados,
      };
      try {
        await manipulador(evento);
      } catch (erro) {
        if (await this.registrarFalha(linha, descreverErro(erro), false)) falharam++;
        continue;
      }
      const { count } = await this.prisma.outboxEvento.updateMany({
        where: this.donoDe(linha),
        data: { estado: "PROCESSADO", processadoEm: this.relogio.agora(), travadoAte: null },
      });
      if (count === 1) processados++;
    }
    return { processados, falharam };
  }

  private async reivindicar(): Promise<LinhaReivindicada[]> {
    const agora = this.relogio.agora();
    const travadoAte = new Date(agora.getTime() + this.opcoes.travaMs);
    return this.prisma.$transaction(async (tx) =>
      tx.$queryRaw<LinhaReivindicada[]>`
        UPDATE infra.outbox_evento
        SET estado = (CASE
              WHEN estado = 'PROCESSANDO' AND tentativas + 1 >= ${this.opcoes.maxTentativas}::int
                THEN 'FALHOU' ELSE 'PROCESSANDO' END)::infra."EstadoOutbox",
            tentativas = CASE WHEN estado = 'PROCESSANDO' THEN tentativas + 1 ELSE tentativas END,
            "ultimoErro" = CASE WHEN estado = 'PROCESSANDO' THEN 'TRAVA_EXPIRADA' ELSE "ultimoErro" END,
            "travadoAte" = CASE
              WHEN estado = 'PROCESSANDO' AND tentativas + 1 >= ${this.opcoes.maxTentativas}::int
                THEN NULL ELSE ${travadoAte}::timestamptz END
        WHERE id IN (
          SELECT id FROM infra.outbox_evento
          WHERE (estado = 'PENDENTE' AND "proximaTentativaEm" <= ${agora}::timestamptz)
             OR (estado = 'PROCESSANDO' AND "travadoAte" < ${agora}::timestamptz)
          ORDER BY "ocorridoEm"
          LIMIT ${this.opcoes.lote}::int
          FOR UPDATE SKIP LOCKED
        )
        RETURNING id::text AS id, tipo, versao, dados, "ocorridoEm", tentativas,
          estado::text AS estado, "travadoAte"`,
    );
  }

  /** Condição de posse: só o executor que ainda detém a trava reivindicada pode gravar. */
  private donoDe(linha: LinhaReivindicada) {
    return { id: linha.id, estado: "PROCESSANDO" as const, travadoAte: linha.travadoAte };
  }

  /** Estende a trava do item antes de rodar o manipulador. `null` se perdemos a posse. */
  private async renovarTrava(linha: LinhaReivindicada): Promise<LinhaReivindicada | null> {
    const novaTrava = new Date(this.relogio.agora().getTime() + this.opcoes.travaMs);
    const { count } = await this.prisma.outboxEvento.updateMany({
      where: this.donoDe(linha),
      data: { travadoAte: novaTrava },
    });
    return count === 1 ? { ...linha, travadoAte: novaTrava } : null;
  }

  /** Devolve `true` se a falha foi gravada (ainda éramos os donos). */
  private async registrarFalha(
    linha: LinhaReivindicada,
    ultimoErro: string,
    definitiva: boolean,
  ): Promise<boolean> {
    const tentativas = linha.tentativas + 1;
    const agora = this.relogio.agora();
    const esgotou = definitiva || tentativas >= this.opcoes.maxTentativas;
    const { count } = await this.prisma.outboxEvento.updateMany({
      where: this.donoDe(linha),
      data: {
        tentativas,
        ultimoErro,
        travadoAte: null,
        ...(esgotou
          ? { estado: "FALHOU" }
          : {
              estado: "PENDENTE",
              proximaTentativaEm: new Date(
                agora.getTime() + this.opcoes.backoffBaseMs * 2 ** (tentativas - 1),
              ),
            }),
      },
    });
    if (count === 1 && esgotou) this.avisarFalhou(linha, tentativas);
    return count === 1;
  }

  private avisarFalhou(linha: LinhaReivindicada, tentativas: number): void {
    this.log?.error({ tipo: linha.tipo, id: linha.id, tentativas }, "evento do outbox desistiu (FALHOU)");
  }
}
