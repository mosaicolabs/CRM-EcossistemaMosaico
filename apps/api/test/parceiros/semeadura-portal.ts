import { criarClientePrisma, type PrismaClient } from "@mosaico-crm/database";
import { novoId, type Id } from "@mosaico-crm/kernel";
import { urlDoBancoDeTeste } from "../integracao/ajudantes.js";

// Semeadura dos testes de integração do portal (PostgreSQL de teste). Dados EXEMPLO FICTÍCIO: nenhum
// nome, telefone, e-mail ou conta real. Telefones fictícios `5511900000NNN` (só dígitos, como o banco exige) e e-mails `@example.com`.

export function clienteDeTesteDoPortal(): PrismaClient {
  return criarClientePrisma(urlDoBancoDeTeste());
}

export async function limparPortal(prisma: PrismaClient): Promise<void> {
  await prisma.$executeRaw`TRUNCATE TABLE vendas.venda, atendimento.nota_lead, atendimento.movimento_lead, atendimento.historico_lead, atendimento.possivel_mesmo_contato, atendimento.contato_lead, atendimento.tarefa, atendimento.rodizio_fila, atendimento.lead_afiliado, atendimento.lead_empresa, atendimento.lead_comprador, atendimento.lead, atendimento.etapa, atendimento.funil, atendimento.fila_membro, atendimento.fila_conta, atendimento.fila, atendimento.atendente, catalogo.landing, catalogo.chave_formulario, catalogo.nicho, catalogo.campanha, catalogo.oferta, catalogo.conta, acesso.usuario_conta, acesso.usuario, infra.outbox_evento CASCADE`;
}

export interface BasePortal {
  /** Parceiro A (nível 2), parceiro B (nível 3) e parceiro C (nível 1). */
  contaA: Id;
  contaB: Id;
  contaC: Id;
  /** Quem registrou a entrega (a Tarefa C grava; aqui é só o usuário que o CHECK exige). */
  usuarioCeo: Id;
  funil: Id;
  etapaNovo: Id;
  etapaAndamento: Id;
  etapaGanho: Id;
  campanhaA: Id;
  nichoA: Id;
  campanhaB: Id;
  nichoB: Id;
}

const T = new Date("2026-10-01T12:00:00.000Z");

/** Contas, funil padrão com as quatro categorias, campanhas, nichos e um usuário CEO (entrega). */
export async function semearBasePortal(prisma: PrismaClient): Promise<BasePortal> {
  const base: BasePortal = {
    contaA: novoId(),
    contaB: novoId(),
    contaC: novoId(),
    usuarioCeo: novoId(),
    funil: novoId(),
    etapaNovo: novoId(),
    etapaAndamento: novoId(),
    etapaGanho: novoId(),
    campanhaA: novoId(),
    nichoA: novoId(),
    campanhaB: novoId(),
    nichoB: novoId(),
  };
  const ofertaA = novoId();
  const ofertaB = novoId();
  await prisma.$executeRaw`INSERT INTO acesso.usuario (id, email, nome, perfil, estado, "criadoEm", "atualizadoEm")
    VALUES (${base.usuarioCeo}::uuid, 'ceo@exemplo.test', 'CEO Exemplo', 'CEO', 'ATIVO', ${T}, ${T})`;
  for (const [id, nome, nivel] of [
    [base.contaA, "Parceiro A EXEMPLO FICTÍCIO", "2_LISTA"],
    [base.contaB, "Parceiro B EXEMPLO FICTÍCIO", "3_STATUS"],
    [base.contaC, "Parceiro C EXEMPLO FICTÍCIO", "1_AGREGADO"],
  ] as const) {
    await prisma.$executeRaw`INSERT INTO catalogo.conta (id, tipo, nome, "nivelPortal", "criadoEm", "atualizadoEm")
      VALUES (${id}::uuid, 'PARCEIRO', ${nome}, ${nivel}, ${T}, ${T})`;
  }
  for (const [id, contaId, nome] of [
    [ofertaA, base.contaA, "Oferta A EXEMPLO FICTÍCIO"],
    [ofertaB, base.contaB, "Oferta B EXEMPLO FICTÍCIO"],
  ] as const) {
    await prisma.$executeRaw`INSERT INTO catalogo.oferta (id, "contaId", nome, jornada, "criadoEm", "atualizadoEm")
      VALUES (${id}::uuid, ${contaId}::uuid, ${nome}, 'COMPRADOR_PARCEIRO'::"catalogo"."JornadaCatalogo", ${T}, ${T})`;
  }
  for (const [id, contaId, ofertaId, nome] of [
    [base.campanhaA, base.contaA, ofertaA, "Campanha A EXEMPLO FICTÍCIO"],
    [base.campanhaB, base.contaB, ofertaB, "Campanha B EXEMPLO FICTÍCIO"],
  ] as const) {
    await prisma.$executeRaw`INSERT INTO catalogo.campanha (id, "contaId", "ofertaId", nome, "criadoEm", "atualizadoEm")
      VALUES (${id}::uuid, ${contaId}::uuid, ${ofertaId}::uuid, ${nome}, ${T}, ${T})`;
  }
  for (const [id, campanhaId, nome] of [
    [base.nichoA, base.campanhaA, "Nicho A EXEMPLO FICTÍCIO"],
    [base.nichoB, base.campanhaB, "Nicho B EXEMPLO FICTÍCIO"],
  ] as const) {
    await prisma.$executeRaw`INSERT INTO catalogo.nicho (id, "campanhaId", nome, "criadoEm", "atualizadoEm")
      VALUES (${id}::uuid, ${campanhaId}::uuid, ${nome}, ${T}, ${T})`;
  }
  await prisma.$executeRaw`INSERT INTO atendimento.funil (id, nome, escopo, "criadoEm", "atualizadoEm")
    VALUES (${base.funil}::uuid, 'Padrão EXEMPLO FICTÍCIO', 'PADRAO', ${T}, ${T})`;
  for (const [id, nome, categoria, ordem] of [
    [base.etapaNovo, "Novo", "NOVO", 0],
    [base.etapaAndamento, "Em contato", "EM_ANDAMENTO", 1],
    [base.etapaGanho, "Ganho", "GANHO", 2],
  ] as const) {
    await prisma.$executeRaw`INSERT INTO atendimento.etapa (id, "funilId", nome, "categoriaBase", ordem, "criadoEm", "atualizadoEm")
      VALUES (${id}::uuid, ${base.funil}::uuid, ${nome}, ${categoria}::"atendimento"."CategoriaBaseEtapa", ${ordem}, ${T}, ${T})`;
  }
  return base;
}

