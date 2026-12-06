import { pathToFileURL } from "node:url";
import { criarClientePrisma } from "@mosaico-crm/database";
import { novoId, type Id } from "@mosaico-crm/kernel";
import { carregarAmbiente, criarComposicaoAtendimento } from "../composicao.js";
import { lerConfigApi } from "../http/config.js";
import type { SemearAtendimento } from "../modules/atendimento/index.js";

/**
 * Seed do atendimento: o funil padrão (etapas EXEMPLO FICTÍCIO até a gestão aprovar) e a
 * `FilaReserva` única, do CEO ativo mais antigo, aplicados uma vez por versão. Só em `development`/`test` a reserva recebe os valores EXEMPLO FICTÍCIO (8h–18h seg–sex,
 * 30 min) e é ativada (D4). Imprime só contagens: nunca nome, e-mail ou id de pessoa.
 */
export async function executarSemearAtendimento(deps: {
  semearAtendimento: Pick<SemearAtendimento<{ id: Id }>, "executar">;
  exemploFicticio: boolean;
  escrever: (texto: string) => void;
}): Promise<number> {
  const r = await deps.semearAtendimento.executar({ requestId: novoId(), exemploFicticio: deps.exemploFicticio });
  if (!r.ok) {
    deps.escrever(`Falha: ${r.erro.codigo}: ${r.erro.mensagem}`);
    return 1;
  }
  const { versao, jaAplicado, aguardandoCeo, criados, funilPadraoCriado } = r.valor;
  if (funilPadraoCriado) {
    deps.escrever("Atendimento: funil padrão criado (etapas EXEMPLO FICTÍCIO até a gestão aprovar).");
  }
  if (jaAplicado) {
    deps.escrever(`Atendimento: seed versão ${versao} já aplicado; nada a fazer.`);
  } else if (aguardandoCeo) {
    deps.escrever("Atendimento: ainda não há CEO ativo; a fila reserva será criada na próxima execução.");
  } else {
    const exemplo = deps.exemploFicticio && criados > 0 ? " (horário e prazo EXEMPLO FICTÍCIO)" : "";
    deps.escrever(`Atendimento semeado (versão ${versao}): ${criados} fila reserva criada${exemplo}.`);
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
    const { semearAtendimento } = criarComposicaoAtendimento(prisma);
    return await executarSemearAtendimento({
      semearAtendimento,
      // D4: valores fictícios só fora de produção (NODE_ENV ausente vale "production").
      exemploFicticio: config.ambiente !== "production",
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
