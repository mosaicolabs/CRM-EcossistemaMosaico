import type { Prisma, PrismaClient } from "@mosaico-crm/database";
import type { Id, Transacao } from "@mosaico-crm/kernel";
import { obterTx } from "../../../infra/banco/unidade-de-trabalho-prisma.js";
import { ConflitoDeUnicidade, type RepositorioUsuarios } from "../casos-de-uso/portas.js";
import { normalizarEmail, type Usuario } from "../dominio/usuario.js";

type LinhaUsuario = Prisma.UsuarioGetPayload<{ include: { contas: true } }>;

function paraDominio(linha: LinhaUsuario): Usuario {
  return {
    id: linha.id as Id,
    idExterno: linha.idExterno,
    email: linha.email,
    nome: linha.nome,
    perfil: linha.perfil,
    estado: linha.estado,
    contasNaCarteira: linha.contas.map((c) => c.contaId as Id).sort(),
    criadoEm: linha.criadoEm,
    atualizadoEm: linha.atualizadoEm,
  };
}

function ehViolacaoDeUnicidade(erro: unknown): boolean {
  return typeof erro === "object" && erro !== null && "code" in erro && erro.code === "P2002";
}

/** Chave fixa do advisory lock que serializa as decisões de administração (último/primeiro CEO). */
const CHAVE_TRAVA_ADMINISTRACAO = 7_310_001;

export class RepositorioUsuariosPrisma implements RepositorioUsuarios {
  constructor(private readonly prisma: PrismaClient) {}

  private cliente(tx?: Transacao): Prisma.TransactionClient {
    return tx ? obterTx(tx) : (this.prisma as unknown as Prisma.TransactionClient);
  }

  async buscarPorId(id: Id, tx?: Transacao): Promise<Usuario | null> {
    const linha = await this.cliente(tx).usuario.findUnique({
      where: { id },
      include: { contas: true },
    });
    return linha ? paraDominio(linha) : null;
  }

  async buscarPorIds(ids: readonly Id[], tx?: Transacao): Promise<Usuario[]> {
    if (ids.length === 0) return [];
    const linhas = await this.cliente(tx).usuario.findMany({
      where: { id: { in: [...ids] } },
      include: { contas: true },
    });
    return linhas.map(paraDominio);
  }

  async buscarPorIdExterno(idExterno: string, tx?: Transacao): Promise<Usuario | null> {
    const linha = await this.cliente(tx).usuario.findUnique({
      where: { idExterno },
      include: { contas: true },
    });
    return linha ? paraDominio(linha) : null;
  }

  async buscarPorEmail(email: string, tx?: Transacao): Promise<Usuario | null> {
    const linha = await this.cliente(tx).usuario.findUnique({
      where: { email: normalizarEmail(email) },
      include: { contas: true },
    });
    return linha ? paraDominio(linha) : null;
  }

  async contar(tx?: Transacao): Promise<number> {
    return this.cliente(tx).usuario.count();
  }

  async contarCeosAtivos(tx?: Transacao): Promise<number> {
    return this.cliente(tx).usuario.count({ where: { perfil: "CEO", estado: "ATIVO" } });
  }

  async listar(
    opcoes: { limite: number; deslocamento: number },
    tx?: Transacao,
  ): Promise<{ itens: Usuario[]; total: number }> {
    const c = this.cliente(tx);
    // Em sequência: dentro de uma transação as duas consultas usam a mesma conexão.
    const linhas = await c.usuario.findMany({
      include: { contas: true },
      orderBy: [{ criadoEm: "asc" }, { id: "asc" }],
      take: opcoes.limite,
      skip: opcoes.deslocamento,
    });
    const total = await c.usuario.count();
    return { itens: linhas.map(paraDominio), total };
  }

  async salvar(tx: Transacao, usuario: Usuario): Promise<void> {
    const c = obterTx(tx);
    const dados = {
      idExterno: usuario.idExterno,
      email: usuario.email,
      nome: usuario.nome,
      perfil: usuario.perfil,
      estado: usuario.estado,
      atualizadoEm: usuario.atualizadoEm,
    };
    try {
      await c.usuario.upsert({
        where: { id: usuario.id },
        create: { id: usuario.id, criadoEm: usuario.criadoEm, ...dados },
        update: dados,
      });
    } catch (erro) {
      if (ehViolacaoDeUnicidade(erro)) throw new ConflitoDeUnicidade();
      throw erro;
    }
    await c.usuarioConta.deleteMany({ where: { usuarioId: usuario.id } });
    if (usuario.contasNaCarteira.length > 0) {
      await c.usuarioConta.createMany({
        data: usuario.contasNaCarteira.map((contaId) => ({ usuarioId: usuario.id, contaId })),
      });
    }
  }

  async vincular(tx: Transacao, usuario: Usuario): Promise<boolean> {
    const { count } = await obterTx(tx).usuario.updateMany({
      where: { id: usuario.id, estado: "CONVIDADO", idExterno: null },
      data: { idExterno: usuario.idExterno, estado: usuario.estado, atualizadoEm: usuario.atualizadoEm },
    });
    return count === 1;
  }

  async travarAdministracao(tx: Transacao): Promise<void> {
    await obterTx(tx).$executeRaw`SELECT pg_advisory_xact_lock(${CHAVE_TRAVA_ADMINISTRACAO})`;
  }
}
