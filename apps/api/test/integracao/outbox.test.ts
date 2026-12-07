import { conflito, criarEvento, ok, type EventoDeDominio } from "@mosaico-crm/kernel";
import { RelogioFixo } from "@mosaico-crm/kernel";
import { criarClientePrisma, type PrismaClient } from "@mosaico-crm/database";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { UnidadeDeTrabalhoPrisma } from "../../src/infra/banco/unidade-de-trabalho-prisma.js";
import { ExecutorOutbox } from "../../src/infra/outbox/executor-outbox.js";
import { OutboxPrisma } from "../../src/infra/outbox/outbox-prisma.js";
import { urlDoBancoDeTeste } from "./ajudantes.js";

const OPCOES = { lote: 10, maxTentativas: 5, backoffBaseMs: 1000, travaMs: 30_000 };
const INICIO = new Date("2026-01-01T12:00:00.000Z");

const clientes: PrismaClient[] = [];
function novoCliente(): PrismaClient {
  const c = criarClientePrisma(urlDoBancoDeTeste());
  clientes.push(c);
  return c;
}

let prisma: PrismaClient;
let relogio: RelogioFixo;
let uow: UnidadeDeTrabalhoPrisma;
const outbox = new OutboxPrisma();

beforeAll(() => {
  prisma = novoCliente();
  uow = new UnidadeDeTrabalhoPrisma(prisma);
});

beforeEach(async () => {
  await prisma.$executeRaw`TRUNCATE TABLE infra.outbox_evento`;
  relogio = new RelogioFixo(INICIO);
});

afterAll(async () => {
  await Promise.all(clientes.map((c) => c.$disconnect()));
});

async function contar(): Promise<number> {
  return prisma.outboxEvento.count();
}

function registrarEmUmaTransacao(evento: EventoDeDominio): Promise<unknown> {
  return uow.executar(async (tx) => {
    await outbox.registrar(tx, evento);
    return ok(null);
  });
}

