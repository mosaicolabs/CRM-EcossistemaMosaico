import type { Prisma, PrismaClient } from "@mosaico-crm/database";
import type { Id, Transacao } from "@mosaico-crm/kernel";
import { obterTx } from "../../../infra/banco/unidade-de-trabalho-prisma.js";
import type { Pagina, Paginacao } from "../casos-de-uso/portas.js";
import type {
  DadosDoLead,
  FiltroContatos,
  FiltroLeads,
  IdsDosLeadsVisiveis,
  LeadResumo,
  LinhaDeContato,
  RepositorioTrabalho,
  TarefaDoDia,
  TarefaResumo,
} from "../casos-de-uso/portas-trabalho.js";
import type { DetalhesDoLead } from "../dominio/entrada.js";
import { estadoPorCategoria } from "../dominio/lead.js";
import type { Tarefa } from "../dominio/tarefa.js";
import type { MovimentoLead, NotaLead } from "../dominio/trabalho.js";
import type { Visibilidade } from "../dominio/visibilidade.js";

type Cliente = Prisma.TransactionClient;

/** Teto de cada fonte da linha do tempo de um lead (proteção; um lead real fica muito abaixo). */
const LIMITE_POR_FONTE = 1000;

/** A visibilidade como condição do Prisma (vai para o SQL, parametrizada). */
export function ondeVisivel(v: Visibilidade): Prisma.LeadWhereInput {
  switch (v.tipo) {
    case "TUDO":
      return {};
    case "JORNADA":
      return { jornada: v.jornada };
    case "CONTAS":
      return { contaId: { in: [...v.contaIds] } };
    case "FILAS":
      return {
        OR: [
          { responsavelId: v.usuarioId },
          ...(v.filaIds.length > 0 ? [{ filaId: { in: [...v.filaIds] }, naReserva: false }] : []),
        ],
      };
  }
}

function ondeFiltro(f: FiltroLeads, instante: Date): Prisma.LeadWhereInput[] {
  const e: Prisma.LeadWhereInput[] = [];
  if (f.jornada) e.push({ jornada: f.jornada });
  if (f.contaId) e.push({ contaId: f.contaId });
  if (f.campanhaId) e.push({ campanhaId: f.campanhaId });
  if (f.nichoId) e.push({ nichoId: f.nichoId });
  if (f.etapaId) e.push({ etapaId: f.etapaId });
  if (f.responsavelId) e.push({ responsavelId: f.responsavelId });
  if (f.naReserva !== undefined) e.push({ naReserva: f.naReserva });
  if (f.prazoEstourado !== undefined) {
    const vencida: Prisma.LeadWhereInput = { tarefas: { some: { estado: "ABERTA", vencimento: { lte: instante } } } };
    e.push(f.prazoEstourado ? vencida : { NOT: vencida });
  }
  if (f.morno !== undefined) {
    const morno: Prisma.LeadWhereInput = { afiliado: { is: { interesseEm: { not: null } } } };
    e.push(f.morno ? morno : { NOT: morno });
  }
  return e;
}

const incluirResumo = {
  etapa: { select: { categoriaBase: true } },
  afiliado: { select: { nome: true, interesseEm: true } },
  empresa: { select: { nome: true } },
  comprador: { select: { nome: true } },
  tarefas: { where: { estado: "ABERTA" as const }, take: 1 },
} satisfies Prisma.LeadInclude;

type LinhaResumo = Prisma.LeadGetPayload<{ include: typeof incluirResumo }>;

const tarefaResumo = (t: { id: string; tipo: Tarefa["tipo"]; descricao: string; vencimento: Date }, instante: Date): TarefaResumo => ({
  id: t.id as Id,
  tipo: t.tipo,
  descricao: t.descricao,
  vencimento: t.vencimento,
  prazoEstourado: t.vencimento.getTime() <= instante.getTime(),
});

