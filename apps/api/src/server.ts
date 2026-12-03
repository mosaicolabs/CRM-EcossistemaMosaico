import { createClerkClient } from "@clerk/express";
import { criarClientePrisma } from "@mosaico-crm/database";
import {
  carregarAmbiente,
  criarComposicaoAcesso,
  criarComposicaoAtendimento,
  criarComposicaoCaptacao,
  criarComposicaoCatalogo,
  criarLogger,
} from "./composicao.js";
import { criarApp } from "./http/app.js";
import { lerConfigApi } from "./http/config.js";
import { IdentidadeClerk } from "./modules/acesso/index.js";

carregarAmbiente();

let config;
try {
  config = lerConfigApi(process.env, { exigirServicos: true });
} catch (erro) {
  // A mensagem cita só nomes de variáveis, nunca valores.
  console.error(erro instanceof Error ? erro.message : "Configuração inválida.");
  process.exit(1);
}

const logger = criarLogger(config.nivelLog);
const prisma = criarClientePrisma(config.databaseUrl!);
const { casosDeUso, usuarios } = criarComposicaoAcesso(prisma);
const identidade = new IdentidadeClerk({
  cliente: createClerkClient({ secretKey: config.clerkSecretKey! }),
  chaveSecreta: config.clerkSecretKey!,
  origensPermitidas: config.origensPermitidas,
  jaVinculado: async (idExterno) => (await usuarios.buscarPorIdExterno(idExterno)) !== null,
});

const atendimento = criarComposicaoAtendimento(prisma);
// O catálogo usa o verificador real do atendimento para ativar chaves.
const catalogo = criarComposicaoCatalogo(prisma, { verificadorDeFila: atendimento.verificadorDeFila }).casosDeUso;

let captacao;
try {
  captacao = criarComposicaoCaptacao(prisma, { ambiente: config.ambiente });
} catch (erro) {
  // Ex.: adaptador anti-robô de teste em produção (D8). A mensagem não carrega valores.
  logger.fatal({ motivo: erro instanceof Error ? erro.message : "desconhecido" }, "porta pública recusada");
  await prisma.$disconnect();
  process.exit(1);
}

const app = criarApp({
  config,
  identidade,
  casosDeUso,
  catalogo,
  atendimento: atendimento.casosDeUso,
  captacao,
  logger,
});
const servidor = app.listen(config.porta, config.host ?? "127.0.0.1", () => {
  logger.info({ porta: config.porta }, "api no ar");
});

let encerrando = false;
async function encerrar(): Promise<void> {
  if (encerrando) return;
  encerrando = true;
  logger.info("encerrando");
  await new Promise<void>((fim) => servidor.close(() => fim()));
  await prisma.$disconnect();
  process.exit(0);
}
process.on("SIGTERM", () => void encerrar());
process.on("SIGINT", () => void encerrar());
