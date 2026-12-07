import { createClerkClient } from "@clerk/express";
import { criarClientePrisma, criarConexaoDeEscuta } from "@mosaico-crm/database";
import { falha, ok, type Id } from "@mosaico-crm/kernel";
import {
  carregarAmbiente,
  criarComposicaoAcesso,
  criarComposicaoAfiliados,
  criarComposicaoAtendimento,
  criarComposicaoCaptacao,
  criarComposicaoCatalogo,
  criarComposicaoAvisosParceiro,
  criarComposicaoContasPortal,
  criarEnvioDeEmail,
  criarComposicaoNotificacoes,
  criarComposicaoPainel,
  criarComposicaoParceiros,
  criarLogger,
} from "./composicao.js";
import { criarApp } from "./http/app.js";
import { lerConfigApi } from "./http/config.js";
import { criarChaveDoIp } from "./http/ip-do-upgrade.js";
import { ConsultaOutboxFalhou } from "./infra/outbox/consulta-outbox-falhou.js";
import { IdentidadeClerk } from "./modules/acesso/index.js";
import { OuvinteTempoRealPostgres, ServidorTempoReal } from "./modules/notificacoes/index.js";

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

// Portal do parceiro (plano 006, Tarefa A). Sem `CRM_PORTAL_CLERK_SECRET_KEY` não há identidade do
// portal: `/api/portal/v1` responde 503 e o resto da API sobe normalmente.
const portal = criarComposicaoContasPortal(prisma);
const identidadeDoPortal = config.portal
  ? new IdentidadeClerk({
      cliente: createClerkClient({ secretKey: config.portal.clerkSecretKey }),
      chaveSecreta: config.portal.clerkSecretKey,
      origensPermitidas: config.portal.origensPermitidas,
      jaVinculado: async (idExterno) => (await portal.contasPortal.buscarPorIdExterno(idExterno)) !== null,
    })
  : null;

const atendimento = criarComposicaoAtendimento(prisma);
// O catálogo usa o verificador real do atendimento para ativar chaves.
const catalogo = criarComposicaoCatalogo(prisma, { verificadorDeFila: atendimento.verificadorDeFila }).casosDeUso;
// Afiliados (Fase 2): a leitura do lead vem da API pública do atendimento.
const afiliados = criarComposicaoAfiliados(prisma, { leitorDeLeads: atendimento.leitorDeLeads });

let captacao;
try {
  captacao = criarComposicaoCaptacao(prisma, { ambiente: config.ambiente });
} catch (erro) {
  // Ex.: adaptador anti-robô de teste em produção (D8). A mensagem não carrega valores.
  logger.fatal({ motivo: erro instanceof Error ? erro.message : "desconhecido" }, "porta pública recusada");
  await prisma.$disconnect();
  process.exit(1);
}

// Avisos: a API lista e marca como lido; quem grava e publica é o worker (R4). Se a API um dia
// publicar, a entrega é local, direto nos WebSockets deste processo (o `tempoReal` abaixo).
const notificacoes = criarComposicaoNotificacoes(prisma, {
  tempoReal: { publicar: (usuarioId, mensagem) => tempoReal.publicar(usuarioId, mensagem) },
});

const app = criarApp({
  config,
  identidade,
  casosDeUso,
  contasPortal: portal.casosDeUso,
  ...(identidadeDoPortal
    ? {
        portal: {
          identidade: identidadeDoPortal,
          obterSessao: portal.casosDeUso.obterSessao,
          contas: portal.contasParaPortal,
          // Leituras do parceiro (Tarefa B): leads pelo atendimento, números pelo painel, catálogo.
          parceiros: criarComposicaoParceiros(prisma).consultas,
          acoes: criarComposicaoParceiros(prisma).acoes,
          // Avisos da conta de portal (Tarefa D): leitura e marcação de lido. Esta API não envia e-mail.
          avisos: criarComposicaoAvisosParceiro(prisma, {
            email: criarEnvioDeEmail(config.email),
            ...(config.portalUrlPublica ? { urlPortal: config.portalUrlPublica } : {}),
          }).avisosDoPortal,
        },
      }
    : {}),
  catalogo,
  afiliados: afiliados.casosDeUso,
  atendimento: atendimento.casosDeUso,
  captacao,
  notificacoes: notificacoes.casosDeUso,
  painel: criarComposicaoPainel(prisma).casosDeUso,
  operacao: { outboxFalhou: new ConsultaOutboxFalhou(prisma) },
  logger,
});
const servidor = app.listen(config.porta, config.host ?? "127.0.0.1", () => {
  logger.info({ porta: config.porta }, "api no ar");
});

// WebSocket no mesmo servidor HTTP, em /api/crm/v1/tempo-real. O token é verificado como no
// middleware REST (mesmo adaptador do Clerk) e o perfil ATIVO vem do banco do CRM.
const tempoReal = new ServidorTempoReal({
  origensPermitidas: config.origensPermitidas,
  chaveDoIp: criarChaveDoIp(app),
  registro: logger,
  autenticar: async (token) => {
    const verificado = await identidade.verificarToken(token);
    if (!verificado.ok) return verificado;
    const usuario = await casosDeUso.obterUsuarioAtual.executar({
      idExterno: verificado.valor.idExterno,
      emailVerificado: verificado.valor.emailVerificado,
      requestId: "tempo-real",
    });
    if (!usuario.ok) return usuario.erro.codigo === "INDISPONIVEL" ? usuario : falha("SEM_PERMISSAO", "Sem permissão.");
    return ok({ usuarioId: usuario.valor.id as Id, expiraEm: verificado.valor.expiraEm });
  },
  perfilAtivo: async (usuarioId) => (await usuarios.buscarPorId(usuarioId))?.estado === "ATIVO",
});
tempoReal.anexar(servidor);
// Conexão dedicada de LISTEN (fora do pool do Prisma), com reconexão e ressincronização.
const ouvinte = new OuvinteTempoRealPostgres({
  criarConexao: () => criarConexaoDeEscuta(config.databaseUrl!),
  aoSinal: (sinal) => tempoReal.entregar(sinal),
  aoReconectar: () => tempoReal.ressincronizar(),
  registro: logger,
});
void ouvinte.iniciar();

let encerrando = false;
async function encerrar(): Promise<void> {
  if (encerrando) return;
  encerrando = true;
  logger.info("encerrando");
  await ouvinte.parar();
  await tempoReal.encerrar();
  await new Promise<void>((fim) => servidor.close(() => fim()));
  await prisma.$disconnect();
  process.exit(0);
}
process.on("SIGTERM", () => void encerrar());
process.on("SIGINT", () => void encerrar());