export interface LeadDoPortal {
  jornada?: "AFILIADO" | "EMPRESA" | "COMPRADOR_PARCEIRO";
  contaId: Id;
  etapaId: Id;
  criadoEm: Date;
  campanhaId?: Id | null;
  nichoId?: Id | null;
  /** Quando preenchido, o lead está entregue (a entrega real é da Tarefa C). */
  entregueEm?: Date | null;
  entreguePorId?: Id | null;
  nome?: string | null;
  telefone?: string | null;
  email?: string | null;
  respostas?: unknown;
}

/** Lead de COMPRADOR_PARCEIRO (ou outra jornada, para provar o filtro), com contato e formulário. */
export async function leadNoBanco(prisma: PrismaClient, base: BasePortal, d: LeadDoPortal): Promise<Id> {
  const id = novoId();
  const jornada = d.jornada ?? "COMPRADOR_PARCEIRO";
  await prisma.$executeRaw`INSERT INTO atendimento.lead (id, jornada, "contaId", "ofertaId", "funilId", "etapaId", "campanhaId", "nichoId",
      "entregueEm", "entreguePorId", "criadoEm", "atualizadoEm")
    VALUES (${id}::uuid, ${jornada}::"atendimento"."JornadaAtendimento", ${d.contaId}::uuid, ${novoId()}::uuid, ${base.funil}::uuid,
      ${d.etapaId}::uuid, ${d.campanhaId ?? null}::uuid, ${d.nichoId ?? null}::uuid,
      ${d.entregueEm ?? null}::timestamptz, ${d.entreguePorId ?? null}::uuid, ${d.criadoEm}, ${d.criadoEm})`;
  if (jornada === "COMPRADOR_PARCEIRO") {
    await prisma.$executeRaw`INSERT INTO atendimento.lead_comprador ("leadId", jornada, nome, respostas)
      VALUES (${id}::uuid, 'COMPRADOR_PARCEIRO', ${d.nome ?? null}, ${d.respostas === undefined ? null : JSON.stringify(d.respostas)}::jsonb)`;
    // CHECK do banco: ao menos um contato, e telefone só com dígitos (10 a 15) — formato normalizado.
    if (d.telefone || d.email) {
      await prisma.$executeRaw`INSERT INTO atendimento.contato_lead ("leadId", jornada, "contaId", telefone, email)
        VALUES (${id}::uuid, 'COMPRADOR_PARCEIRO', ${d.contaId}::uuid, ${d.telefone ?? null}, ${d.email ?? null})`;
    }
  }
  return id;
}

/** Landing da conta (sem acessos: a Fase 5 acrescenta). */
export async function landingNoBanco(prisma: PrismaClient, contaId: Id, nome: string, subdominio: string | null): Promise<void> {
  await prisma.$executeRaw`INSERT INTO catalogo.landing (id, "contaId", nome, subdominio, "criadoEm", "atualizadoEm")
    VALUES (${novoId()}::uuid, ${contaId}::uuid, ${nome}, ${subdominio}, ${T}, ${T})`;
}

export const NOVEMBRO = (dia: number) => new Date(Date.UTC(2026, 10, dia, 15));
export const PERIODO_NOVEMBRO = { inicio: "2026-11-01", fim: "2026-11-30" };
