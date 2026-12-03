import { criarClientePrisma, type PrismaClient } from "@mosaico-crm/database";
import { novoId, ok, RelogioFixo, type Id, type Transacao, type UnidadeDeTrabalho } from "@mosaico-crm/kernel";
import { OutboxEmMemoria, UnidadeDeTrabalhoEmMemoria } from "@mosaico-crm/kernel/testes";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { criarComposicaoCatalogo } from "../../src/composicao.js";
import { UnidadeDeTrabalhoPrisma } from "../../src/infra/banco/unidade-de-trabalho-prisma.js";
import {
  RepositorioCatalogoPrisma,
  type ChaveFormulario,
  type Conta,
  type Oferta,
  type RepositorioCatalogo,
} from "../../src/modules/catalogo/index.js";
import {
  RepositorioCatalogoEmMemoria,
  VerificadorDeFilaEmMemoria,
} from "../../src/modules/catalogo/testes/index.js";
import { urlDoBancoDeTeste } from "../integracao/ajudantes.js";
import { REQUEST_ID, usuario } from "./mundo.js";

let prisma: PrismaClient;

beforeAll(() => {
  prisma = criarClientePrisma(urlDoBancoDeTeste());
});

afterAll(async () => {
  await prisma.$disconnect();
});

async function limpar(): Promise<void> {
  await prisma.$executeRaw`TRUNCATE TABLE catalogo.landing, catalogo.chave_formulario, catalogo.nicho, catalogo.campanha, catalogo.oferta, catalogo.conta, auditoria.registro_auditoria CASCADE`;
}

const AGORA = new Date("2026-12-03T12:00:00.000Z");
const conta = (p: Partial<Conta> = {}): Conta => ({
  id: novoId(),
  tipo: "PARCEIRO",
  nome: `Conta ${novoId().slice(0, 8)}`,
  nivelPortal: null,
  criadoEm: AGORA,
  atualizadoEm: AGORA,
  ...p,
});
const oferta = (contaId: Id, p: Partial<Oferta> = {}): Oferta => ({
  id: novoId(),
  contaId,
  nome: `Oferta ${novoId().slice(0, 8)}`,
  jornada: "COMPRADOR_PARCEIRO",
  aquisicao: null,
  criadoEm: AGORA,
  atualizadoEm: AGORA,
  ...p,
});
const chave = (o: Oferta, p: Partial<ChaveFormulario> = {}): ChaveFormulario => ({
  id: novoId(),
  valor: `cf_${novoId().replace(/-/g, "")}`,
  rotulo: `Rótulo ${novoId().slice(0, 8)}`,
  jornada: o.jornada,
  contaId: o.contaId,
  ofertaId: o.id,
  campanhaId: null,
  nichoId: null,
  filaId: null,
  estado: "INATIVA",
  ativadaEm: null,
  criadoEm: AGORA,
  atualizadoEm: AGORA,
  ...p,
});

interface Ambiente {
  repo: RepositorioCatalogo;
  uow: UnidadeDeTrabalho;
}

