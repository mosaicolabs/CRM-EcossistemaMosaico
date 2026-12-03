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
    return linhas.map((l) => ({
      reciboId: l.reciboId as Id,
      recebidoEm: l.recibo.recebidoEm,
      origem: l.origem,
      utm: { source: l.utmSource, medium: l.utmMedium, campaign: l.utmCampaign, content: l.utmContent, term: l.utmTerm },
      fbclid: l.fbclid,
      gclid: l.gclid,
      landingId: (l.landingId as Id | null) ?? null,
    }));
  }
}
