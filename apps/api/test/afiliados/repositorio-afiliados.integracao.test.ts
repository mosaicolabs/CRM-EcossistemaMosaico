/**
 * Repositório Prisma do módulo `afiliados` no PostgreSQL de teste (`crm_teste`): índice único por
 * lead, histórico gravado e critério desativado preservado nas marcações antigas. EXEMPLO
 * FICTÍCIO: nomes de teste, sem dado real.
 */
import { criarClientePrisma, type PrismaClient } from "@mosaico-crm/database";
import { novoId, ok } from "@mosaico-crm/kernel";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { OutboxPrisma } from "../../src/infra/outbox/outbox-prisma.js";
import { ContasDeParceiroEmMemoria } from "../../src/modules/afiliados/testes/index.js";
import { UnidadeDeTrabalhoPrisma } from "../../src/infra/banco/unidade-de-trabalho-prisma.js";
import { AuditoriaPrisma } from "../../src/modules/acesso/index.js";
import {
  Avaliacao,
  AutorizacaoAfiliadosPorAcesso,
  ConflitoDeUnicidade,
  Criterios,
  LeitorDeAfiliadoPorAtendimento,
  RepositorioAfiliadosPrisma,
  SemearCriterios,
  type DependenciasAfiliados,
  SistemaComercialManual,
} from "../../src/modules/afiliados/index.js";
import { LeitorDeLeads } from "../../src/modules/atendimento/index.js";
import { criarMundoAtendimento } from "../atendimento/mundo.js";
import { urlDoBancoDeTeste } from "../integracao/ajudantes.js";

const REQUEST_ID = "req-afiliados-integracao-1";
let prisma: PrismaClient;

beforeAll(() => {
  prisma = criarClientePrisma(urlDoBancoDeTeste());
});

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await prisma.$executeRaw`TRUNCATE TABLE afiliados.marcacao_criterio, afiliados.transicao_avaliacao, afiliados.avaliacao, afiliados.criterio, auditoria.registro_auditoria CASCADE`;
});

/** Módulo com o repositório Prisma real; a leitura do lead vem do mundo em memória do atendimento. */
function montar() {
  const m = criarMundoAtendimento();
  const relogio = m.acesso.relogio;
  const deps: DependenciasAfiliados = {
    uow: new UnidadeDeTrabalhoPrisma(prisma),
    repo: new RepositorioAfiliadosPrisma(prisma),
    auditoria: new AuditoriaPrisma(relogio),
    autorizacao: new AutorizacaoAfiliadosPorAcesso(),
    leitor: new LeitorDeAfiliadoPorAtendimento(new LeitorDeLeads(m.deps)),
    outbox: new OutboxPrisma(),
    sistemaComercial: new SistemaComercialManual(),
    contas: new ContasDeParceiroEmMemoria(),
    relogio,
  };
  return { m, deps, criterios: new Criterios(deps), avaliacao: new Avaliacao(deps) };
}

