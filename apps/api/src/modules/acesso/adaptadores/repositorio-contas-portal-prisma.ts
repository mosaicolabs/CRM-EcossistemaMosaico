import type { Prisma, PrismaClient } from "@mosaico-crm/database";
import type { Id, Transacao } from "@mosaico-crm/kernel";
import { obterTx } from "../../../infra/banco/unidade-de-trabalho-prisma.js";
import { ConflitoDeUnicidade, type RepositorioContasPortal } from "../casos-de-uso/portas.js";
import type { ContaPortal, EstadoContaPortal } from "../dominio/conta-portal.js";

/** Linha crua da tabela `acesso.conta_portal` (o Prisma devolve estes campos). */
interface LinhaContaPortal {
  id: string;
  contaId: string;
  email: string;
  idExterno: string | null;
  estado: string;
  criadoEm: Date;
  atualizadoEm: Date;
}

function paraDominio(linha: LinhaContaPortal): ContaPortal {
  return {
    id: linha.id as Id,
    contaId: linha.contaId as Id,
    email: linha.email,
    idExterno: linha.idExterno,
    estado: linha.estado as EstadoContaPortal,
    criadoEm: linha.criadoEm,
    atualizadoEm: linha.atualizadoEm,
  };
}

function ehViolacaoDeUnicidade(erro: unknown): boolean {
  return typeof erro === "object" && erro !== null && "code" in erro && erro.code === "P2002";
}

/** Repositório das contas de portal no schema `acesso`. Sem nenhum dado pessoal em log. */
export class RepositorioContasPortalPrisma implements RepositorioContasPortal {
  constructor(private readonly prisma: PrismaClient) {}

  private cliente(tx?: Transacao): Prisma.TransactionClient {
    return tx ? obterTx(tx) : (this.prisma as unknown as Prisma.TransactionClient);
  }

  async buscarPorId(id: Id, tx?: Transacao): Promise<ContaPortal | null> {
    const linha = await this.cliente(tx).contaPortal.findUnique({ where: { id } });
    return linha ? paraDominio(linha) : null;
  }

  async buscarPorContaId(contaId: Id, tx?: Transacao): Promise<ContaPortal | null> {
    const linha = await this.cliente(tx).contaPortal.findUnique({ where: { contaId } });
    return linha ? paraDominio(linha) : null;
  }

  async buscarPorIdExterno(idExterno: string, tx?: Transacao): Promise<ContaPortal | null> {
    const linha = await this.cliente(tx).contaPortal.findUnique({ where: { idExterno } });
    return linha ? paraDominio(linha) : null;
  }

  async buscarPorEmail(email: string, tx?: Transacao): Promise<ContaPortal | null> {
    const linha = await this.cliente(tx).contaPortal.findUnique({
      where: { email: email.trim().toLowerCase() },
    });
    return linha ? paraDominio(linha) : null;
  }

  async listar(tx?: Transacao): Promise<ContaPortal[]> {
    const linhas = await this.cliente(tx).contaPortal.findMany({ orderBy: [{ criadoEm: "asc" }, { id: "asc" }] });
    return linhas.map(paraDominio);
  }

  async salvar(tx: Transacao, conta: ContaPortal): Promise<void> {
    const dados = {
      contaId: conta.contaId,
      email: conta.email,
      idExterno: conta.idExterno,
      estado: conta.estado,
      atualizadoEm: conta.atualizadoEm,
    };
    try {
      await obterTx(tx).contaPortal.upsert({
        where: { id: conta.id },
        create: { id: conta.id, criadoEm: conta.criadoEm, ...dados },
        update: dados,
      });
    } catch (erro) {
      if (ehViolacaoDeUnicidade(erro)) throw new ConflitoDeUnicidade();
      throw erro;
    }
  }

  async vincular(tx: Transacao, conta: ContaPortal): Promise<boolean> {
    const { count } = await obterTx(tx).contaPortal.updateMany({
      where: { id: conta.id, estado: "CONVIDADA", idExterno: null },
      data: { idExterno: conta.idExterno, estado: conta.estado, atualizadoEm: conta.atualizadoEm },
    });
    return count === 1;
  }
}
