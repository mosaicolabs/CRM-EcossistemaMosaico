import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client.js";

export interface OpcoesClientePrisma {
  /** Conexões do pool (padrão do `pg`: 10). */
  maxConexoes?: number;
  /** Espera máxima por uma conexão livre do pool, em ms (padrão do `pg`: sem limite). */
  esperaConexaoMs?: number;
}

/** Cria um cliente Prisma com o adaptador `pg`. Cada chamada abre um pool próprio. */
export function criarClientePrisma(url: string, opcoes: OpcoesClientePrisma = {}): PrismaClient {
  return new PrismaClient({
    adapter: new PrismaPg({
      connectionString: url,
      ...(opcoes.maxConexoes !== undefined ? { max: opcoes.maxConexoes } : {}),
      ...(opcoes.esperaConexaoMs !== undefined ? { connectionTimeoutMillis: opcoes.esperaConexaoMs } : {}),
    }),
  });
}
