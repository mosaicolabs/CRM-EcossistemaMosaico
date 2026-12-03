import { pathToFileURL } from "node:url";
import { criarClientePrisma } from "@mosaico-crm/database";
import { novoId } from "@mosaico-crm/kernel";
import { carregarAmbiente, criarComposicaoCatalogo } from "../composicao.js";
import { lerConfigApi } from "../http/config.js";
import type { SemearCatalogo } from "../modules/catalogo/index.js";

/**
 * Seed idempotente do catálogo (conta Mosaico, ofertas, parceiros e chaves inativas). Roda como
 * "sistema". Imprime só quantos itens criou: nunca o valor das chaves. Devolve o código de saída.
 */
export async function executarSemearCatalogo(deps: {
  semearCatalogo: Pick<SemearCatalogo, "executar">;
  escrever: (texto: string) => void;
}): Promise<number> {
  const r = await deps.semearCatalogo.executar({ requestId: novoId() });
  if (!r.ok) {
    deps.escrever(`Falha: ${r.erro.codigo}: ${r.erro.mensagem}`);
    return 1;
  }
  deps.escrever(`Catálogo semeado: ${r.valor.criados} itens criados.`);
  return 0;
}

async function principal(): Promise<number> {
  carregarAmbiente();
  let url: string;
  try {
    url = lerConfigApi(process.env, { exigirServicos: false }).databaseUrl ?? "";
  } catch (erro) {
    console.error(erro instanceof Error ? erro.message : "Configuração inválida.");
    return 1;
  }
  if (!url) {
    console.error("Configuração inválida ou ausente nas variáveis: DATABASE_URL.");
    return 1;
  }
  const prisma = criarClientePrisma(url);
  try {
    const { semearCatalogo } = criarComposicaoCatalogo(prisma);
    return await executarSemearCatalogo({ semearCatalogo, escrever: (t) => console.log(t) });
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
