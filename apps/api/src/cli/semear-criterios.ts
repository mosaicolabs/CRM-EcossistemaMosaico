import { pathToFileURL } from "node:url";
import { criarClientePrisma } from "@mosaico-crm/database";
import { carregarAmbiente, criarComposicaoAfiliados, criarComposicaoAtendimento } from "../composicao.js";
import { lerConfigApi } from "../http/config.js";

/**
 * Seed dos critérios de afiliados (Fase 2, Tarefa A): só grava os exemplos EXEMPLO FICTÍCIO,
 * desligados, quando não há critério nenhum e fora de produção (D4). Imprime só contagens.
 */
export async function executarSemearCriterios(deps: {
  semearCriterios: { executar(): Promise<{ ok: true; valor: { criados: number } } | { ok: false; erro: { codigo: string; mensagem: string } }> };
  escrever: (texto: string) => void;
}): Promise<number> {
  const r = await deps.semearCriterios.executar();
  if (!r.ok) {
    deps.escrever(`Falha: ${r.erro.codigo}: ${r.erro.mensagem}`);
    return 1;
  }
  deps.escrever(
    r.valor.criados > 0
      ? `Afiliados: ${r.valor.criados} critérios EXEMPLO FICTÍCIO criados (desligados).`
      : "Afiliados: já existem critérios; nada a fazer.",
  );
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
  if (config.ambiente === "production") {
    console.log("Afiliados: produção não recebe os critérios EXEMPLO FICTÍCIO; nada a fazer.");
    return 0;
  }
  const prisma = criarClientePrisma(config.databaseUrl);
  try {
    const leitorDeLeads = criarComposicaoAtendimento(prisma).leitorDeLeads;
    const { semearCriterios } = criarComposicaoAfiliados(prisma, { leitorDeLeads });
    return await executarSemearCriterios({ semearCriterios, escrever: (t) => console.log(t) });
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
