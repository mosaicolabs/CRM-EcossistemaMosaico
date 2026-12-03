import { pathToFileURL } from "node:url";
import { criarClientePrisma } from "@mosaico-crm/database";
import { novoId } from "@mosaico-crm/kernel";
import { carregarAmbiente, criarComposicaoAcesso } from "../composicao.js";
import { lerConfigApi } from "../http/config.js";
import type { CriarPrimeiroCeo } from "../modules/acesso/index.js";

function lerArgumento(argv: readonly string[], nome: string): string | undefined {
  const i = argv.indexOf(nome);
  const valor = i >= 0 ? argv[i + 1] : undefined;
  return valor !== undefined && !valor.startsWith("--") ? valor : undefined;
}

/**
 * Cria o primeiro CEO (como convidado; o convite ao Clerk sai pelo outbox/worker). Lê
 * `--email` e `--nome`. Imprime só sucesso/falha e o id: nunca e-mail nem nome.
 * Devolve o código de saída.
 */
export async function executarCriarPrimeiroCeo(
  argv: readonly string[],
  deps: { criarPrimeiroCeo: Pick<CriarPrimeiroCeo, "executar">; escrever: (texto: string) => void },
): Promise<number> {
  const email = lerArgumento(argv, "--email");
  const nome = lerArgumento(argv, "--nome");
  if (!email || !nome) {
    deps.escrever('Falha: uso: criar-primeiro-ceo --email "<e-mail>" --nome "<nome>".');
    return 1;
  }
  const r = await deps.criarPrimeiroCeo.executar({ email, nome, requestId: novoId() });
  if (!r.ok) {
    deps.escrever(`Falha: ${r.erro.codigo}: ${r.erro.mensagem}`);
    return 1;
  }
  deps.escrever(`Primeiro CEO criado. id=${r.valor.id}`);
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
    const { criarPrimeiroCeo } = criarComposicaoAcesso(prisma);
    return await executarCriarPrimeiroCeo(process.argv.slice(2), {
      criarPrimeiroCeo,
      escrever: (t) => console.log(t),
    });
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
