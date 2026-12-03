import { createClerkClient } from "@clerk/express";
import { criarClientePrisma } from "@mosaico-crm/database";
import { carregarAmbiente, criarComposicaoAcesso, criarLogger } from "./composicao.js";
import { lerConfigApi } from "./http/config.js";
import { ExecutorOutbox } from "./infra/outbox/executor-outbox.js";
import { iniciarLacoOutbox } from "./infra/outbox/laco-outbox.js";
import { IdentidadeClerk, criarManipuladoresAcesso } from "./modules/acesso/index.js";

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
  criarManipuladoresAcesso({ usuarios, identidade }),
  relogio,
  { lote: 10, maxTentativas: 5, backoffBaseMs: 5000, travaMs: 60_000 },
  logger,
);
const laco = iniciarLacoOutbox({
  executor,
  intervaloMs: INTERVALO_MS,
  aoRodar: (r) => {
    if (r) logger.info({ processados: r.processados, falharam: r.falharam }, "outbox");
    else logger.error("rodada do outbox falhou");
  },
});
logger.info({ intervaloMs: INTERVALO_MS }, "worker no ar");

let encerrando = false;
async function encerrar(): Promise<void> {
  if (encerrando) return;
  encerrando = true;
  logger.info("encerrando");
  await laco.parar();
  await prisma.$disconnect();
  process.exit(0);
}
process.on("SIGTERM", () => void encerrar());
process.on("SIGINT", () => void encerrar());