function resumo(l: LinhaResumo, instante: Date): LeadResumo {
  const t = l.tarefas[0];
  return {
    id: l.id as Id,
    jornada: l.jornada,
    contaId: l.contaId as Id,
    ofertaId: l.ofertaId as Id,
    campanhaId: (l.campanhaId as Id | null) ?? null,
    nichoId: (l.nichoId as Id | null) ?? null,
    funilId: l.funilId as Id,
    etapaId: l.etapaId as Id,
    categoriaBase: l.etapa.categoriaBase,
    estado: estadoPorCategoria(l.etapa.categoriaBase),
    responsavelId: (l.responsavelId as Id | null) ?? null,
    filaId: (l.filaId as Id | null) ?? null,
    naReserva: l.naReserva,
    nome: l.afiliado?.nome ?? l.empresa?.nome ?? l.comprador?.nome ?? null,
    morno: l.afiliado?.interesseEm != null,
    criadoEm: l.criadoEm,
    tarefa: t ? tarefaResumo(t, instante) : null,
  };
}

/**
 * `contains` do Prisma não escapa os curingas do LIKE (verificado no PostgreSQL com o Prisma 7): a
 * busca `%` casaria todo lead. Escapa a barra invertida, `%` e `_` (o escape padrão do LIKE é `\`).
 */
function escaparLike(texto: string): string {
  return texto.replace(/[\\%_]/g, "\\$&");
}

/** Busca de contatos (D8): nome da pessoa (afiliado, empresa ou comprador) ou contato (e-mail, telefone). */
function ondeBusca(busca: string): Prisma.LeadWhereInput {
  const nome = { contains: escaparLike(busca), mode: "insensitive" as const };
  const digitos = busca.replace(/\D/g, "");
  const contato: Prisma.ContatoLeadWhereInput[] = [{ email: { contains: escaparLike(busca.toLocaleLowerCase("pt-BR")), mode: "insensitive" } }];
  // Telefone guardado só com dígitos (com 55): busca por trecho só com pelo menos 4 dígitos.
  if (digitos.length >= 4) contato.push({ telefone: { contains: digitos } });
  return {
    OR: [
      { afiliado: { is: { nome } } },
      { empresa: { is: { nome } } },
      { comprador: { is: { nome } } },
      { contato: { is: { OR: contato } } },
    ],
  };
}

/** Colunas da busca de contatos: sem telefone nem e-mail (ficam na ficha). */
const incluirContato = {
  etapa: { select: { nome: true, categoriaBase: true } },
  afiliado: { select: { nome: true, cidade: true, uf: true } },
  empresa: { select: { nome: true, empresa: true } },
  comprador: { select: { nome: true } },
  movimentos: { orderBy: { ocorridoEm: "desc" as const }, take: 1, select: { ocorridoEm: true } },
  notas: { orderBy: { criadoEm: "desc" as const }, take: 1, select: { criadoEm: true } },
} satisfies Prisma.LeadInclude;

type LinhaContato = Prisma.LeadGetPayload<{ include: typeof incluirContato }>;

function linhaDeContato(l: LinhaContato): LinhaDeContato {
  const datas = [l.criadoEm, l.movimentos[0]?.ocorridoEm, l.notas[0]?.criadoEm].filter((d): d is Date => d instanceof Date);
  return {
    leadId: l.id as Id,
    contaId: l.contaId as Id,
    ofertaId: l.ofertaId as Id,
    etapaNome: l.etapa.nome,
    categoriaBase: l.etapa.categoriaBase,
    responsavelId: (l.responsavelId as Id | null) ?? null,
    nome: l.afiliado?.nome ?? l.empresa?.nome ?? l.comprador?.nome ?? null,
    cidade: l.afiliado?.cidade ?? null,
    uf: l.afiliado?.uf ?? null,
    empresa: l.empresa?.empresa ?? null,
    ultimaAtividadeEm: new Date(Math.max(...datas.map((d) => d.getTime()))),
  };
}

