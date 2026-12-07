import { Prisma, type PrismaClient } from "@mosaico-crm/database";
import type { Id, Transacao } from "@mosaico-crm/kernel";
import { obterTx } from "../../../infra/banco/unidade-de-trabalho-prisma.js";
import type { Venda } from "../dominio/venda.js";
import { ConflitoDeUnicidadeVenda, type RepositorioVendas } from "../casos-de-uso/portas.js";

type Cliente = PrismaClient | Prisma.TransactionClient;

interface LinhaVenda {
  id: string;
  origem: Venda["origem"];
  estado: Venda["estado"];
  leadId: string;
  contaId: string;
  valorCentavos: number;
  registradaPorTipo: Venda["registradaPor"]["tipo"];
  registradaPorId: string;
  registradaEm: Date;
  canceladaEm: Date | null;
  motivoCancelamento: string | null;
}

const venda = (l: LinhaVenda): Venda => ({
  id: l.id as Id,
  origem: l.origem,
  estado: l.estado,
  leadId: l.leadId as Id,
  contaId: l.contaId as Id,
  valorCentavos: l.valorCentavos,
  registradaPor: { tipo: l.registradaPorTipo, id: l.registradaPorId as Id },
  registradaEm: l.registradaEm,
  canceladaEm: l.canceladaEm,
  motivoCancelamento: l.motivoCancelamento,
});

/** Violação do índice único de venda ativa (`leadAtivoId`) vira `ConflitoDeUnicidadeVenda`. */
async function traduzindo(acao: () => Promise<unknown>): Promise<void> {
  try {
    await acao();
  } catch (erro) {
    if (typeof erro === "object" && erro !== null && "code" in erro && erro.code === "P2002") {
      throw new ConflitoDeUnicidadeVenda();
    }
    throw erro;
  }
}

/** Vendas no schema `vendas`. Sem dado pessoal; o motivo de cancelamento fica só na venda. */
export class RepositorioVendasPrisma implements RepositorioVendas {
  constructor(private readonly prisma: PrismaClient) {}

  private c(tx?: Transacao): Cliente {
    return tx ? obterTx(tx) : this.prisma;
  }

  async registrar(tx: Transacao, v: Venda): Promise<void> {
    await traduzindo(() =>
      obterTx(tx).venda.create({
        data: {
          id: v.id,
          origem: v.origem,
          estado: v.estado,
          leadId: v.leadId,
          contaId: v.contaId,
          valorCentavos: v.valorCentavos,
          registradaPorTipo: v.registradaPor.tipo,
          registradaPorId: v.registradaPor.id,
          registradaEm: v.registradaEm,
          leadAtivoId: v.estado === "REGISTRADA" ? v.leadId : null,
        },
      }),
    );
  }

  async buscarAtivaDoLead(leadId: Id, tx?: Transacao): Promise<Venda | null> {
    const linha = await this.c(tx).venda.findFirst({ where: { leadId, estado: "REGISTRADA" } });
    return linha ? venda(linha as LinhaVenda) : null;
  }

  async salvar(tx: Transacao, v: Venda): Promise<void> {
    await obterTx(tx).venda.update({
      where: { id: v.id },
      data: {
        estado: v.estado,
        canceladaEm: v.canceladaEm,
        motivoCancelamento: v.motivoCancelamento,
        leadAtivoId: v.estado === "REGISTRADA" ? v.leadId : null,
      },
    });
  }
}
