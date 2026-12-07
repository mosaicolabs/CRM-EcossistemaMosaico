import type { PrismaClient } from "@mosaico-crm/database";
import type { Id } from "@mosaico-crm/kernel";

/** Atribuição de mídia de uma entrada (recibo) do lead, para a ficha do CRM. */
export interface AtribuicaoDaEntrada {
  reciboId: Id;
  recebidoEm: Date;
  origem: string | null;
  utm: { source: string | null; medium: string | null; campaign: string | null; content: string | null; term: string | null };
  fbclid: string | null;
  gclid: string | null;
  landingId: Id | null;
}

/** Teto de entradas lidas por lead (um lead real tem poucas). */
const LIMITE = 100;

/** Uma linha da atribuição (com a data do recibo) para o contrato da porta. */
function paraAtribuicao(l: { reciboId: string; origem: string | null; utmSource: string | null; utmMedium: string | null; utmCampaign: string | null; utmContent: string | null; utmTerm: string | null; fbclid: string | null; gclid: string | null; landingId: string | null; recibo: { recebidoEm: Date } }): AtribuicaoDaEntrada {
  return {
    reciboId: l.reciboId as Id,
    recebidoEm: l.recibo.recebidoEm,
    origem: l.origem,
    utm: { source: l.utmSource, medium: l.utmMedium, campaign: l.utmCampaign, content: l.utmContent, term: l.utmTerm },
    fbclid: l.fbclid,
    gclid: l.gclid,
    landingId: (l.landingId as Id | null) ?? null,
  };
}

/**
 * Leitura das atribuições de um lead (schema `captacao`). O `atendimento` consome por uma porta
 * dele, ligada na raiz de composição: ele nunca lê as tabelas da captação. Só atribuição: os
 * `dados` do recibo não saem daqui.
 */
export class LeitorAtribuicoesPrisma {
  constructor(private readonly prisma: PrismaClient) {}

  async doLead(leadId: Id): Promise<AtribuicaoDaEntrada[]> {
    const linhas = await this.prisma.atribuicao.findMany({
      where: { leadId },
      include: { recibo: { select: { recebidoEm: true } } },
      orderBy: [{ recibo: { recebidoEm: "asc" } }, { reciboId: "asc" }],
      take: LIMITE,
    });
    return linhas.map(paraAtribuicao);
  }

  /** Atribuições de vários leads numa consulta só (`IN`), até `LIMITE` por lead. */
  async doLeads(leadIds: readonly Id[]): Promise<Map<Id, AtribuicaoDaEntrada[]>> {
    const saida = new Map<Id, AtribuicaoDaEntrada[]>();
    if (leadIds.length === 0) return saida;
    const linhas = await this.prisma.atribuicao.findMany({
      where: { leadId: { in: [...leadIds] } },
      include: { recibo: { select: { recebidoEm: true } } },
      orderBy: [{ recibo: { recebidoEm: "asc" } }, { reciboId: "asc" }],
      take: LIMITE * leadIds.length,
    });
    for (const linha of linhas) {
      const lista = saida.get(linha.leadId as Id) ?? [];
      if (lista.length < LIMITE) lista.push(paraAtribuicao(linha));
      saida.set(linha.leadId as Id, lista);
    }
    return saida;
  }
}
