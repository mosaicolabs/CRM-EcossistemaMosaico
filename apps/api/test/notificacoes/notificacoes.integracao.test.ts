import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { criarClientePrisma, criarConexaoDeEscuta, type PrismaClient } from "@mosaico-crm/database";
import { FECHAMENTOS_TEMPO_REAL as FECHA, ROTA_TEMPO_REAL } from "@mosaico-crm/contracts";
import { criarEvento, novoId, ok, RelogioFixo, type Id } from "@mosaico-crm/kernel";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import WebSocket from "ws";
import { ConsultaOutboxFalhou } from "../../src/infra/outbox/consulta-outbox-falhou.js";
import { ExecutorOutbox } from "../../src/infra/outbox/executor-outbox.js";
import { OutboxPrisma } from "../../src/infra/outbox/outbox-prisma.js";
import { UnidadeDeTrabalhoPrisma } from "../../src/infra/banco/unidade-de-trabalho-prisma.js";
import {
  AvisosDeEventos,
  OuvinteTempoRealPostgres,
  RepositorioAvisosPrisma,
  ServidorTempoReal,
  TempoRealPorNotify,
  criarManipuladoresNotificacoes,
  novoAviso,
  type Sinal,
} from "../../src/modules/notificacoes/index.js";
import { urlDoBancoDeTeste } from "../integracao/ajudantes.js";

const ORIGEM = "https://crm.exemplo.test";
const T0 = new Date("2026-12-03T12:00:00.000Z");

let prisma: PrismaClient;
let url: string;

beforeAll(() => {
  url = urlDoBancoDeTeste();
  prisma = criarClientePrisma(url);
});
afterAll(async () => {
  await prisma.$disconnect();
});

const limpar = async () => {
  await prisma.$executeRaw`TRUNCATE TABLE notificacoes.aviso, infra.outbox_evento`;
};

async function ate(cond: () => boolean, ms = 5000): Promise<void> {
  const fim = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > fim) throw new Error("condição não atingida");
    await new Promise((r) => setTimeout(r, 20));
  }
}

describe("notificacoes.integracao (PostgreSQL)", () => {
  beforeEach(limpar);

  it("repositorio_de_avisos_idempotente_e_filtrado_pelo_dono", async () => {
    const repo = new RepositorioAvisosPrisma(prisma);
    const relogio = new RelogioFixo(T0);
    const eu = novoId();
    const outro = novoId();
    const eventoId = novoId();
    const leadId = novoId();
    await repo.gravar([novoAviso({ usuarioId: eu, tipo: "LEAD_ATRIBUIDO", leadId, eventoId }, relogio)]);
    // Mesma entrega de novo (ids novos, mesmo evento e usuário): não duplica.
    await repo.gravar([
      novoAviso({ usuarioId: eu, tipo: "LEAD_ATRIBUIDO", leadId, eventoId }, relogio),
      novoAviso({ usuarioId: outro, tipo: "LEAD_ATRIBUIDO", leadId, eventoId }, relogio),
    ]);
    expect(await prisma.aviso.count()).toBe(2);
    const [meu] = await repo.doEvento(eventoId, [eu]);

    expect(await repo.marcarLido(outro, meu!.id, T0)).toBeNull();
    expect((await prisma.aviso.findUnique({ where: { id: meu!.id } }))!.lidoEm).toBeNull();
    expect((await repo.marcarLido(eu, meu!.id, T0))!.lidoEm).toEqual(T0);

    const pagina = await repo.listar(eu, { limite: 10, deslocamento: 0, soNaoLidos: false });
    expect(pagina).toMatchObject({ total: 1, naoLidos: 0 });
    expect((await repo.listar(outro, { limite: 10, deslocamento: 0, soNaoLidos: true })).naoLidos).toBe(1);
  });

  it("outbox_falhou_lista_sem_payload_nem_erro", async () => {
    const base = { versao: 1, ocorridoEm: T0, proximaTentativaEm: T0 };
    const falhou = novoId();
    await prisma.outboxEvento.createMany({
      data: [
        { ...base, id: falhou, tipo: "LeadAtribuido", dados: { email: "dado@exemplo.test" }, estado: "FALHOU", tentativas: 5, ultimoErro: "Erro: dado@exemplo.test" },
        { ...base, id: novoId(), tipo: "LeadAtribuido", dados: {}, estado: "PENDENTE" },
        { ...base, id: novoId(), tipo: "LeadAtribuido", dados: {}, estado: "PROCESSADO" },
      ],
    });
    const r = await new ConsultaOutboxFalhou(prisma).listar({ limite: 20, deslocamento: 0 });
    expect(r.total).toBe(1);
    expect(r.itens).toEqual([{ id: falhou, tipo: "LeadAtribuido", tentativas: 5, ocorridoEm: T0, ultimaTentativaAgendadaEm: T0 }]);
    expect(JSON.stringify(r)).not.toContain("exemplo.test");
  });

  it("falha_de_notificacao_nao_trava_os_outros_eventos", async () => {
    const outbox = new OutboxPrisma();
    const uow = new UnidadeDeTrabalhoPrisma(prisma);
    const relogio = new RelogioFixo(T0);
    const leadId = novoId();
    await uow.executar(async (tx) => {
      await outbox.registrar(tx, criarEvento("LeadAtribuido", { leadId, responsavelId: novoId() }, relogio));
      await outbox.registrar(tx, criarEvento("EtapaAlterada", { leadId }, relogio));
      return ok(null);
    });
    const avisos = new AvisosDeEventos({
      notificacoes: {
        enviar: async () => {
          throw new Error("banco de avisos fora");
        },
        desconectar: async () => undefined,
      },
      alcance: { situacao: async () => null, gestoresDoLead: async () => [] },
    });
    const executor = new ExecutorOutbox(
      prisma,
      { ...criarManipuladoresNotificacoes(avisos), EtapaAlterada: async () => undefined },
      relogio,
      { lote: 10, maxTentativas: 5, backoffBaseMs: 1000, travaMs: 60_000 },
    );
    expect(await executor.processarPendentes()).toEqual({ processados: 1, falharam: 1 });
    const estados = await prisma.outboxEvento.findMany({ select: { tipo: true, estado: true, tentativas: true }, orderBy: { tipo: "asc" } });
    expect(estados).toEqual([
      { tipo: "EtapaAlterada", estado: "PROCESSADO", tentativas: 0 },
      // Volta para nova tentativa (com espera): o evento do lead não se perde nem bloqueia o resto.
      { tipo: "LeadAtribuido", estado: "PENDENTE", tentativas: 1 },
    ]);
  });
});

