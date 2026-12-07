import type { PrismaClient } from "@mosaico-crm/database";
import type { Id } from "@mosaico-crm/kernel";
import type { Aviso, TipoAviso } from "../dominio/aviso.js";
import type { PaginaDeAvisos, RepositorioAvisos } from "../casos-de-uso/portas.js";

type LinhaAviso = {
  id: string;
  usuarioId: string;
  /** A tabela `aviso` (canal interno) só recebe `CRM`; o enum do banco também aceita os canais do parceiro. */
  canal: string;
  tipo: TipoAviso;
  leadId: string;
  eventoId: string;
  criadoEm: Date;
  lidoEm: Date | null;
};

const paraAviso = (l: LinhaAviso): Aviso => ({
  id: l.id as Id,
  usuarioId: l.usuarioId as Id,
  canal: "CRM",
  tipo: l.tipo,
  leadId: l.leadId as Id,
  eventoId: l.eventoId as Id,
  criadoEm: l.criadoEm,
  lidoEm: l.lidoEm,
});

/** Avisos no schema `notificacoes`. Toda leitura e escrita é filtrada pelo usuário dono. */
export class RepositorioAvisosPrisma implements RepositorioAvisos {
  constructor(private readonly prisma: PrismaClient) {}

  async gravar(avisos: readonly Aviso[]): Promise<void> {
    if (avisos.length === 0) return;
    // `skipDuplicates`: o par (eventoId, usuarioId) é único; a entrega repetida do outbox não duplica.
    await this.prisma.aviso.createMany({ data: avisos.map((a) => ({ ...a })), skipDuplicates: true });
  }

  async doEvento(eventoId: Id, usuarioIds: readonly Id[]): Promise<Aviso[]> {
    const linhas = await this.prisma.aviso.findMany({
      where: { eventoId, usuarioId: { in: [...usuarioIds] } },
      orderBy: { id: "asc" },
    });
    return linhas.map(paraAviso);
  }

  async listar(
    usuarioId: Id,
    opcoes: { limite: number; deslocamento: number; soNaoLidos: boolean },
  ): Promise<PaginaDeAvisos> {
    const where = { usuarioId, ...(opcoes.soNaoLidos ? { lidoEm: null } : {}) };
    const itens = await this.prisma.aviso.findMany({
      where,
      orderBy: [{ criadoEm: "desc" }, { id: "desc" }],
      take: opcoes.limite,
      skip: opcoes.deslocamento,
    });
    const total = await this.prisma.aviso.count({ where });
    const naoLidos = await this.prisma.aviso.count({ where: { usuarioId, lidoEm: null } });
    return { itens: itens.map(paraAviso), total, naoLidos };
  }

  async marcarLido(usuarioId: Id, avisoId: Id, instante: Date): Promise<Aviso | null> {
    // UPDATE condicional ao dono: o id de um aviso alheio não muda nada e não é devolvido.
    await this.prisma.aviso.updateMany({ where: { id: avisoId, usuarioId, lidoEm: null }, data: { lidoEm: instante } });
    const linha = await this.prisma.aviso.findFirst({ where: { id: avisoId, usuarioId } });
    return linha ? paraAviso(linha) : null;
  }
}
