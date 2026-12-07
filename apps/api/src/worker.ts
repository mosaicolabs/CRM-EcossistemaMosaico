import { writeFile } from "node:fs/promises";
import { createClerkClient } from "@clerk/express";
import { criarClientePrisma } from "@mosaico-crm/database";
import {
  carregarAmbiente,
  criarComposicaoAcesso,
  criarComposicaoAtendimento,
  criarComposicaoAvisosParceiro,
  criarComposicaoContasPortal,
  criarComposicaoNotificacoes,
  criarEnvioDeEmail,
  criarLogger,
} from "./composicao.js";
import { lerConfigApi } from "./http/config.js";
import { FilaDeTarefasPgBoss } from "./infra/fila/fila-de-tarefas-pgboss.js";
import { combinarManipuladores } from "./infra/outbox/combinar-manipuladores.js";
import { ExecutorOutbox } from "./infra/outbox/executor-outbox.js";
import { iniciarLacoOutbox } from "./infra/outbox/laco-outbox.js";
import { IdentidadeClerk, criarManipuladoresAcesso, criarManipuladoresPortal } from "./modules/acesso/index.js";
import { criarManipuladoresAtendimento, registrarTarefasAtendimento } from "./modules/atendimento/index.js";
import {
  ContadorDeLimitePrisma,
  criarManipuladoresCaptacao,
  registrarTarefasCaptacao,
} from "./modules/captacao/index.js";
import {
  TempoRealPorNotify,
  criarManipuladoresAvisosParceiro,
  criarManipuladoresNotificacoes,
} from "./modules/notificacoes/index.js";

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
// Portal do parceiro: o convite e o bloqueio falam com o app Clerk do PORTAL. Sem a chave, o
// manipulador lança e o outbox tenta de novo (FALHOU depois de esgotar), como manda o plano 006.
const portal = criarComposicaoContasPortal(prisma);
const identidadeDoPortal = config.portal
  ? new IdentidadeClerk({
      cliente: createClerkClient({ secretKey: config.portal.clerkSecretKey }),
      chaveSecreta: config.portal.clerkSecretKey,
      origensPermitidas: config.portal.origensPermitidas,
    })
  : null;

// Avisos internos (T1.8): o worker grava o aviso e publica `NOTIFY crm_tempo_real` só com ids; a
// API escuta e entrega aos WebSockets. Falha do NOTIFY só vai para o log (ids e código).
const { avisosDeEventos } = criarComposicaoNotificacoes(prisma, {
  tempoReal: new TempoRealPorNotify(prisma),
  registro: logger,
  relogio,
});
// Avisos ao parceiro (plano 006, Tarefa D): portal e e-mail. O e-mail sai pelo adaptador de
// `CRM_EMAIL_PROVEDOR` (falso por padrão). Sem `CRM_PORTAL_URL_PUBLICA`, o e-mail não sai.
const avisosDoParceiro = criarComposicaoAvisosParceiro(prisma, {
  email: criarEnvioDeEmail(config.email, logger),
  ...(config.portalUrlPublica ? { urlPortal: config.portalUrlPublica } : {}),
  registro: logger,
  relogio,
});
// O logger recebe só tipo, id e tentativas quando um evento vira FALHOU (sem payload). Cada
// manipulador roda depois da transação que gerou o evento: falha de aviso nunca desfaz o lead.
const executor = new ExecutorOutbox(
  prisma,
  combinarManipuladores(
    criarManipuladoresAcesso({ usuarios, identidade }),
    criarManipuladoresPortal({ contasPortal: portal.contasPortal, identidade: identidadeDoPortal }),
    criarManipuladoresAtendimento(),
    criarManipuladoresCaptacao(),
    criarManipuladoresNotificacoes(avisosDeEventos),
    criarManipuladoresAvisosParceiro(avisosDoParceiro.avisosAoParceiro),
  ),
  relogio,
  { lote: 10, maxTentativas: 5, backoffBaseMs: 5000, travaMs: 60_000 },
  logger,
);
// Fila de tarefas (pg-boss, schema `infra_fila`). Só o worker sobe o pg-boss e registra as
// tarefas periódicas (verificador de prazos do atendimento, a cada minuto).
const fila = new FilaDeTarefasPgBoss({
  connectionString: config.databaseUrl!,
  aoErro: (falha) => logger.error(falha, "falha interna da fila"),
});
try {
  await fila.iniciar();
  const atendimento = criarComposicaoAtendimento(prisma, { relogio });
  await registrarTarefasAtendimento(fila, { prazos: atendimento.prazos, relogio, registro: logger });
  // O balde por IP (HMAC) só vive uma janela de envios a mais; depois disso é apagado.
  await registrarTarefasCaptacao(fila, {
    limites: new ContadorDeLimitePrisma(prisma),
    relogio,
    retencaoMs: config.publico.janelaMs,
    registro: logger,
  });
} catch (erro) {
  // Só o nome e o código do PostgreSQL (ex.: 28P01, 3D000): a mensagem pode citar valores.
  const codigo = (erro as { code?: unknown } | null)?.code;
  logger.error(
    { nome: erro instanceof Error ? erro.name : "desconhecido", ...(typeof codigo === "string" ? { codigo } : {}) },
    "falha ao iniciar a fila",
  );
  await fila.parar().catch(() => undefined);
  await prisma.$disconnect();
  // No Docker de desenvolvimento o `tsx watch` continua vivo: o batimento para, o container fica
  // unhealthy e volta com `docker compose restart worker` (docs/11-ambiente-e-deploy.md).
  process.exit(1);
}

// Batimento para o healthcheck do container: o arquivo é tocado a cada rodada do outbox que
// termina sem lançar E com o pg-boss em operação (se o banco cair ou o pg-boss parar, o batimento
// para e o container fica unhealthy).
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
    ? {
        aoBater: () => {
          if (!fila.operando()) return;
          void writeFile(arquivoVivo, String(Date.now())).catch(() => undefined);
        },
      }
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
