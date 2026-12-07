import type { PrismaClient } from "@mosaico-crm/database";
import type { Id } from "@mosaico-crm/kernel";
import type { LandingLida, LeitorLandingsPortal } from "../casos-de-uso/portal.js";

interface LinhaLandingSql {
  landing_id: string;
  nome: string;
  subdominio: string | null;
}

/**
 * Landings da conta do portal, lidas SÓ pela visão `painel.landings_conta` (R6). O `contaId` é
 * parâmetro; a visão não tem dado pessoal.
 */
export class LeitorLandingsPortalPrisma implements LeitorLandingsPortal {
  constructor(private readonly prisma: PrismaClient) {}

  async landings(contaId: Id): Promise<LandingLida[]> {
    const linhas = await this.prisma.$queryRaw<LinhaLandingSql[]>`
      SELECT landing_id, nome, subdominio
      FROM painel.landings_conta
      WHERE conta_id = ${contaId}::uuid
      ORDER BY nome, landing_id`;
    return linhas.map((l) => ({ id: l.landing_id as Id, nome: l.nome, subdominio: l.subdominio }));
  }
}