const tarefa = (l: Prisma.TarefaGetPayload<object>): Tarefa => ({
  id: l.id as Id,
  leadId: l.leadId as Id,
  tipo: l.tipo,
  descricao: l.descricao,
  vencimento: l.vencimento,
  estado: l.estado,
  prazoEstouradoEm: l.prazoEstouradoEm,
  encerradaEm: l.encerradaEm,
  criadoEm: l.criadoEm,
  atualizadoEm: l.atualizadoEm,
});

/** Trabalho no lead no schema `atendimento`. Tudo pelo Prisma (consultas parametrizadas). */
export class RepositorioTrabalhoPrisma implements RepositorioTrabalho {
  constructor(private readonly prisma: PrismaClient) {}

  private c(tx?: Transacao): Cliente {
    return tx ? obterTx(tx) : (this.prisma as unknown as Cliente);
  }

  async registrarMovimento(tx: Transacao, m: MovimentoLead): Promise<void> {
    await obterTx(tx).movimentoLead.create({ data: { ...m } });
  }

  async movimentosDoLead(leadId: Id, tx?: Transacao): Promise<MovimentoLead[]> {
    const linhas = await this.c(tx).movimentoLead.findMany({
      where: { leadId },
      orderBy: [{ ocorridoEm: "asc" }, { id: "asc" }],
      take: LIMITE_POR_FONTE,
    });
    return linhas.map((l) => ({
      id: l.id as Id,
      leadId: l.leadId as Id,
      tipo: l.tipo,
      ocorridoEm: l.ocorridoEm,
      atorId: (l.atorId as Id | null) ?? null,
      responsavelId: (l.responsavelId as Id | null) ?? null,
      responsavelAnteriorId: (l.responsavelAnteriorId as Id | null) ?? null,
      filaId: (l.filaId as Id | null) ?? null,
      naReserva: l.naReserva,
      motivo: l.motivo,
      etapaAnteriorId: (l.etapaAnteriorId as Id | null) ?? null,
      etapaId: (l.etapaId as Id | null) ?? null,
      atorContaPortalId: (l.atorContaPortalId as Id | null) ?? null,
      correcaoGestor: l.correcaoGestor,
      motivoCorrecao: l.motivoCorrecao,
    }));
  }

  async salvarNota(tx: Transacao, nota: NotaLead): Promise<void> {
    await obterTx(tx).notaLead.create({ data: { ...nota } });
  }

  async notasDoLead(leadId: Id, tx?: Transacao): Promise<NotaLead[]> {
    const linhas = await this.c(tx).notaLead.findMany({
      where: { leadId },
      orderBy: [{ criadoEm: "asc" }, { id: "asc" }],
      take: LIMITE_POR_FONTE,
    });
    return linhas.map((l) => ({ id: l.id as Id, leadId: l.leadId as Id, autorId: l.autorId as Id, texto: l.texto, criadoEm: l.criadoEm }));
  }

  async tarefasDoLead(leadId: Id, tx?: Transacao): Promise<Tarefa[]> {
    const linhas = await this.c(tx).tarefa.findMany({
      where: { leadId },
      orderBy: [{ criadoEm: "asc" }, { id: "asc" }],
      take: LIMITE_POR_FONTE,
    });
    return linhas.map(tarefa);
  }

  async idsDosLeadsVisiveis(visibilidade: Visibilidade, tx?: Transacao): Promise<IdsDosLeadsVisiveis> {
    const c = this.c(tx);
    const where = ondeVisivel(visibilidade);
    // Em sequência: dentro de uma transação o cliente é uma conexão só.
    const contas = await c.lead.findMany({ where, distinct: ["contaId"], select: { contaId: true } });
    const campanhas = await c.lead.findMany({ where: { AND: [where, { campanhaId: { not: null } }] }, distinct: ["campanhaId"], select: { campanhaId: true } });
    const nichos = await c.lead.findMany({ where: { AND: [where, { nichoId: { not: null } }] }, distinct: ["nichoId"], select: { nichoId: true } });
    const funis = await c.lead.findMany({ where, distinct: ["funilId"], select: { funilId: true } });
    return {
      contaIds: contas.map((l) => l.contaId as Id),
      campanhaIds: campanhas.flatMap((l) => (l.campanhaId ? [l.campanhaId as Id] : [])),
      nichoIds: nichos.flatMap((l) => (l.nichoId ? [l.nichoId as Id] : [])),
      funilIds: funis.map((l) => l.funilId as Id),
    };
  }

