import type { PrismaClient } from "@mosaico-crm/database";
import type { EventoDeDominio, Id, ManipuladorDeEvento, Relogio } from "@mosaico-crm/kernel";

export interface OpcoesExecutorOutbox {
  lote: number;
  maxTentativas: number;
  backoffBaseMs: number;
  travaMs: number;
}

interface LinhaReivindicada {
  id: string;
  tipo: string;
  versao: number;
  dados: unknown;
  ocorridoEm: Date;
  tentativas: number;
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
  ) {}

  async processarPendentes(): Promise<{ processados: number; falharam: number }> {
    const linhas = await this.reivindicar();
    let processados = 0;
    let falharam = 0;

    for (const linha of linhas) {
      const manipulador = this.manipuladores[linha.tipo];
      if (!manipulador) {
        await this.registrarFalha(linha, "SEM_MANIPULADOR", true);
        falharam++;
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
        await this.registrarFalha(linha, descreverErro(erro), false);
        falharam++;
        continue;
      }
      await this.prisma.outboxEvento.update({
        where: { id: linha.id },
        data: { estado: "PROCESSADO", processadoEm: this.relogio.agora(), travadoAte: null },
      });
      processados++;
    }
    return { processados, falharam };
  }

  private async reivindicar(): Promise<LinhaReivindicada[]> {
    const agora = this.relogio.agora();
    const travadoAte = new Date(agora.getTime() + this.opcoes.travaMs);
    return this.prisma.$transaction(async (tx) =>
      tx.$queryRaw<LinhaReivindicada[]>`
        UPDATE infra.outbox_evento
        SET estado = 'PROCESSANDO', "travadoAte" = ${travadoAte}::timestamptz
        WHERE id IN (
          SELECT id FROM infra.outbox_evento
          WHERE (estado = 'PENDENTE' AND "proximaTentativaEm" <= ${agora}::timestamptz)
             OR (estado = 'PROCESSANDO' AND "travadoAte" < ${agora}::timestamptz)
          ORDER BY "ocorridoEm"
          LIMIT ${this.opcoes.lote}::int
          FOR UPDATE SKIP LOCKED
        )
        RETURNING id::text AS id, tipo, versao, dados, "ocorridoEm", tentativas`,
    );
  }

  private async registrarFalha(
    linha: LinhaReivindicada,
    ultimoErro: string,
    definitiva: boolean,
  ): Promise<void> {
    const tentativas = linha.tentativas + 1;
    const agora = this.relogio.agora();
    const esgotou = definitiva || tentativas >= this.opcoes.maxTentativas;
    await this.prisma.outboxEvento.update({
      where: { id: linha.id },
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
  }
}
