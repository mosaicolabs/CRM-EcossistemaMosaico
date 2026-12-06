import type { PrismaClient } from "@mosaico-crm/database";
import type { ContadorDeLimite } from "../casos-de-uso/portas.js";

/**
 * Contador do limite de envios no PostgreSQL (`captacao.limite_envio`), janela fixa por chave:
 * um `INSERT … ON CONFLICT` atômico, que reinicia a janela vencida. Vale para mais de uma
 * instância da API (o balde é o mesmo).
 */
export class ContadorDeLimitePrisma implements ContadorDeLimite {
  constructor(private readonly prisma: PrismaClient) {}

  async incrementar(chave: string, janelaMs: number, agora: Date): Promise<{ total: number; reiniciaEm: Date }> {
    const expira = new Date(agora.getTime() + janelaMs);
    const linhas = await this.prisma.$queryRaw<Array<{ total: number; expiraEm: Date }>>`
      INSERT INTO captacao.limite_envio (chave, total, "expiraEm")
      VALUES (${chave}, 1, ${expira})
      ON CONFLICT (chave) DO UPDATE SET
        total = CASE WHEN captacao.limite_envio."expiraEm" <= ${agora} THEN 1 ELSE captacao.limite_envio.total + 1 END,
        "expiraEm" = CASE WHEN captacao.limite_envio."expiraEm" <= ${agora} THEN ${expira} ELSE captacao.limite_envio."expiraEm" END
      RETURNING total, "expiraEm"`;
    const linha = linhas[0];
    if (!linha) throw new Error("limite_envio sem retorno");
    return { total: Number(linha.total), reiniciaEm: linha.expiraEm };
  }

  /**
   * Apaga os baldes cuja janela venceu antes de `corte`. Um balde vencido já não conta (o próximo
   * envio reinicia a janela), então a retenção só precisa cobrir o tempo de uma varredura. Quem
   * agenda é a tarefa periódica do worker, por tempo e não por contagem de envios.
   */
  async limparVencidos(corte: Date): Promise<number> {
    return this.prisma.$executeRaw`DELETE FROM captacao.limite_envio WHERE "expiraEm" < ${corte}`;
  }
}