describe("notificacoes.tempo-real.integracao (NOTIFY/LISTEN + WebSocket)", () => {
  let servidor: Server;
  let tempoReal: ServidorTempoReal;
  let ouvinte: OuvinteTempoRealPostgres;
  let reconexoes = 0;
  const sinais: Sinal[] = [];

  beforeEach(async () => {
    reconexoes = 0;
    sinais.length = 0;
    servidor = createServer();
    tempoReal = new ServidorTempoReal({
      origensPermitidas: [ORIGEM],
      chaveDoIp: () => "local",
      autenticar: async (token) => ok({ usuarioId: token as Id, expiraEm: new Date(Date.now() + 3_600_000) }),
      perfilAtivo: async () => true,
    });
    tempoReal.anexar(servidor);
    ouvinte = new OuvinteTempoRealPostgres({
      criarConexao: () => criarConexaoDeEscuta(url),
      aoSinal: (s) => {
        sinais.push(s);
        tempoReal.entregar(s);
      },
      aoReconectar: () => {
        reconexoes += 1;
        tempoReal.ressincronizar();
      },
      esperaInicialMs: 50,
    });
    await ouvinte.iniciar();
    await new Promise<void>((pronto) => servidor.listen(0, "127.0.0.1", () => pronto()));
  });

  afterEach(async () => {
    await ouvinte.parar();
    await tempoReal.encerrar();
    await new Promise<void>((fim) => servidor.close(() => fim()));
  });

  async function cliente(usuarioId: Id) {
    const { port } = servidor.address() as AddressInfo;
    const ws = new WebSocket(`ws://127.0.0.1:${port}${ROTA_TEMPO_REAL}`, { headers: { Origin: ORIGEM } });
    const mensagens: Array<{ tipo: string; id: string }> = [];
    ws.on("message", (d) => mensagens.push(JSON.parse(d.toString())));
    const fechou = new Promise<number>((fim) => ws.on("close", (c) => fim(c)));
    await new Promise<void>((fim) => ws.on("open", () => fim()));
    ws.send(JSON.stringify({ tipo: "autenticar", token: usuarioId }));
    await ate(() => mensagens.length > 0);
    return { ws, mensagens, fechou };
  }

  it("notify_do_worker_chega_ao_websocket_e_desativar_fecha", async () => {
    const usuarioId = novoId();
    const c = await cliente(usuarioId);
    const publicador = new TempoRealPorNotify(prisma);
    const avisoId = novoId();

    await publicador.publicar(usuarioId, { tipo: "aviso", id: avisoId });
    await ate(() => c.mensagens.length >= 2);
    expect(c.mensagens[1]).toEqual({ tipo: "aviso", id: avisoId });
    expect(sinais).toEqual([{ usuarioId, tipo: "aviso", id: avisoId }]);

    // Carga fora do formato no canal (ex.: alguém com acesso ao banco): descartada.
    await prisma.$executeRaw`SELECT pg_notify('crm_tempo_real', ${JSON.stringify({ usuarioId, tipo: "aviso", id: avisoId, email: "x@exemplo.test" })})`;
    await publicador.publicar(usuarioId, { tipo: "desconectar", id: usuarioId });
    expect(await c.fechou).toBe(FECHA.SEM_PERMISSAO);
    expect(sinais).toHaveLength(2);
  });

  it("escuta_reconecta_e_pede_ressincronizacao", async () => {
    const usuarioId = novoId();
    const c = await cliente(usuarioId);
    await prisma.$executeRaw`SELECT pg_terminate_backend(pid) FROM pg_stat_activity
      WHERE application_name = 'crm-tempo-real' AND datname = current_database() AND pid <> pg_backend_pid()`;
    await ate(() => reconexoes === 1);
    await ate(() => c.mensagens.some((m) => m.tipo === "ressincronizar"));
    await ate(() => ouvinte.ativo());
    // Depois de voltar, os sinais chegam de novo.
    const avisoId = novoId();
    await new TempoRealPorNotify(prisma).publicar(usuarioId, { tipo: "aviso", id: avisoId });
    await ate(() => c.mensagens.some((m) => m.id === avisoId));
    c.ws.close();
  });
});
