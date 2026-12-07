import { criarClientePrisma, type PrismaClient } from "@mosaico-crm/database";
import { novoId, type Id } from "@mosaico-crm/kernel";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Empresas, LeitorEmpresasPrisma, type AtorPainel } from "../../src/modules/painel/index.js";
import { urlDoBancoDeTeste } from "../integracao/ajudantes.js";

/** Empresas contra o PostgreSQL real (visão `painel.resumo_conta`). Dados fixos, EXEMPLO FICTÍCIO. */
let prisma: PrismaClient;

beforeAll(() => {
  prisma = criarClientePrisma(urlDoBancoDeTeste());
});

afterAll(async () => {
  await prisma.$disconnect();
});

async function limpar(): Promise<void> {
  await prisma.$executeRaw`TRUNCATE TABLE atendimento.nota_lead, atendimento.movimento_lead, atendimento.historico_lead, atendimento.possivel_mesmo_contato, atendimento.contato_lead, atendimento.tarefa, atendimento.rodizio_fila, atendimento.lead_afiliado, atendimento.lead_empresa, atendimento.lead_comprador, atendimento.lead, atendimento.etapa, atendimento.funil, atendimento.fila_membro, atendimento.fila_conta, atendimento.fila, atendimento.atendente, catalogo.landing, catalogo.chave_formulario, catalogo.nicho, catalogo.campanha, catalogo.oferta, catalogo.conta, acesso.usuario_conta, acesso.usuario, infra.outbox_evento CASCADE`;
}

const t = new Date("2026-10-01T12:00:00.000Z");
const ids = {
  contaA: novoId(),
  contaB: novoId(),
  funil: novoId(),
  novo: novoId(),
  ganho: novoId(),
  oferta: novoId(),
};

async function semear(): Promise<void> {
  await prisma.$executeRaw`INSERT INTO catalogo.conta (id, tipo, nome, "codigoFrente", "criadoEm", "atualizadoEm")
    VALUES (${ids.contaA}::uuid, 'PARCEIRO', 'Empresa A EXEMPLO FICTÍCIO', 'radio', ${t}, ${t})`;
  await prisma.$executeRaw`INSERT INTO catalogo.conta (id, tipo, nome, "criadoEm", "atualizadoEm")
    VALUES (${ids.contaB}::uuid, 'PARCEIRO', 'Empresa B EXEMPLO FICTÍCIO', ${t}, ${t})`;
  await prisma.$executeRaw`INSERT INTO catalogo.oferta (id, "contaId", nome, jornada, "criadoEm", "atualizadoEm")
    VALUES (${ids.oferta}::uuid, ${ids.contaA}::uuid, 'Oferta A EXEMPLO FICTÍCIO', 'COMPRADOR_PARCEIRO', ${t}, ${t})`;
  await prisma.$executeRaw`INSERT INTO atendimento.funil (id, nome, escopo, "criadoEm", "atualizadoEm")
    VALUES (${ids.funil}::uuid, 'Padrão', 'PADRAO', ${t}, ${t})`;
  await prisma.$executeRaw`INSERT INTO atendimento.etapa (id, "funilId", nome, "categoriaBase", ordem, "criadoEm", "atualizadoEm")
    VALUES (${ids.novo}::uuid, ${ids.funil}::uuid, 'Novo', 'NOVO'::"atendimento"."CategoriaBaseEtapa", 0, ${t}, ${t})`;
  await prisma.$executeRaw`INSERT INTO atendimento.etapa (id, "funilId", nome, "categoriaBase", ordem, "criadoEm", "atualizadoEm")
    VALUES (${ids.ganho}::uuid, ${ids.funil}::uuid, 'Ganho', 'GANHO'::"atendimento"."CategoriaBaseEtapa", 1, ${t}, ${t})`;
  // Dois compradores abertos da conta A, um ganho (fora dos abertos) e um da conta B.
  for (const [contaId, etapaId] of [
    [ids.contaA, ids.novo],
    [ids.contaA, ids.novo],
    [ids.contaA, ids.ganho],
    [ids.contaB, ids.novo],
  ] as const) {
    await prisma.$executeRaw`INSERT INTO atendimento.lead (id, jornada, "contaId", "ofertaId", "funilId", "etapaId", "criadoEm", "atualizadoEm")
      VALUES (${novoId()}::uuid, 'COMPRADOR_PARCEIRO'::"atendimento"."JornadaAtendimento", ${contaId}::uuid, ${ids.oferta}::uuid,
              ${ids.funil}::uuid, ${etapaId}::uuid, ${t}, ${t})`;
  }
}

const ator = (p: Partial<AtorPainel> & Pick<AtorPainel, "perfil">): AtorPainel => ({
  id: novoId(),
  estado: "ATIVO",
  contasNaCarteira: [],
  podeVerPainel: true,
  ...p,
});

const empresas = () => new Empresas({ leitor: new LeitorEmpresasPrisma(prisma) });

beforeEach(async () => {
  await limpar();
  await semear();
});