/** Bateria de contrato: roda igual contra o repositório em memória e o Prisma. */
function contratoRepositorioCatalogo(nome: string, preparar: () => Promise<Ambiente>): void {
  describe(nome, () => {
    let amb: Ambiente;
    beforeEach(async () => {
      amb = await preparar();
    });

    const emTx = (fn: (tx: Transacao) => Promise<void>) =>
      amb.uow.executar(async (tx) => {
        await fn(tx);
        return ok(null);
      });

    it("grava_le_e_lista_em_ordem_estavel", async () => {
      const c1 = conta({ criadoEm: new Date(AGORA.getTime() + 1000) });
      const c2 = conta({ nivelPortal: "2_LISTA" });
      await emTx(async (tx) => {
        await amb.repo.salvarConta(tx, c1);
        await amb.repo.salvarConta(tx, c2);
      });
      expect(await amb.repo.buscarConta(c2.id)).toEqual(c2);
      expect(await amb.repo.buscarContaPorNome(c1.nome)).toEqual(c1);
      const pagina = await amb.repo.listarContas({ limite: 1, deslocamento: 0 });
      expect(pagina).toEqual({ itens: [c2], total: 2 });
      expect((await amb.repo.listarContas({ limite: 10, deslocamento: 0, tipo: "INTERNA" })).total).toBe(0);
    });

    it("chave_grava_e_busca_pelo_valor", async () => {
      const c = conta();
      const o = oferta(c.id);
      const k = chave(o);
      await emTx(async (tx) => {
        await amb.repo.salvarConta(tx, c);
        await amb.repo.salvarOferta(tx, o);
        await amb.repo.salvarChave(tx, k);
      });
      expect(await amb.repo.buscarChavePorValor(k.valor)).toEqual(k);
      const ativa = { ...k, estado: "ATIVA" as const, filaId: novoId(), ativadaEm: AGORA };
      await emTx((tx) => amb.repo.salvarChave(tx, ativa));
      expect(await amb.repo.buscarChave(k.id)).toEqual(ativa);
      expect((await amb.repo.listarChaves({ limite: 10, deslocamento: 0, estado: "ATIVA" })).itens).toEqual([ativa]);
    });

    it("nome_repetido_lanca_conflito_de_unicidade", async () => {
      const c = conta();
      await emTx((tx) => amb.repo.salvarConta(tx, c));
      await expect(emTx((tx) => amb.repo.salvarConta(tx, conta({ nome: c.nome })))).rejects.toThrow(
        "conflito de unicidade",
      );
    });

    it("remover_com_dependente_lanca_conflito_de_dependencia", async () => {
      const c = conta();
      const o = oferta(c.id);
      await emTx(async (tx) => {
        await amb.repo.salvarConta(tx, c);
        await amb.repo.salvarOferta(tx, o);
      });
      await expect(emTx((tx) => amb.repo.removerConta(tx, c.id))).rejects.toThrow("conflito de dependência");
      await emTx((tx) => amb.repo.removerOferta(tx, o.id));
      await emTx((tx) => amb.repo.removerConta(tx, c.id));
      expect(await amb.repo.buscarConta(c.id)).toBeNull();
    });

    it("rollback_desfaz_gravacao", async () => {
      const c = conta();
      const r = await amb.uow.executar(async (tx) => {
        await amb.repo.salvarConta(tx, c);
        return { ok: false as const, erro: { codigo: "CONFLITO" as const, mensagem: "x" } };
      });
      expect(r.ok).toBe(false);
      expect(await amb.repo.buscarConta(c.id)).toBeNull();
    });
  });
}

contratoRepositorioCatalogo("repositorio_catalogo_memoria_respeita_contrato", async () => ({
  repo: new RepositorioCatalogoEmMemoria(),
  uow: new UnidadeDeTrabalhoEmMemoria(new OutboxEmMemoria()),
}));

contratoRepositorioCatalogo("repositorio_catalogo_prisma_respeita_contrato", async () => {
  await limpar();
  return { repo: new RepositorioCatalogoPrisma(prisma), uow: new UnidadeDeTrabalhoPrisma(prisma) };
});

