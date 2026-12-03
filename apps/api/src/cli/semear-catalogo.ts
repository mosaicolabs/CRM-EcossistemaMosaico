import { pathToFileURL } from "node:url";
import { criarClientePrisma } from "@mosaico-crm/database";
import { novoId } from "@mosaico-crm/kernel";
import { carregarAmbiente, criarComposicaoCatalogo } from "../composicao.js";
import { lerConfigApi } from "../http/config.js";
import type { SemearCatalogo } from "../modules/catalogo/index.js";

/**
 * Seed do catálogo (conta Mosaico, ofertas, parceiros e chaves inativas), aplicado uma vez por
 * versão. Roda como "sistema". Imprime só contagens e nomes do catálogo ignorados por conflito de
 * nome: nunca o valor das chaves nem dado pessoal. Devolve o código de saída.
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
  const { versao, jaAplicado, criados, ignorados } = r.valor;
  if (jaAplicado) {
    deps.escrever(`Catálogo: seed versão ${versao} já aplicado; nada a fazer.`);
    return 0;
  }
  deps.escrever(`Catálogo semeado (versão ${versao}): ${criados} itens criados.`);
  if (ignorados.length > 0) {
    deps.escrever(`Ignorados porque o nome já está em uso: ${ignorados.join(", ")}.`);
  }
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
