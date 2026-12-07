import type { PrismaClient } from "@mosaico-crm/database";
import type { Id } from "@mosaico-crm/kernel";
import type { AvisoPortal, TipoAvisoPortal } from "../dominio/aviso-portal.js";
import type { PaginaDeAvisosPortal, RepositorioAvisosPortal } from "../casos-de-uso/portas-parceiro.js";

interface LinhaAvisoPortal {
  id: string;
  contaPortalId: string;
  tipo: TipoAvisoPortal;
  leadId: string;
  eventoId: string;
  criadoEm: Date;
  lidoEm: Date | null;
}

const paraAviso = (l: LinhaAvisoPortal): AvisoPortal => ({
  id: l.id as Id,
  contaPortalId: l.contaPortalId as Id,
  tipo: l.tipo,
  leadId: l.leadId as Id,
  eventoId: l.eventoId as Id,
  criadoEm: l.criadoEm,
  lidoEm: l.lidoEm,
});

/** Avisos no portal, no schema `notificacoes`. Toda leitura e escrita é filtrada pela conta de portal. */
export class RepositorioAvisosPortalPrisma implements RepositorioAvisosPortal {
  constructor(private readonly prisma: PrismaClient) {}

  async gravar(avisos: readonly AvisoPortal[]): Promise<void> {
    if (avisos.length === 0) return;
    await this.prisma.avisoPortal.createMany({ data: avisos.map((a) => ({ ...a })), skipDuplicates: true });
  }

  async listar(
    contaPortalId: Id,
    opcoes: { limite: number; deslocamento: number; soNaoLidos: boolean },
  ): Promise<PaginaDeAvisosPortal> {
    const where = { contaPortalId, ...(opcoes.soNaoLidos ? { lidoEm: null } : {}) };
    const linhas = await this.prisma.avisoPortal.findMany({
      where,
      orderBy: [{ criadoEm: "desc" }, { id: "desc" }],
      take: opcoes.limite,
      skip: opcoes.deslocamento,
    });
    const total = await this.prisma.avisoPortal.count({ where });
    const naoLidos = await this.prisma.avisoPortal.count({ where: { contaPortalId, lidoEm: null } });
    return { itens: linhas.map(paraAviso), total, naoLidos };
  }

  async marcarLido(contaPortalId: Id, avisoId: Id, instante: Date): Promise<AvisoPortal | null> {
    // UPDATE condicional à conta: o id de um aviso alheio não muda nada e não é devolvido.
    await this.prisma.avisoPortal.updateMany({ where: { id: avisoId, contaPortalId, lidoEm: null }, data: { lidoEm: instante } });
    const linha = await this.prisma.avisoPortal.findFirst({ where: { id: avisoId, contaPortalId } });
    return linha ? paraAviso(linha) : null;
  }
}