describe("empresas no PostgreSQL (plano 004, Tarefa H)", () => {
  it("resumo_respeita_carteira_do_gestor_parceiro", async () => {
    const gestor = ator({ perfil: "GESTOR_PARCEIRO", contasNaCarteira: [ids.contaA] });
    const lista = await empresas().listar(gestor);
    expect(lista.ok).toBe(true);
    if (!lista.ok) return;
    expect(lista.valor.itens.map((i) => i.contaId)).toEqual([ids.contaA]);
    // Contagem só das jornadas dele; a conta A tem 2 compradores abertos (o ganho não entra).
    expect(lista.valor.itens[0]?.abertosPorJornada).toEqual({ COMPRADOR_PARCEIRO: 2 });

    const fora = await empresas().obter(gestor, ids.contaB as Id);
    expect(fora).toEqual({ ok: false, erro: expect.objectContaining({ codigo: "NAO_ENCONTRADO" }) });

    const semCarteira = await empresas().listar(ator({ perfil: "GESTOR_PARCEIRO", contasNaCarteira: [] }));
    expect(semCarteira.ok).toBe(false);
  });

  it("afiliados_so_para_ceo_e_gestor_afiliados", async () => {
    // Afiliados interessados da conta A: uma frente "radio" e um "Quero indicar" radio (contados uma vez cada).
    const etapa = ids.novo;
    const afiliado = async (frente: string | null, interesse: string | null) => {
      const leadId = novoId();
      await prisma.$executeRaw`INSERT INTO atendimento.lead (id, jornada, "contaId", "ofertaId", "funilId", "etapaId", "criadoEm", "atualizadoEm")
        VALUES (${leadId}::uuid, 'AFILIADO'::"atendimento"."JornadaAtendimento", ${ids.contaA}::uuid, ${ids.oferta}::uuid, ${ids.funil}::uuid, ${etapa}::uuid, ${t}, ${t})`;
      await prisma.$executeRaw`INSERT INTO atendimento.lead_afiliado ("leadId", jornada, frente, "interesseProduto", "interesseEm")
        VALUES (${leadId}::uuid, 'AFILIADO'::"atendimento"."JornadaAtendimento", ${frente}, ${interesse}, ${interesse ? t : null})`;
    };
    await afiliado("radio", null);
    await afiliado("sem-preferencia", "radio");
    await afiliado("free", null);

    const ceo = await empresas().listar(ator({ perfil: "CEO" }));
    expect(ceo.ok && ceo.valor.itens.find((i) => i.contaId === ids.contaA)?.afiliadosInteressados).toBe(2);
    const afiliados = await empresas().listar(ator({ perfil: "GESTOR_AFILIADOS" }));
    // Três afiliados abertos na conta A (a etapa NOVO); a aba só mostra a jornada AFILIADO.
    expect(afiliados.ok && afiliados.valor.itens[0]?.abertosPorJornada).toEqual({ AFILIADO: 3 });
    const parceiro = await empresas().listar(ator({ perfil: "GESTOR_PARCEIRO", contasNaCarteira: [ids.contaA] }));
    expect(parceiro.ok && "afiliadosInteressados" in parceiro.valor.itens[0]!).toBe(false);
    const atendente = await empresas().listar(ator({ perfil: "ATENDENTE" }));
    expect(atendente).toEqual({ ok: false, erro: expect.objectContaining({ codigo: "SEM_PERMISSAO" }) });
  });

  it("visao_sem_dado_pessoal", async () => {
    const colunas = await prisma.$queryRaw<{ column_name: string }[]>`
      SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'painel' AND table_name = 'resumo_conta' ORDER BY ordinal_position`;
    const nomes = colunas.map((c) => c.column_name);
    expect(nomes).toEqual([
      "conta_id",
      "conta_nome",
      "tipo",
      "codigo_frente",
      "nivel_portal",
      "ofertas",
      "campanhas",
      "chaves_ativas",
      "abertos_afiliado",
      "abertos_empresa",
      "abertos_comprador",
      "afiliados_interessados",
    ]);
    // Nenhuma coluna de pessoa (nome, contato, documento, texto livre de lead).
    expect(nomes.filter((n) => /telefone|email|cpf|cnpj|whatsapp|nome_(lead|afiliado|comprador)|observ|nota|mensagem|endereco|cep/.test(n))).toEqual([]);
  });

  it("codigo_frente_unico", async () => {
    // O banco garante a unicidade da frente (a aplicação também confere antes de gravar).
    await expect(
      prisma.$executeRaw`INSERT INTO catalogo.conta (id, tipo, nome, "codigoFrente", "criadoEm", "atualizadoEm")
        VALUES (${novoId()}::uuid, 'PARCEIRO', 'Empresa C EXEMPLO FICTÍCIO', 'radio', ${t}, ${t})`,
    ).rejects.toThrow();
    // Fora da lista fechada, o CHECK recusa.
    await expect(
      prisma.$executeRaw`INSERT INTO catalogo.conta (id, tipo, nome, "codigoFrente", "criadoEm", "atualizadoEm")
        VALUES (${novoId()}::uuid, 'PARCEIRO', 'Empresa D EXEMPLO FICTÍCIO', 'outra', ${t}, ${t})`,
    ).rejects.toThrow();
    // Mais de uma conta sem frente é normal (nulos não colidem).
    await expect(
      prisma.$executeRaw`INSERT INTO catalogo.conta (id, tipo, nome, "criadoEm", "atualizadoEm")
        VALUES (${novoId()}::uuid, 'PARCEIRO', 'Empresa E EXEMPLO FICTÍCIO', ${t}, ${t})`,
    ).resolves.toBeGreaterThan(0);
  });
});
