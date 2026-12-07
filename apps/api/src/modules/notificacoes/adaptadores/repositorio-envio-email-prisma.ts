import type { PrismaClient } from "@mosaico-crm/database";
import { novoId, type Id } from "@mosaico-crm/kernel";
import type { EstadoEnvio, RepositorioEnvios } from "../casos-de-uso/portas-parceiro.js";

/** Envios de e-mail em `notificacoes.envio_email`. Só ids e o estado. */
export class RepositorioEnviosPrisma implements RepositorioEnvios {
  constructor(private readonly prisma: PrismaClient) {}

  async estado(eventoId: Id, contaPortalId: Id): Promise<EstadoEnvio | null> {
    const linha = await this.prisma.envioEmail.findUnique({
      where: { eventoId_contaPortalId: { eventoId, contaPortalId } },
    });
    return linha ? (linha.estado as EstadoEnvio) : null;
  }

  async registrarPendente(eventoId: Id, contaPortalId: Id, modeloId: Id, instante: Date): Promise<void> {
    await this.prisma.envioEmail.createMany({
      data: [{ id: novoId(), eventoId, contaPortalId, modeloId, estado: "PENDENTE", criadoEm: instante }],
      skipDuplicates: true,
    });
  }

  async marcarEnviado(eventoId: Id, contaPortalId: Id, instante: Date): Promise<void> {
    await this.prisma.envioEmail.updateMany({
      where: { eventoId, contaPortalId, estado: "PENDENTE" },
      data: { estado: "ENVIADO", enviadoEm: instante },
    });
  }

  async marcarRecusado(eventoId: Id, contaPortalId: Id): Promise<void> {
    await this.prisma.envioEmail.updateMany({
      where: { eventoId, contaPortalId, estado: "PENDENTE" },
      data: { estado: "RECUSADO" },
    });
  }
}
