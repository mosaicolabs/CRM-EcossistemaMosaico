import { pathToFileURL } from "node:url";
import { criarClientePrisma } from "@mosaico-crm/database";
import { RelogioDoSistema } from "@mosaico-crm/kernel";
import { carregarAmbiente } from "../composicao.js";
import { lerConfigApi } from "../http/config.js";
import { RepositorioModelosPrisma, SemearModelos } from "../modules/notificacoes/index.js";

/**
 * Seed dos modelos de e-mail ao parceiro (plano 006, Tarefa D): a versão 1, com a copy em
 * `[PENDENTE]` e sem revisão da marca. Rodar de novo não cria versão nova. Imprime só contagens.
 */
export async function executarSemearModelos(deps: {
  semearModelos: Pick<SemearModelos, "executar">;
  escrever: (texto: string) => void;
}): Promise<number> {
  const { criados } = await deps.semearModelos.executar();
  if (criados === 0) {
    deps.escrever("Modelos de e-mail do portal: versão 1 já existe; nada a fazer.");
  } else {
    deps.escrever(`Modelos de e-mail do portal: ${criados} modelo(s) criado(s) na versão 1 (textos [PENDENTE], sem revisão da marca).`);
  }
  return 0;
}

async function principal(): Promise<number> {
  carregarAmbiente();
  let config;
  try {
    config = lerConfigApi(process.env, { exigirServicos: false });
  } catch (erro) {
    console.error(erro instanceof Error ? erro.message : "Configuração inválida.");
    return 1;
  }
  if (!config.databaseUrl) {
    console.error("Configuração inválida ou ausente nas variáveis: DATABASE_URL.");
    return 1;
  }
  const prisma = criarClientePrisma(config.databaseUrl);
  try {
    const semearModelos = new SemearModelos({ modelos: new RepositorioModelosPrisma(prisma), relogio: new RelogioDoSistema() });
    return await executarSemearModelos({ semearModelos, escrever: (t) => console.log(t) });
  } catch {
    console.error("Falha: erro inesperado.");
    return 1;
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(await principal());
}
