import { execFileSync } from "node:child_process";
import path from "node:path";
import { criarClientePrisma } from "@mosaico-crm/database";
import { raizDoRepositorio, urlDoBancoDeTeste } from "./ajudantes.js";

const LIMITE_CONEXAO_MS = 5000;

/**
 * globalSetup do Vitest: confere que o PostgreSQL de teste responde (sem pendurar) e aplica as
 * migrations em `crm_teste`. Cada teste trunca as tabelas que usa.
 */
export async function setup(): Promise<void> {
  const url = urlDoBancoDeTeste();

  const cliente = criarClientePrisma(url);
  let temporizador: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      cliente.$queryRaw`SELECT 1`,
      new Promise((_, rejeitar) => {
        temporizador = setTimeout(() => rejeitar(new Error("tempo esgotado")), LIMITE_CONEXAO_MS);
      }),
    ]);
  } catch {
    throw new Error(
      "PostgreSQL de teste indisponível em DATABASE_URL_TESTE. Suba o banco com `pnpm db:up`.",
    );
  } finally {
    if (temporizador) clearTimeout(temporizador);
    await cliente.$disconnect().catch(() => undefined);
  }

  try {
    execFileSync("pnpm", ["exec", "prisma", "migrate", "deploy"], {
      cwd: path.join(raizDoRepositorio, "packages/database"),
      env: { ...process.env, DATABASE_URL: url },
      stdio: "pipe",
      timeout: 120_000,
    });
  } catch (erro) {
    const saida = erro instanceof Error && "stderr" in erro ? String(erro.stderr) : "";
    throw new Error(`Falha ao aplicar as migrations em crm_teste.\n${saida.split(url).join("***")}`);
  }
}
