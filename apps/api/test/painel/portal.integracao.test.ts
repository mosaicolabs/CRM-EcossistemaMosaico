import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaClient } from "@mosaico-crm/database";
import type { Id } from "@mosaico-crm/kernel";
import { criarComposicaoPainel } from "../../src/composicao.js";
import {
  NOVEMBRO,
  PERIODO_NOVEMBRO,
  clienteDeTesteDoPortal,
  landingNoBanco,
  leadNoBanco,
  limparPortal,
  semearBasePortal,
  type BasePortal,
} from "../parceiros/semeadura-portal.js";

// Painel do portal (plano 006, Tarefa B) no PostgreSQL de teste: o escopo é SEMPRE a conta da
// sessão, só leads COMPRADOR_PARCEIRO entram, e as landings vêm da visão `painel.landings_conta`.

let prisma: PrismaClient;
let base: BasePortal;

beforeAll(() => {
  prisma = clienteDeTesteDoPortal();
});

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await limparPortal(prisma);
  base = await semearBasePortal(prisma);
  // Conta A: dois leads de comprador (um ganho) e um lead AFILIADO (jornada que não é do portal).
  await leadNoBanco(prisma, base, { contaId: base.contaA, etapaId: base.etapaGanho, criadoEm: NOVEMBRO(3), campanhaId: base.campanhaA, nichoId: base.nichoA });
  await leadNoBanco(prisma, base, { contaId: base.contaA, etapaId: base.etapaNovo, criadoEm: NOVEMBRO(4), campanhaId: base.campanhaA, nichoId: base.nichoA });
  await leadNoBanco(prisma, base, { jornada: "AFILIADO", contaId: base.contaA, etapaId: base.etapaNovo, criadoEm: NOVEMBRO(5) });
  // Conta B: um lead de comprador, em campanha própria.
  await leadNoBanco(prisma, base, { contaId: base.contaB, etapaId: base.etapaGanho, criadoEm: NOVEMBRO(6), campanhaId: base.campanhaB, nichoId: base.nichoB });
  await landingNoBanco(prisma, base.contaA, "Landing A EXEMPLO FICTÍCIO", "landing-a-exemplo");
  await landingNoBanco(prisma, base.contaB, "Landing B EXEMPLO FICTÍCIO", "landing-b-exemplo");
});

const painelDoPortal = () => criarComposicaoPainel(prisma).painelDoPortal;

describe("painel.portal (PostgreSQL)", () => {
  it("painel_portal_so_conta_e_comprador", async () => {
    const resultado = await painelDoPortal().resumo(base.contaA as Id, { ...PERIODO_NOVEMBRO });
    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    // Só os 2 leads de comprador de A: o AFILIADO e o lead de B ficam de fora.
    expect(resultado.valor.funil).toHaveLength(1);
    expect(resultado.valor.funil[0]!.atual).toMatchObject({ entradas: 2, ganhos: 1, novos: 1, conversao: 0.5 });
    expect(resultado.valor.funil[0]!.chave).toBeNull();

    // Campanha de B, pedida por quem é de A: o escopo da conta zera a consulta (nada de B aparece).
    const deB = await painelDoPortal().funil(base.contaA as Id, { ...PERIODO_NOVEMBRO, campanhaId: base.campanhaB as Id });
    expect(deB.ok).toBe(true);
    if (deB.ok) expect(deB.valor.linhas).toEqual([]);

    // Funil por campanha da conta A: uma linha, com a campanha dela.
    const porCampanha = await painelDoPortal().funil(base.contaA as Id, { ...PERIODO_NOVEMBRO });
    expect(porCampanha.ok).toBe(true);
    if (porCampanha.ok) {
      expect(porCampanha.valor.agrupamento).toBe("campanha");
      expect(porCampanha.valor.linhas.map((l) => l.chave)).toEqual([{ id: base.campanhaA, nome: "Campanha A EXEMPLO FICTÍCIO" }]);
    }
  });

  it("landings_so_da_conta", async () => {
    const resultado = await painelDoPortal().resumo(base.contaA as Id, { ...PERIODO_NOVEMBRO });
    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.valor.landings).toEqual([
      { id: expect.any(String), nome: "Landing A EXEMPLO FICTÍCIO", subdominio: "landing-a-exemplo", acessos: null },
    ]);
  });

  it("periodo_invalido_responde_validacao", async () => {
    const resultado = await painelDoPortal().resumo(base.contaA as Id, { inicio: "2026-11-30", fim: "2026-11-01" });
    expect(resultado).toMatchObject({ ok: false, erro: { codigo: "VALIDACAO" } });
  });
});
