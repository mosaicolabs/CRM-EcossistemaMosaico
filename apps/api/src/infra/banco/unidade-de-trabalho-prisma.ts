import type { Prisma, PrismaClient } from "@mosaico-crm/database";
import type { Resultado, Transacao, UnidadeDeTrabalho } from "@mosaico-crm/kernel";

/** Transação do domínio que envolve o `tx` interativo do Prisma. */
class TransacaoPrisma implements Transacao {
  readonly __marca = "Transacao" as const;
  constructor(readonly cliente: Prisma.TransactionClient) {}
}

/** Sinaliza que `fn` devolveu falha: força o rollback sem tratar como erro. */
class DesfazerPorFalha<T> extends Error {
  constructor(readonly resultado: Resultado<T>) {
    super("rollback");
  }
}

/** Só para adaptadores (repositórios, outbox). O domínio e os casos de uso nunca chamam. */
export function obterTx(transacao: Transacao): Prisma.TransactionClient {
  if (!(transacao instanceof TransacaoPrisma)) {
    throw new Error("Transacao não veio de UnidadeDeTrabalhoPrisma");
  }
  return transacao.cliente;
}

export class UnidadeDeTrabalhoPrisma implements UnidadeDeTrabalho {
  constructor(private readonly prisma: PrismaClient) {}

  async executar<T>(fn: (tx: Transacao) => Promise<Resultado<T>>): Promise<Resultado<T>> {
    try {
      return await this.prisma.$transaction(
        async (cliente) => {
          const resultado = await fn(new TransacaoPrisma(cliente));
          if (!resultado.ok) throw new DesfazerPorFalha(resultado);
          return resultado;
        },
        { maxWait: 10_000, timeout: 30_000 },
      );
    } catch (erro) {
      if (erro instanceof DesfazerPorFalha) return erro.resultado as Resultado<T>;
      throw erro;
    }
  }
}
