import { Prisma, type PrismaClient } from "@mosaico-crm/database";
import type { Id } from "@mosaico-crm/kernel";
import type { LeitorEmpresas, LinhaEmpresaLida } from "../casos-de-uso/portas.js";
import type { EscopoEmpresas } from "../dominio/escopo.js";

/**
 * Leitor das empresas em SQL. Lê SÓ a visão `painel.resumo_conta` (R6): agregados e nomes de
 * catálogo, nunca lead ou pessoa. O escopo entra como filtro no servidor, com parâmetros.
 */
export class LeitorEmpresasPrisma implements LeitorEmpresas {
  constructor(private readonly prisma: PrismaClient) {}

  async listar(c: { escopo: EscopoEmpresas }): Promise<LinhaEmpresaLida[]> {
    const linhas = await this.prisma.$queryRaw<LinhaSql[]>`
      SELECT * FROM painel.resumo_conta r WHERE ${condicaoDoEscopo(c.escopo)} ORDER BY r.conta_nome, r.conta_id`;
    return linhas.map(paraLinha);
  }

  async obter(c: { escopo: EscopoEmpresas; contaId: Id }): Promise<LinhaEmpresaLida | null> {
    const linhas = await this.prisma.$queryRaw<LinhaSql[]>`
      SELECT * FROM painel.resumo_conta r WHERE r.conta_id = ${c.contaId}::uuid AND ${condicaoDoEscopo(c.escopo)}`;
    return linhas[0] ? paraLinha(linhas[0]) : null;
  }
}

interface LinhaSql {
  conta_id: string;
  conta_nome: string;
  tipo: "INTERNA" | "PARCEIRO";
  codigo_frente: string | null;
  nivel_portal: string | null;
  ofertas: string[];
  campanhas: string[];
  chaves_ativas: number;
  abertos_afiliado: number;
  abertos_empresa: number;
  abertos_comprador: number;
  afiliados_interessados: number;
}

const paraLinha = (l: LinhaSql): LinhaEmpresaLida => ({
  contaId: l.conta_id as Id,
  nome: l.conta_nome,
  tipo: l.tipo,
  codigoFrente: l.codigo_frente,
  nivelPortal: l.nivel_portal,
  ofertas: [...l.ofertas],
  campanhas: [...l.campanhas],
  chavesAtivas: Number(l.chaves_ativas),
  abertos: {
    AFILIADO: Number(l.abertos_afiliado),
    EMPRESA: Number(l.abertos_empresa),
    COMPRADOR_PARCEIRO: Number(l.abertos_comprador),
  },
  afiliadosInteressados: Number(l.afiliados_interessados),
});

/** Escopo vazio não vê nada; gestor de parceiro vê só as contas da carteira (parâmetros). */
function condicaoDoEscopo(escopo: EscopoEmpresas): Prisma.Sql {
  if (escopo.tipo !== "CONTAS") return Prisma.sql`TRUE`;
  if (escopo.contaIds.length === 0) return Prisma.sql`FALSE`;
  return Prisma.sql`r.conta_id IN (${Prisma.join(escopo.contaIds.map((i) => Prisma.sql`${i}::uuid`))})`;
}