  async listarLeads(
    filtro: FiltroLeads,
    visibilidade: Visibilidade,
    paginacao: Paginacao,
    instante: Date,
    tx?: Transacao,
  ): Promise<Pagina<LeadResumo>> {
    const c = this.c(tx);
    const where: Prisma.LeadWhereInput = { AND: [ondeVisivel(visibilidade), ...ondeFiltro(filtro, instante)] };
    // Em sequência (não Promise.all): dentro de uma transação o cliente é uma conexão só.
    const linhas = await c.lead.findMany({
      where,
      include: incluirResumo,
      orderBy: [{ criadoEm: "desc" }, { id: "desc" }],
      skip: paginacao.deslocamento,
      take: paginacao.limite,
    });
    const total = await c.lead.count({ where });
    return { itens: linhas.map((l) => resumo(l, instante)), total };
  }

  async buscarContatos(
    filtro: FiltroContatos,
    visibilidade: Visibilidade,
    paginacao: Paginacao,
    tx?: Transacao,
  ): Promise<Pagina<LinhaDeContato>> {
    const c = this.c(tx);
    const condicoes: Prisma.LeadWhereInput[] = [{ jornada: filtro.jornada }];
    if (filtro.contaId) condicoes.push({ contaId: filtro.contaId });
    if (filtro.responsavelId) condicoes.push({ responsavelId: filtro.responsavelId });
    if (filtro.etapaCategoria) condicoes.push({ etapa: { categoriaBase: filtro.etapaCategoria } });
    if (filtro.frente) {
      const frente = filtro.frente;
      condicoes.push({
        afiliado: { is: filtro.incluirQueroIndicar ? { OR: [{ frente }, { interesseProduto: frente }] } : { frente } },
      });
    }
    if (filtro.busca) condicoes.push(ondeBusca(filtro.busca));
    // Restrições de avaliação (`leadIds` / `excluirLeadIds`) não viram lista de parâmetros: o Prisma
    // estoura o limite do PostgreSQL com ~70 mil ids (`in` e `notIn` na tabela de leads; evidência em
    // test/afiliados/situacoes.integracao.test.ts). Com restrição, lê-se só os ids visíveis (sem
    // parâmetro por id), filtra-se em memória, pagina-se e busca-se as linhas da página (no máximo
    // `limite` ids). Sem restrição, segue a consulta comum.
    const restringe = filtro.leadIds !== undefined || (filtro.excluirLeadIds !== undefined && filtro.excluirLeadIds.length > 0);
    const ordem: Prisma.LeadOrderByWithRelationInput[] = [{ criadoEm: "desc" }, { id: "desc" }];
    if (restringe) {
      const dentro = filtro.leadIds ? new Set<string>(filtro.leadIds) : null;
      const fora = new Set<string>(filtro.excluirLeadIds ?? []);
      const visiveis = await c.lead.findMany({
        where: { AND: [ondeVisivel(visibilidade), ...condicoes] },
        select: { id: true },
        orderBy: ordem,
      });
      const ids = visiveis.map((l) => l.id).filter((id) => (dentro === null || dentro.has(id)) && !fora.has(id));
      const pagina = ids.slice(paginacao.deslocamento, paginacao.deslocamento + paginacao.limite);
      const linhasDaPagina = pagina.length === 0 ? [] : await c.lead.findMany({ where: { id: { in: pagina } }, include: incluirContato });
      const porId = new Map(linhasDaPagina.map((l) => [l.id, l]));
      const itens = pagina.map((id) => porId.get(id)).filter((l): l is NonNullable<typeof l> => l !== undefined);
      return { itens: itens.map(linhaDeContato), total: ids.length };
    }
    const where: Prisma.LeadWhereInput = { AND: [ondeVisivel(visibilidade), ...condicoes] };
    // Em sequência: dentro de uma transação o cliente é uma conexão só.
    const linhas = await c.lead.findMany({
      where,
      include: incluirContato,
      orderBy: ordem,
      skip: paginacao.deslocamento,
      take: paginacao.limite,
    });
    const total = await c.lead.count({ where });
    return { itens: linhas.map(linhaDeContato), total };
  }