describe("outbox.integracao", () => {
  it("evento_some_junto_com_rollback", async () => {
    const r = await uow.executar(async (tx) => {
      await outbox.registrar(tx, criarEvento("TesteOcorrido", { a: 1 }, relogio));
      return conflito("TESTE", "desfaz");
    });
    expect(r.ok).toBe(false);
    expect(await contar()).toBe(0);

    await expect(
      uow.executar(async (tx) => {
        await outbox.registrar(tx, criarEvento("TesteOcorrido", { a: 1 }, relogio));
        throw new Error("explodiu");
      }),
    ).rejects.toThrow("explodiu");
    expect(await contar()).toBe(0);
  });

  it("evento_invisivel_ate_o_commit", async () => {
    const outroCliente = novoCliente();
    const executor = new ExecutorOutbox(outroCliente, { TesteOcorrido: async () => {} }, relogio, OPCOES);

    let liberar!: () => void;
    const portao = new Promise<void>((resolve) => {
      liberar = resolve;
    });
    let registrado!: () => void;
    const jaRegistrou = new Promise<void>((resolve) => {
      registrado = resolve;
    });

    const transacao = uow.executar(async (tx) => {
      await outbox.registrar(tx, criarEvento("TesteOcorrido", {}, relogio));
      registrado();
      await portao;
      return ok(null);
    });

    await jaRegistrou;
    try {
      expect(await executor.processarPendentes()).toEqual({ processados: 0, falharam: 0 });
    } finally {
      liberar();
    }
    await transacao;
    expect(await executor.processarPendentes()).toEqual({ processados: 1, falharam: 0 });
  });

  it("evento_processado_uma_vez", async () => {
    const chamadas = new Map<string, number>();
    const manipuladores = {
      TesteOcorrido: async (e: EventoDeDominio) => {
        chamadas.set(e.id, (chamadas.get(e.id) ?? 0) + 1);
        await new Promise((r) => setTimeout(r, 15));
      },
    };
    const ids: string[] = [];
    for (let i = 0; i < 20; i++) {
      const e = criarEvento("TesteOcorrido", { i }, relogio);
      ids.push(e.id);
      await registrarEmUmaTransacao(e);
    }

    // 3 executores, cada um com a PRÓPRIA conexão, em paralelo.
    const executores = [1, 2, 3].map(
      () => new ExecutorOutbox(novoCliente(), manipuladores, relogio, OPCOES),
    );
    await Promise.all(executores.map((x) => x.processarPendentes()));
    // Varre o que sobrou (um executor pode ter pulado linhas travadas por outro).
    for (let i = 0; i < 5; i++) {
      const { processados } = await executores[0]!.processarPendentes();
      if (processados === 0) break;
    }

    expect(ids.map((id) => chamadas.get(id) ?? 0)).toEqual(ids.map(() => 1));
    expect(await prisma.outboxEvento.count({ where: { estado: "PROCESSADO" } })).toBe(20);
  });

  it("falha_com_backoff", async () => {
    let tentativas = 0;
    const executor = new ExecutorOutbox(
      novoCliente(),
      {
        TesteOcorrido: async () => {
          tentativas++;
          throw new Error("falhou de propósito");
        },
      },
      relogio,
      { ...OPCOES, maxTentativas: 3 },
    );
    const evento = criarEvento("TesteOcorrido", {}, relogio);
    await registrarEmUmaTransacao(evento);

    expect(await executor.processarPendentes()).toEqual({ processados: 0, falharam: 1 });
    expect(tentativas).toBe(1);

    // Antes do prazo de 1 s: não tenta.
    relogio.avancar(999);
    expect(await executor.processarPendentes()).toEqual({ processados: 0, falharam: 0 });
    expect(tentativas).toBe(1);

    relogio.avancar(1);
    expect(await executor.processarPendentes()).toEqual({ processados: 0, falharam: 1 });
    expect(tentativas).toBe(2);

    // Segundo prazo: 2 s.
    relogio.avancar(1999);
    expect(await executor.processarPendentes()).toEqual({ processados: 0, falharam: 0 });
    expect(tentativas).toBe(2);

    relogio.avancar(1);
    expect(await executor.processarPendentes()).toEqual({ processados: 0, falharam: 1 });
    expect(tentativas).toBe(3);

    const linha = await prisma.outboxEvento.findUniqueOrThrow({ where: { id: evento.id } });
    expect(linha.estado).toBe("FALHOU");
    expect(linha.tentativas).toBe(3);
    expect(linha.ultimoErro).toBe("Error: falhou de propósito");

    relogio.avancar(60_000);
    expect(await executor.processarPendentes()).toEqual({ processados: 0, falharam: 0 });
    expect(tentativas).toBe(3);
  });

  it("ultimo_erro_truncado_sem_dados_do_evento", async () => {
    const executor = new ExecutorOutbox(
      novoCliente(),
      {
        TesteOcorrido: async () => {
          throw new Error("x".repeat(1000));
        },
      },
      relogio,
      OPCOES,
    );
    const evento = criarEvento("TesteOcorrido", { telefone: "21999990000-segredo" }, relogio);
    await registrarEmUmaTransacao(evento);
    await executor.processarPendentes();

    const linha = await prisma.outboxEvento.findUniqueOrThrow({ where: { id: evento.id } });
    expect(linha.ultimoErro).not.toBeNull();
    expect(linha.ultimoErro!.length).toBeLessThanOrEqual(300);
    expect(linha.ultimoErro!.startsWith("Error: xxx")).toBe(true);
    expect(linha.ultimoErro).not.toContain("segredo");
    expect(linha.ultimoErro).not.toContain("telefone");
  });

  it("sem_manipulador_vai_para_falhou", async () => {
    const executor = new ExecutorOutbox(novoCliente(), {}, relogio, OPCOES);
    const evento = criarEvento("TipoSemDono", {}, relogio);
    await registrarEmUmaTransacao(evento);
    expect(await executor.processarPendentes()).toEqual({ processados: 0, falharam: 1 });
    const linha = await prisma.outboxEvento.findUniqueOrThrow({ where: { id: evento.id } });
    expect(linha.estado).toBe("FALHOU");
    expect(linha.ultimoErro).toBe("SEM_MANIPULADOR");
  });

  it("trava_expirada_e_reprocessada", async () => {
    const processados: string[] = [];
    const executor = new ExecutorOutbox(
      novoCliente(),
      { TesteOcorrido: async (e) => void processados.push(e.id) },
      relogio,
      OPCOES,
    );
    const evento = criarEvento("TesteOcorrido", {}, relogio);
    await prisma.outboxEvento.create({
      data: {
        id: evento.id,
        tipo: evento.tipo,
        versao: evento.versao,
        dados: {},
        ocorridoEm: evento.ocorridoEm,
        estado: "PROCESSANDO",
        proximaTentativaEm: evento.ocorridoEm,
        travadoAte: new Date(INICIO.getTime() - 1000),
      },
    });
    expect(await executor.processarPendentes()).toEqual({ processados: 1, falharam: 0 });
    expect(processados).toEqual([evento.id]);

    // Trava ainda válida: não reprocessa.
    const outro = criarEvento("TesteOcorrido", {}, relogio);
    await prisma.outboxEvento.create({
      data: {
        id: outro.id,
        tipo: outro.tipo,
        versao: 1,
        dados: {},
        ocorridoEm: outro.ocorridoEm,
        estado: "PROCESSANDO",
        proximaTentativaEm: outro.ocorridoEm,
        travadoAte: new Date(INICIO.getTime() + 1000),
      },
    });
    expect(await executor.processarPendentes()).toEqual({ processados: 0, falharam: 0 });
  });

  it("trava_expirada_conta_tentativa_e_chega_a_falhou", async () => {
    let chamadas = 0;
    const executor = new ExecutorOutbox(
      novoCliente(),
      { TesteOcorrido: async () => void chamadas++ },
      relogio,
      { ...OPCOES, maxTentativas: 2 },
    );
    const evento = criarEvento("TesteOcorrido", {}, relogio);
    await prisma.outboxEvento.create({
      data: {
        id: evento.id,
        tipo: evento.tipo,
        versao: 1,
        dados: {},
        ocorridoEm: evento.ocorridoEm,
        estado: "PROCESSANDO",
        tentativas: 1,
        proximaTentativaEm: evento.ocorridoEm,
        travadoAte: new Date(INICIO.getTime() - 1000),
      },
    });
    expect(await executor.processarPendentes()).toEqual({ processados: 0, falharam: 1 });
    expect(chamadas).toBe(0);
    const linha = await prisma.outboxEvento.findUniqueOrThrow({ where: { id: evento.id } });
    expect(linha.estado).toBe("FALHOU");
    expect(linha.tentativas).toBe(2);
    expect(linha.ultimoErro).toBe("TRAVA_EXPIRADA");
  });

  it.each(["sucesso", "erro"] as const)(
    "executor_atrasado_nao_sobrescreve_quem_reprocessou (%s)",
    async (desfecho) => {
      let entrou!: () => void;
      const aEntrou = new Promise<void>((r) => (entrou = r));
      let soltar!: () => void;
      const portao = new Promise<void>((r) => (soltar = r));

      const executorA = new ExecutorOutbox(
        novoCliente(),
        {
          TesteOcorrido: async () => {
            entrou();
            await portao;
            if (desfecho === "erro") throw new Error("atrasado");
          },
        },
        relogio,
        OPCOES,
      );
      const executorB = new ExecutorOutbox(
        novoCliente(),
        { TesteOcorrido: async () => {} },
        relogio,
        OPCOES,
      );
      const evento = criarEvento("TesteOcorrido", {}, relogio);
      await registrarEmUmaTransacao(evento);

      const execucaoA = executorA.processarPendentes();
      await aEntrou;
      try {
        relogio.avancar(OPCOES.travaMs + 1);
        expect(await executorB.processarPendentes()).toEqual({ processados: 1, falharam: 0 });
      } finally {
        soltar();
      }
      expect(await execucaoA).toEqual({ processados: 0, falharam: 0 });

      const linha = await prisma.outboxEvento.findUniqueOrThrow({ where: { id: evento.id } });
      expect(linha.estado).toBe("PROCESSADO");
      expect(linha.tentativas).toBe(1);
      expect(linha.ultimoErro).toBe("TRAVA_EXPIRADA");
    },
  );

  describe("log_ao_virar_FALHOU", () => {
    const novoLog = () => ({ error: vi.fn() });

    it("esgotar_tentativas_loga_erro_so_com_tipo_id_e_tentativas", async () => {
      const log = novoLog();
      const executor = new ExecutorOutbox(
        novoCliente(),
        {
          TesteOcorrido: async () => {
            throw new Error("falhou com ana@exemplo.test");
          },
        },
        relogio,
        { ...OPCOES, maxTentativas: 2 },
        log,
      );
      const evento = criarEvento("TesteOcorrido", { email: "ana@exemplo.test" }, relogio);
      await registrarEmUmaTransacao(evento);

      await executor.processarPendentes();
      expect(log.error).not.toHaveBeenCalled(); // 1ª falha: volta a PENDENTE, sem alarme

      relogio.avancar(OPCOES.backoffBaseMs);
      await executor.processarPendentes();
      expect(log.error).toHaveBeenCalledTimes(1);
      expect(log.error).toHaveBeenCalledWith(
        { tipo: "TesteOcorrido", id: evento.id, tentativas: 2 },
        expect.any(String),
      );
      // Nada de payload nem do texto do erro (podem ter dados pessoais).
      expect(JSON.stringify(log.error.mock.calls)).not.toContain("exemplo.test");
    });

    it("sem_manipulador_loga_erro", async () => {
      const log = novoLog();
      const executor = new ExecutorOutbox(novoCliente(), {}, relogio, OPCOES, log);
      const evento = criarEvento("TipoSemDono", {}, relogio);
      await registrarEmUmaTransacao(evento);
      await executor.processarPendentes();
      expect(log.error).toHaveBeenCalledWith(
        { tipo: "TipoSemDono", id: evento.id, tentativas: 1 },
        expect.any(String),
      );
    });

    it("trava_expirada_ate_FALHOU_loga_erro", async () => {
      const log = novoLog();
      const executor = new ExecutorOutbox(
        novoCliente(),
        { TesteOcorrido: async () => {} },
        relogio,
        { ...OPCOES, maxTentativas: 2 },
        log,
      );
      const evento = criarEvento("TesteOcorrido", {}, relogio);
      await prisma.outboxEvento.create({
        data: {
          id: evento.id,
          tipo: evento.tipo,
          versao: 1,
          dados: { nome: "Fulana" },
          ocorridoEm: evento.ocorridoEm,
          estado: "PROCESSANDO",
          tentativas: 1,
          proximaTentativaEm: evento.ocorridoEm,
          travadoAte: new Date(INICIO.getTime() - 1000),
        },
      });
      await executor.processarPendentes();
      expect(log.error).toHaveBeenCalledTimes(1);
      expect(log.error).toHaveBeenCalledWith(
        { tipo: "TesteOcorrido", id: evento.id, tentativas: 2 },
        expect.any(String),
      );
      expect(JSON.stringify(log.error.mock.calls)).not.toContain("Fulana");
      expect(JSON.stringify(log.error.mock.calls)).not.toContain("TRAVA_EXPIRADA");
    });

    it("sucesso_e_falha_com_nova_tentativa_nao_logam_erro", async () => {
      const log = novoLog();
      let primeira = true;
      const executor = new ExecutorOutbox(
        novoCliente(),
        {
          TesteOcorrido: async () => {
            if (primeira) {
              primeira = false;
              throw new Error("transitório");
            }
          },
        },
        relogio,
        OPCOES,
        log,
      );
      await registrarEmUmaTransacao(criarEvento("TesteOcorrido", {}, relogio));
      await executor.processarPendentes();
      relogio.avancar(OPCOES.backoffBaseMs);
      expect(await executor.processarPendentes()).toEqual({ processados: 1, falharam: 0 });
      expect(log.error).not.toHaveBeenCalled();
    });
  });
});