describe("catalogo.prisma", () => {
  beforeEach(limpar);

  it("seed_e_idempotente", async () => {
    const { semearCatalogo } = criarComposicaoCatalogo(prisma);
    const primeira = await semearCatalogo.executar({ requestId: REQUEST_ID });
    expect(primeira.ok && primeira.valor.criados).toBe(6 + 7 + 7);
    const antes = await prisma.chaveFormulario.findMany({ orderBy: { id: "asc" } });

    const segunda = await semearCatalogo.executar({ requestId: REQUEST_ID });
    expect(segunda.ok && segunda.valor.criados).toBe(0);
    expect(await prisma.conta.count()).toBe(6);
    expect(await prisma.oferta.count()).toBe(7);
    expect(await prisma.chaveFormulario.findMany({ orderBy: { id: "asc" } })).toEqual(antes);
    expect(antes.every((c) => c.estado === "INATIVA" && c.filaId === null)).toBe(true);

    // Auditado como "sistema", sem o valor das chaves.
    const auditoria = await prisma.registroAuditoria.findMany();
    expect(auditoria).toHaveLength(20);
    expect(auditoria.every((a) => a.atorId === "sistema")).toBe(true);
    const texto = JSON.stringify(auditoria);
    for (const c of antes) expect(texto).not.toContain(c.valor);
  });

  it("seed_concorrente_nao_duplica", async () => {
    const { semearCatalogo } = criarComposicaoCatalogo(prisma);
    const [a, b] = await Promise.all([
      semearCatalogo.executar({ requestId: REQUEST_ID }),
      semearCatalogo.executar({ requestId: REQUEST_ID }),
    ]);
    expect(a.ok && b.ok).toBe(true);
    expect(await prisma.conta.count()).toBe(6);
    expect(await prisma.chaveFormulario.count()).toBe(7);
  });

  it("ativar_chave_com_fila_ok_e_resolve_pelo_banco", async () => {
    const verificador = new VerificadorDeFilaEmMemoria();
    const comp = criarComposicaoCatalogo(prisma, {
      verificadorDeFila: verificador,
      relogio: new RelogioFixo(AGORA),
    });
    await comp.semearCatalogo.executar({ requestId: REQUEST_ID });
    const ceo = usuario("CEO");
    const renda = await prisma.chaveFormulario.findFirstOrThrow({ where: { jornada: "AFILIADO" } });
    const fila = novoId();

    const sem = await comp.casosDeUso.ativarChave.executar(ceo, { chaveId: renda.id as Id, requestId: REQUEST_ID });
    expect(!sem.ok && sem.erro.codigo).toBe("FILA_SEM_RESPONSAVEL");

    verificador.definirResponsavelAtivo(fila, true);
    await comp.casosDeUso.chaves.alterar(ceo, { id: renda.id as Id, filaId: fila, requestId: REQUEST_ID });
    const ativa = await comp.casosDeUso.ativarChave.executar(ceo, { chaveId: renda.id as Id, requestId: REQUEST_ID });
    expect(ativa.ok).toBe(true);

    const resolvida = await comp.resolverChave.executar(renda.valor);
    expect(resolvida.ok && resolvida.valor).toMatchObject({ jornada: "AFILIADO", filaId: fila, chaveId: renda.id });
    const outra = await prisma.chaveFormulario.findFirstOrThrow({ where: { jornada: "EMPRESA" } });
    const inativa = await comp.resolverChave.executar(outra.valor);
    expect(!inativa.ok && inativa.erro.codigo).toBe("CHAVE_INATIVA");
  });

  it("composicao_padrao_nao_ativa_nenhuma_chave", async () => {
    // Até a Tarefa C, o verificador real é o fechado: falha fechada.
    const comp = criarComposicaoCatalogo(prisma);
    await comp.semearCatalogo.executar({ requestId: REQUEST_ID });
    const ceo = usuario("CEO");
    const k = await prisma.chaveFormulario.findFirstOrThrow();
    await comp.casosDeUso.chaves.alterar(ceo, { id: k.id as Id, filaId: novoId(), requestId: REQUEST_ID });
    const r = await comp.casosDeUso.ativarChave.executar(ceo, { chaveId: k.id as Id, requestId: REQUEST_ID });
    expect(!r.ok && r.erro.codigo).toBe("FILA_SEM_RESPONSAVEL");
  });

  it("banco_recusa_conta_interna_com_portal_e_chave_ativa_sem_fila", async () => {
    await expect(
      prisma.conta.create({
        data: { id: novoId(), tipo: "INTERNA", nome: "Furo", nivelPortal: "1_AGREGADO", criadoEm: AGORA, atualizadoEm: AGORA },
      }),
    ).rejects.toThrow();
    await expect(
      prisma.conta.create({
        data: { id: novoId(), tipo: "PARCEIRO", nome: "Furo 2", nivelPortal: "9_TUDO", criadoEm: AGORA, atualizadoEm: AGORA },
      }),
    ).rejects.toThrow();

    const c = conta({ tipo: "INTERNA" });
    const o = oferta(c.id, { jornada: "EMPRESA" });
    const repo = new RepositorioCatalogoPrisma(prisma);
    const uow = new UnidadeDeTrabalhoPrisma(prisma);
    await uow.executar(async (tx) => {
      await repo.salvarConta(tx, c);
      await repo.salvarOferta(tx, o);
      return ok(null);
    });
    await expect(
      uow.executar(async (tx) => {
        await repo.salvarChave(tx, chave(o, { estado: "ATIVA", filaId: null, ativadaEm: AGORA }));
        return ok(null);
      }),
    ).rejects.toThrow();
    await expect(
      prisma.oferta.update({ where: { id: o.id }, data: { jornada: "AFILIADO", aquisicao: "ATIVA" } }),
    ).rejects.toThrow();
  });
});