  async resumoDoLead(leadId: Id, instante: Date, tx?: Transacao): Promise<LeadResumo | null> {
    const l = await this.c(tx).lead.findUnique({ where: { id: leadId }, include: incluirResumo });
    return l ? resumo(l, instante) : null;
  }

  async dadosDoLead(leadId: Id, tx?: Transacao): Promise<DadosDoLead> {
    const l = await this.c(tx).lead.findUnique({
      where: { id: leadId },
      include: { contato: true, afiliado: true, empresa: true, comprador: true },
    });
    if (!l) return { contato: null, detalhes: null };
    const contato = l.contato ? { telefone: l.contato.telefone, email: l.contato.email } : null;
    let detalhes: DetalhesDoLead | null = null;
    const a = l.afiliado;
    const e = l.empresa;
    const b = l.comprador;
    // Leads de teste antigos (sem captação) têm a linha da jornada sem campos: sem detalhes.
    if (a?.nome) {
      detalhes = {
        jornada: "AFILIADO",
        nome: a.nome,
        cidade: a.cidade ?? "",
        uf: a.uf ?? "",
        vendas: a.vendas ?? "",
        segmentos: a.segmentos,
        frente: a.frente ?? "",
        pagamento: a.pagamento ?? "",
        comoConheceu: a.comoConheceu ?? "",
        indicacao: a.indicacao,
        interesse:
          a.interesseProduto && a.interesseOrigem && a.interesseEm
            ? { produto: a.interesseProduto, origem: a.interesseOrigem, em: a.interesseEm }
            : null,
      };
    } else if (e?.nome) {
      detalhes = { jornada: "EMPRESA", nome: e.nome, empresa: e.empresa ?? "", servico: e.servico ?? "", objetivo: e.objetivo ?? "" };
    } else if (b?.nome) {
      detalhes = {
        jornada: "COMPRADOR_PARCEIRO",
        nome: b.nome,
        respostas: (b.respostas as Record<string, string> | null) ?? null,
      };
    }
    return { contato, detalhes };
  }

  async tarefasAbertasDoResponsavel(
    usuarioId: Id,
    ate: Date,
    visibilidade: Visibilidade,
    paginacao: Paginacao,
    instante: Date,
    tx?: Transacao,
  ): Promise<Pagina<TarefaDoDia>> {
    const c = this.c(tx);
    const where: Prisma.TarefaWhereInput = {
      estado: "ABERTA",
      vencimento: { lt: ate },
      lead: { AND: [{ responsavelId: usuarioId }, ondeVisivel(visibilidade)] },
    };
    const linhas = await c.tarefa.findMany({
      where,
      include: {
        lead: {
          select: {
            id: true,
            jornada: true,
            contaId: true,
            etapaId: true,
            afiliado: { select: { nome: true } },
            empresa: { select: { nome: true } },
            comprador: { select: { nome: true } },
          },
        },
      },
      orderBy: [{ vencimento: "asc" }, { id: "asc" }],
      skip: paginacao.deslocamento,
      take: paginacao.limite,
    });
    const total = await c.tarefa.count({ where });
    return {
      itens: linhas.map((t) => ({
        tarefa: tarefaResumo(t, instante),
        lead: {
          id: t.lead.id as Id,
          jornada: t.lead.jornada,
          contaId: t.lead.contaId as Id,
          etapaId: t.lead.etapaId as Id,
          nome: t.lead.afiliado?.nome ?? t.lead.empresa?.nome ?? t.lead.comprador?.nome ?? null,
        },
      })),
      total,
    };
  }
}
