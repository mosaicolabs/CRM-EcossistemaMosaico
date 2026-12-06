import { Prisma, type PrismaClient } from "@mosaico-crm/database";
import type { Id, Transacao } from "@mosaico-crm/kernel";
import { obterTx } from "../../../infra/banco/unidade-de-trabalho-prisma.js";
import type { RepositorioEntradas } from "../casos-de-uso/portas-entradas.js";
import type { ContatoDoLead, DetalhesDoLead, ItemHistorico } from "../dominio/entrada.js";
import type { Jornada } from "../dominio/tipos.js";

type Cliente = Prisma.TransactionClient;

/** Condição "mesmo telefone OU mesmo e-mail" (só os valores presentes). */
function mesmoContato(contato: ContatoDoLead): Prisma.ContatoLeadWhereInput[] {
  const ou: Prisma.ContatoLeadWhereInput[] = [];
  if (contato.telefone !== null) ou.push({ telefone: contato.telefone });
  if (contato.email !== null) ou.push({ email: contato.email });
  return ou;
}

/** Entradas pela captação no schema `atendimento` (contato_lead, lead_*, historico_lead, possivel_mesmo_contato). */
export class RepositorioEntradasPrisma implements RepositorioEntradas {
  constructor(private readonly prisma: PrismaClient) {}

  private cliente(tx?: Transacao): Cliente | PrismaClient {
    return tx ? obterTx(tx) : this.prisma;
  }

  async travarContato(tx: Transacao, contato: ContatoDoLead): Promise<void> {
    const c = obterTx(tx);
    // Ordem fixa (telefone antes de e-mail, depois ordenado) evita deadlock entre envios cruzados.
    const chaves = [
      ...(contato.telefone !== null ? [`atendimento.contato.tel:${contato.telefone}`] : []),
      ...(contato.email !== null ? [`atendimento.contato.email:${contato.email}`] : []),
    ].sort();
    for (const chave of chaves) {
      await c.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${chave}, 0))`;
    }
  }

  async leadDoContato(tx: Transacao, jornada: Jornada, contaId: Id, contato: ContatoDoLead): Promise<Id | null> {
    const ou = mesmoContato(contato);
    if (ou.length === 0) return null;
    const linha = await obterTx(tx).contatoLead.findFirst({
      where: { jornada, contaId, OR: ou },
      orderBy: { lead: { criadoEm: "asc" } },
      select: { leadId: true },
    });
    return (linha?.leadId as Id | undefined) ?? null;
  }

  async outrosLeadsDoContato(tx: Transacao, contato: ContatoDoLead, excetoLeadId: Id): Promise<Id[]> {
    const ou = mesmoContato(contato);
    if (ou.length === 0) return [];
    const linhas = await obterTx(tx).contatoLead.findMany({
      where: { leadId: { not: excetoLeadId }, OR: ou },
      select: { leadId: true },
      orderBy: { leadId: "asc" },
      take: 50,
    });
    return linhas.map((l) => l.leadId as Id);
  }

  async salvarEntrada(
    tx: Transacao,
    lead: { id: Id; jornada: Jornada; contaId: Id },
    contato: ContatoDoLead,
    detalhes: DetalhesDoLead,
  ): Promise<void> {
    const c = obterTx(tx);
    await c.contatoLead.create({
      data: { leadId: lead.id, jornada: lead.jornada, contaId: lead.contaId, telefone: contato.telefone, email: contato.email },
    });
    if (detalhes.jornada === "AFILIADO") {
      await c.leadAfiliado.update({
        where: { leadId: lead.id },
        data: {
          nome: detalhes.nome,
          cidade: detalhes.cidade,
          uf: detalhes.uf,
          vendas: detalhes.vendas,
          segmentos: detalhes.segmentos,
          frente: detalhes.frente,
          pagamento: detalhes.pagamento,
          comoConheceu: detalhes.comoConheceu,
          indicacao: detalhes.indicacao,
          interesseProduto: detalhes.interesse?.produto ?? null,
          interesseOrigem: detalhes.interesse?.origem ?? null,
          interesseEm: detalhes.interesse?.em ?? null,
        },
      });
    } else if (detalhes.jornada === "EMPRESA") {
      await c.leadEmpresa.update({
        where: { leadId: lead.id },
        data: { nome: detalhes.nome, empresa: detalhes.empresa, servico: detalhes.servico, objetivo: detalhes.objetivo },
      });
    } else {
      await c.leadComprador.update({
        where: { leadId: lead.id },
        data: { nome: detalhes.nome, respostas: detalhes.respostas ?? Prisma.DbNull },
      });
    }
  }

  async vincularMesmoContato(tx: Transacao, leadId: Id, outroLeadId: Id, em: Date): Promise<void> {
    await obterTx(tx).possivelMesmoContato.createMany({
      data: [
        { leadId, outroLeadId, criadoEm: em },
        { leadId: outroLeadId, outroLeadId: leadId, criadoEm: em },
      ],
      skipDuplicates: true,
    });
  }

  async registrarHistorico(tx: Transacao, item: ItemHistorico): Promise<void> {
    await obterTx(tx).historicoLead.create({ data: { ...item } });
  }

  async historicoDoLead(leadId: Id, tx?: Transacao): Promise<ItemHistorico[]> {
    const linhas = await this.cliente(tx).historicoLead.findMany({
      where: { leadId },
      orderBy: [{ ocorridoEm: "asc" }, { id: "asc" }],
    });
    return linhas.map((l) => ({
      id: l.id as Id,
      leadId: l.leadId as Id,
      tipo: l.tipo,
      referenciaId: l.referenciaId as Id,
      ocorridoEm: l.ocorridoEm,
    }));
  }

  async possiveisMesmoContato(leadId: Id, tx?: Transacao): Promise<Id[]> {
    const linhas = await this.cliente(tx).possivelMesmoContato.findMany({
      where: { leadId },
      orderBy: { criadoEm: "asc" },
      select: { outroLeadId: true },
    });
    return linhas.map((l) => l.outroLeadId as Id);
  }
}