describe("repositorio-afiliados (PostgreSQL de teste)", () => {
  it("avaliacao_unica_por_lead_no_banco", async () => {
    const { m, deps, avaliacao } = montar();
    const gestor = await m.acesso.semear({ perfil: "GESTOR_AFILIADOS" });
    const lead = await m.novoLeadDeTeste({ jornada: "AFILIADO" });

    const primeira = await avaliacao.abrir(gestor, lead.id, REQUEST_ID);
    if (!primeira.ok) throw new Error(primeira.erro.mensagem);

    // Uma segunda linha para o mesmo lead é recusada pelo índice único do banco.
    const agora = new Date("2026-12-03T12:00:00.000Z");
    const duplicada = deps.uow.executar(async (tx) => {
      await deps.repo.inserirAvaliacao(tx, {
        id: novoId(),
        leadId: lead.id,
        estado: "EM_AVALIACAO",
        criadoEm: agora,
        atualizadoEm: agora,
      });
      return ok(null);
    });
    await expect(duplicada).rejects.toBeInstanceOf(ConflitoDeUnicidade);

    const linhas = await prisma.$queryRaw<{ n: bigint }[]>`SELECT COUNT(*)::bigint AS n FROM afiliados.avaliacao WHERE "leadId" = ${lead.id}::uuid`;
    expect(Number(linhas[0]?.n)).toBe(1);
  });

  it("abrir_em_corrida_devolve_a_mesma_avaliacao", async () => {
    const { m, avaliacao } = montar();
    const gestor = await m.acesso.semear({ perfil: "GESTOR_AFILIADOS" });
    const lead = await m.novoLeadDeTeste({ jornada: "AFILIADO" });

    const [a, b] = await Promise.all([avaliacao.abrir(gestor, lead.id, REQUEST_ID), avaliacao.abrir(gestor, lead.id, REQUEST_ID)]);
    if (!a.ok || !b.ok) throw new Error("falhou ao abrir em corrida");
    expect(b.valor.id).toBe(a.valor.id);
    expect(b.valor.historico).toHaveLength(1);

    const linhas = await prisma.$queryRaw<{ n: bigint }[]>`SELECT COUNT(*)::bigint AS n FROM afiliados.avaliacao`;
    expect(Number(linhas[0]?.n)).toBe(1);
  });

  it("transicoes_gravadas_no_historico", async () => {
    const { m, deps, avaliacao } = montar();
    const gestor = await m.acesso.semear({ perfil: "GESTOR_AFILIADOS" });
    const lead = await m.novoLeadDeTeste({ jornada: "AFILIADO" });
    const aberta = await avaliacao.abrir(gestor, lead.id, REQUEST_ID);
    if (!aberta.ok) throw new Error(aberta.erro.mensagem);

    // Simula uma decisão (a decisão real é de tarefa posterior): troca o estado e grava a transição.
    const depois = new Date("2026-12-03T13:00:00.000Z");
    await deps.uow.executar(async (tx) => {
      await deps.repo.atualizarAvaliacao(tx, { ...aberta.valor, estado: "RECUSADO", atualizadoEm: depois });
      await deps.repo.registrarTransicao(tx, {
        id: novoId(),
        avaliacaoId: aberta.valor.id,
        de: "EM_AVALIACAO",
        para: "RECUSADO",
        atorId: gestor.id,
        ocorridoEm: depois,
      });
      return ok(null);
    });

    const historico = await deps.repo.listarTransicoes(aberta.valor.id);
    expect(historico.map((t) => [t.de, t.para])).toEqual([
      [null, "EM_AVALIACAO"],
      ["EM_AVALIACAO", "RECUSADO"],
    ]);
    expect(historico.every((t) => t.atorId === gestor.id)).toBe(true);
  });

  it("critério_inativo_preservado_nas_marcacoes_antigas", async () => {
    const { m, criterios, avaliacao } = montar();
    const ceo = await m.acesso.semear({ perfil: "CEO" });
    const criterio = await criterios.salvar(ceo, { nome: "Critério de teste", requestId: REQUEST_ID });
    if (!criterio.ok) throw new Error(criterio.erro.mensagem);
    const lead = await m.novoLeadDeTeste({ jornada: "AFILIADO" });
    await avaliacao.abrir(ceo, lead.id, REQUEST_ID);
    const marcada = await avaliacao.marcar(lead.id, criterio.valor.id, "ATENDE", ceo, "Anotação de teste");
    expect(marcada.ok).toBe(true);

    const desligado = await criterios.desativar(ceo, criterio.valor.id, REQUEST_ID);
    expect(desligado).toMatchObject({ ok: true, valor: { ativo: false } });

    const lido = await avaliacao.obter(ceo, lead.id);
    if (!lido.ok || !lido.valor) throw new Error("setup");
    expect(lido.valor.marcacoes).toEqual([
      expect.objectContaining({ criterioId: criterio.valor.id, criterioAtivo: false, valor: "ATENDE", observacao: "Anotação de teste" }),
    ]);
  });

  it("nenhum_campo_cpf_na_fase_2", async () => {
    const colunas = await prisma.$queryRaw<{ coluna: string }[]>`
      SELECT column_name AS coluna FROM information_schema.columns WHERE table_schema = 'afiliados'`;
    expect(colunas.length).toBeGreaterThan(0);
    expect(colunas.filter((c) => /cpf/i.test(c.coluna))).toEqual([]);
  });

  it("seed_criterios_nao_duplica_em_corrida", async () => {
    const { deps } = montar();
    const semear = new SemearCriterios(deps);
    const [a, b] = await Promise.all([semear.executar(), semear.executar()]);
    expect(a.ok && b.ok).toBe(true);
    const total = await prisma.$queryRaw<{ n: bigint }[]>`SELECT COUNT(*)::bigint AS n FROM afiliados.criterio`;
    expect(Number(total[0]?.n)).toBe(3);
  });

  it("sem_fk_para_outros_schemas", async () => {
    const fks = await prisma.$queryRaw<{ alvo: string }[]>`
      SELECT ccu.table_schema || '.' || ccu.table_name AS alvo
      FROM information_schema.table_constraints tc
      JOIN information_schema.constraint_column_usage ccu ON ccu.constraint_name = tc.constraint_name
      WHERE tc.table_schema = 'afiliados' AND tc.constraint_type = 'FOREIGN KEY'`;
    expect(fks.every((f) => f.alvo.startsWith("afiliados."))).toBe(true);
  });
});
