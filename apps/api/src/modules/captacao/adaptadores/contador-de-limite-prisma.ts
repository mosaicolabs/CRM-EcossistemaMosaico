import type { PrismaClient } from "@mosaico-crm/database";
import type { ContadorDeLimite } from "../casos-de-uso/portas.js";

/** A cada tantos incrementos, apaga as janelas vencidas há mais de uma hora. */
const LIMPAR_A_CADA = 500;

/**
 * Contador do limite de envios no PostgreSQL (`captacao.limite_envio`), janela fixa por chave:
 * um `INSERT … ON CONFLICT` atômico, que reinicia a janela vencida. Vale para mais de uma
 * instância da API (o balde é o mesmo).
 */
export class ContadorDeLimitePrisma implements ContadorDeLimite {
  private incrementos = 0;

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
    this.incrementos += 1;
    if (this.incrementos % LIMPAR_A_CADA === 0) {
      const corte = new Date(agora.getTime() - 60 * 60 * 1000);
      await this.prisma.$executeRaw`DELETE FROM captacao.limite_envio WHERE "expiraEm" < ${corte}`;
    }
    const linha = linhas[0];
    if (!linha) throw new Error("limite_envio sem retorno");
    return { total: Number(linha.total), reiniciaEm: linha.expiraEm };
  }
}
