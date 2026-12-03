import { writeFile } from "node:fs/promises";
import { createClerkClient } from "@clerk/express";
import { criarClientePrisma } from "@mosaico-crm/database";
import { carregarAmbiente, criarComposicaoAcesso, criarLogger } from "./composicao.js";
import { lerConfigApi } from "./http/config.js";
import { FilaDeTarefasPgBoss } from "./infra/fila/fila-de-tarefas-pgboss.js";
import { ExecutorOutbox } from "./infra/outbox/executor-outbox.js";
import { iniciarLacoOutbox } from "./infra/outbox/laco-outbox.js";
import { IdentidadeClerk, criarManipuladoresAcesso } from "./modules/acesso/index.js";
import { criarManipuladoresAtendimento } from "./modules/atendimento/index.js";

carregarAmbiente();

let config;
try {
  config = lerConfigApi(process.env, { exigirServicos: true });
} catch (erro) {
  console.error(erro instanceof Error ? erro.message : "Configuração inválida.");
  process.exit(1);
}

const INTERVALO_MS = 2000;
const logger = criarLogger(config.nivelLog);
const prisma = criarClientePrisma(config.databaseUrl!);
const { usuarios, relogio } = criarComposicaoAcesso(prisma);
const identidade = new IdentidadeClerk({
  cliente: createClerkClient({ secretKey: config.clerkSecretKey! }),
  chaveSecreta: config.clerkSecretKey!,
  origensPermitidas: config.origensPermitidas,
});

// O logger recebe só tipo, id e tentativas quando um evento vira FALHOU (sem payload).
const executor = new ExecutorOutbox(
  prisma,
  { ...criarManipuladoresAcesso({ usuarios, identidade }), ...criarManipuladoresAtendimento() },
  relogio,
  { lote: 10, maxTentativas: 5, backoffBaseMs: 5000, travaMs: 60_000 },
  logger,
);
// Fila de tarefas (pg-boss, schema `infra_fila`). As tarefas periódicas entram nas próximas
// tarefas do plano (ex.: verificador de prazos); aqui o worker só sobe o pg-boss.
const fila = new FilaDeTarefasPgBoss({
  connectionString: config.databaseUrl!,
  aoErro: (falha) => logger.error(falha, "falha interna da fila"),
});
try {
  await fila.iniciar();
} catch (erro) {
  logger.error({ nome: erro instanceof Error ? erro.name : "desconhecido" }, "fila não iniciou");
  await prisma.$disconnect();
  process.exit(1);
}

// Batimento para o healthcheck do container: o arquivo é tocado a cada rodada do outbox que
// termina sem lançar (se o banco cair, o batimento para e o container fica unhealthy).
// Sem a variável (fora do Docker), nada é gravado.
const arquivoVivo = process.env["CRM_WORKER_ARQUIVO_VIVO"];
const laco = iniciarLacoOutbox({
  executor,
  intervaloMs: INTERVALO_MS,
  aoRodar: (r) => {
    if (r) logger.info({ processados: r.processados, falharam: r.falharam }, "outbox");
    else logger.error("rodada do outbox falhou");
  },
  ...(arquivoVivo
    ? { aoBater: () => void writeFile(arquivoVivo, String(Date.now())).catch(() => undefined) }
    : {}),
});
logger.info({ intervaloMs: INTERVALO_MS }, "worker no ar (outbox e fila)");

let encerrando = false;
async function encerrar(): Promise<void> {
  if (encerrando) return;
  encerrando = true;
  logger.info("encerrando");
  await laco.parar();
  await fila.parar();
  await prisma.$disconnect();
  process.exit(0);
}
process.on("SIGTERM", () => void encerrar());
process.on("SIGINT", () => void encerrar());
