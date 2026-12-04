import type { PrismaClient } from "@mosaico-crm/database";

export interface EventoFalhou {
  id: string;
  tipo: string;
  tentativas: number;
  ocorridoEm: Date;
  ultimaTentativaAgendadaEm: Date;
}

/**
 * Eventos do outbox em `FALHOU` (M8 da Fase 0), para o CEO. Só tipo, id, tentativas e datas:
 * nunca `dados` (payload) nem `ultimoErro` (texto de erro de terceiros pode citar valores).
 */
export class ConsultaOutboxFalhou {
  constructor(private readonly prisma: Pick<PrismaClient, "outboxEvento">) {}

  async listar(opcoes: { limite: number; deslocamento: number }): Promise<{ itens: EventoFalhou[]; total: number }> {
    const where = { estado: "FALHOU" as const };
    const linhas = await this.prisma.outboxEvento.findMany({
      where,
      select: { id: true, tipo: true, tentativas: true, ocorridoEm: true, proximaTentativaEm: true },
      orderBy: [{ ocorridoEm: "desc" }, { id: "desc" }],
      take: opcoes.limite,
      skip: opcoes.deslocamento,
    });
    const total = await this.prisma.outboxEvento.count({ where });
    return {
      itens: linhas.map((l) => ({
        id: l.id,
        tipo: l.tipo,
        tentativas: l.tentativas,
        ocorridoEm: l.ocorridoEm,
        ultimaTentativaAgendadaEm: l.proximaTentativaEm,
      })),
      total,
    };
  }
}
