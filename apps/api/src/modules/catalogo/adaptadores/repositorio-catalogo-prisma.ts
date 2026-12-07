import type { Prisma, PrismaClient } from "@mosaico-crm/database";
import type { Id, Transacao } from "@mosaico-crm/kernel";
import { obterTx } from "../../../infra/banco/unidade-de-trabalho-prisma.js";
import {
  ConflitoDeDependencia,
  ConflitoDeUnicidade,
  type Pagina,
  type Paginacao,
  type RepositorioCatalogo,
} from "../casos-de-uso/portas.js";
import type { Campanha, Nicho } from "../dominio/campanha-nicho.js";
import type { ChaveFormulario } from "../dominio/chave.js";
import type { Conta } from "../dominio/conta.js";
import type { Landing } from "../dominio/landing.js";
import type { Oferta } from "../dominio/oferta.js";
import { ehCodigoFrente, ehNivelPortal, type EstadoChave, type Jornada, type TipoConta } from "../dominio/tipos.js";

type Cliente = Prisma.TransactionClient;

/** Chave fixa do advisory lock que serializa o seed do catálogo. */
const CHAVE_TRAVA_SEED = 7_310_002;

const ORDEM = [{ criadoEm: "asc" as const }, { id: "asc" as const }];

function codigoPrisma(erro: unknown): string | undefined {
  if (typeof erro === "object" && erro !== null && "code" in erro && typeof erro.code === "string") {
    return erro.code;
  }
  return undefined;
}

/** Nomes dos campos da restrição única violada (P2002), a partir de `meta.target` ou da mensagem. */
function camposDaUnicidade(erro: unknown): string[] {
  if (typeof erro !== "object" || erro === null) return [];
  const meta = (erro as { meta?: { target?: unknown } }).meta;
  const alvo = meta?.target;
  if (Array.isArray(alvo)) return alvo.filter((c): c is string => typeof c === "string");
  if (typeof alvo === "string") return [alvo];
  const msg = erro instanceof Error ? erro.message : "";
  return msg.includes("codigoFrente") || msg.includes("codigo_frente") ? ["codigoFrente"] : [];
}

/** Traduz unicidade (P2002) e chave estrangeira (P2003) para as exceções da porta. */
async function traduzindo(acao: () => Promise<unknown>): Promise<void> {
  try {
    await acao();
  } catch (erro) {
    const codigo = codigoPrisma(erro);
    if (codigo === "P2002") throw new ConflitoDeUnicidade(camposDaUnicidade(erro));
    if (codigo === "P2003") throw new ConflitoDeDependencia();
    throw erro;
  }
}

const id = (v: string) => v as Id;
const idOuNull = (v: string | null) => (v === null ? null : (v as Id));

function conta(l: Prisma.ContaGetPayload<object>): Conta {
  return {
    id: id(l.id),
    tipo: l.tipo,
    nome: l.nome,
    nivelPortal: ehNivelPortal(l.nivelPortal) ? l.nivelPortal : null,
    codigoFrente: ehCodigoFrente(l.codigoFrente) ? l.codigoFrente : null,
    criadoEm: l.criadoEm,
    atualizadoEm: l.atualizadoEm,
  };
}

function oferta(l: Prisma.OfertaGetPayload<object>): Oferta {
  return {
    id: id(l.id),
    contaId: id(l.contaId),
    nome: l.nome,
    jornada: l.jornada,
    aquisicao: l.aquisicao,
    criadoEm: l.criadoEm,
    atualizadoEm: l.atualizadoEm,
  };
}

function campanha(l: Prisma.CampanhaGetPayload<object>): Campanha {
  return {
    id: id(l.id),
    contaId: id(l.contaId),
    ofertaId: id(l.ofertaId),
    nome: l.nome,
    criadoEm: l.criadoEm,
    atualizadoEm: l.atualizadoEm,
  };
}

function nicho(l: Prisma.NichoGetPayload<object>): Nicho {
  return { id: id(l.id), campanhaId: id(l.campanhaId), nome: l.nome, criadoEm: l.criadoEm, atualizadoEm: l.atualizadoEm };
}

function landing(l: Prisma.LandingGetPayload<object>): Landing {
  return {
    id: id(l.id),
    contaId: id(l.contaId),
    campanhaId: idOuNull(l.campanhaId),
    nichoId: idOuNull(l.nichoId),
    chaveId: idOuNull(l.chaveId),
    nome: l.nome,
    subdominio: l.subdominio,
    criadoEm: l.criadoEm,
    atualizadoEm: l.atualizadoEm,
  };
}

function chave(l: Prisma.ChaveFormularioGetPayload<object>): ChaveFormulario {
  return {
    id: id(l.id),
    valor: l.valor,
    rotulo: l.rotulo,
    jornada: l.jornada,
    contaId: id(l.contaId),
    ofertaId: id(l.ofertaId),
    campanhaId: idOuNull(l.campanhaId),
    nichoId: idOuNull(l.nichoId),
    filaId: idOuNull(l.filaId),
    estado: l.estado,
    ativadaEm: l.ativadaEm,
    criadoEm: l.criadoEm,
    atualizadoEm: l.atualizadoEm,
  };
}

export class RepositorioCatalogoPrisma implements RepositorioCatalogo {
  constructor(private readonly prisma: PrismaClient) {}

  private c(tx?: Transacao): Cliente {
    return tx ? obterTx(tx) : (this.prisma as unknown as Cliente);
  }

  private async paginar<L, T>(
    contar: () => Promise<number>,
    buscar: () => Promise<L[]>,
    mapear: (l: L) => T,
  ): Promise<Pagina<T>> {
    const [linhas, total] = await Promise.all([buscar(), contar()]);
    return { itens: linhas.map(mapear), total };
  }

  // Contas
  async buscarConta(i: Id, tx?: Transacao): Promise<Conta | null> {
    const l = await this.c(tx).conta.findUnique({ where: { id: i } });
    return l ? conta(l) : null;
  }
  async buscarContasPorIds(ids: readonly Id[], tx?: Transacao): Promise<Conta[]> {
    if (ids.length === 0) return [];
    const linhas = await this.c(tx).conta.findMany({ where: { id: { in: [...ids] } } });
    return linhas.map(conta);
  }
  async buscarContaPorNome(nome: string, tx?: Transacao): Promise<Conta | null> {
    const l = await this.c(tx).conta.findUnique({ where: { nome } });
    return l ? conta(l) : null;
  }
  async buscarContaPorCodigoFrente(codigo: string, tx?: Transacao): Promise<Conta | null> {
    const l = await this.c(tx).conta.findUnique({ where: { codigoFrente: codigo } });
    return l ? conta(l) : null;
  }
  async listarContas(o: Paginacao & { tipo?: TipoConta }, tx?: Transacao): Promise<Pagina<Conta>> {
    const where = o.tipo ? { tipo: o.tipo } : {};
    const c = this.c(tx);
    return this.paginar(
      () => c.conta.count({ where }),
      () => c.conta.findMany({ where, orderBy: ORDEM, take: o.limite, skip: o.deslocamento }),
      conta,
    );
  }
  async salvarConta(tx: Transacao, v: Conta): Promise<void> {
    const dados = {
      tipo: v.tipo,
      nome: v.nome,
      nivelPortal: v.nivelPortal,
      codigoFrente: v.codigoFrente,
      atualizadoEm: v.atualizadoEm,
    };
    await traduzindo(() =>
      obterTx(tx).conta.upsert({
        where: { id: v.id },
        create: { id: v.id, criadoEm: v.criadoEm, ...dados },
        update: dados,
      }),
    );
  }
  async removerConta(tx: Transacao, i: Id): Promise<void> {
    await traduzindo(() => obterTx(tx).conta.deleteMany({ where: { id: i } }));
  }

  // Ofertas
  async buscarOferta(i: Id, tx?: Transacao): Promise<Oferta | null> {
    const l = await this.c(tx).oferta.findUnique({ where: { id: i } });
    return l ? oferta(l) : null;
  }
  async buscarOfertasPorIds(ids: readonly Id[], tx?: Transacao): Promise<Oferta[]> {
    if (ids.length === 0) return [];
    const linhas = await this.c(tx).oferta.findMany({ where: { id: { in: [...ids] } } });
    return linhas.map(oferta);
  }
  async buscarOfertaPorNome(contaId: Id, nome: string, tx?: Transacao): Promise<Oferta | null> {
    const l = await this.c(tx).oferta.findUnique({ where: { contaId_nome: { contaId, nome } } });
    return l ? oferta(l) : null;
  }
  async listarOfertas(o: Paginacao & { contaId?: Id }, tx?: Transacao): Promise<Pagina<Oferta>> {
    const where = o.contaId ? { contaId: o.contaId } : {};
    const c = this.c(tx);
    return this.paginar(
      () => c.oferta.count({ where }),
      () => c.oferta.findMany({ where, orderBy: ORDEM, take: o.limite, skip: o.deslocamento }),
      oferta,
    );
  }
  async salvarOferta(tx: Transacao, v: Oferta): Promise<void> {
    const dados = { nome: v.nome, aquisicao: v.aquisicao, atualizadoEm: v.atualizadoEm };
    await traduzindo(() =>
      obterTx(tx).oferta.upsert({
        where: { id: v.id },
        create: { id: v.id, contaId: v.contaId, jornada: v.jornada, criadoEm: v.criadoEm, ...dados },
        update: dados,
      }),
    );
  }
  async removerOferta(tx: Transacao, i: Id): Promise<void> {
    await traduzindo(() => obterTx(tx).oferta.deleteMany({ where: { id: i } }));
  }

  // Campanhas
  async buscarCampanha(i: Id, tx?: Transacao): Promise<Campanha | null> {
    const l = await this.c(tx).campanha.findUnique({ where: { id: i } });
    return l ? campanha(l) : null;
  }
  async listarCampanhas(o: Paginacao & { ofertaId?: Id }, tx?: Transacao): Promise<Pagina<Campanha>> {
    const where = o.ofertaId ? { ofertaId: o.ofertaId } : {};
    const c = this.c(tx);
    return this.paginar(
      () => c.campanha.count({ where }),
      () => c.campanha.findMany({ where, orderBy: ORDEM, take: o.limite, skip: o.deslocamento }),
      campanha,
    );
  }
  async salvarCampanha(tx: Transacao, v: Campanha): Promise<void> {
    const dados = { nome: v.nome, atualizadoEm: v.atualizadoEm };
    await traduzindo(() =>
      obterTx(tx).campanha.upsert({
        where: { id: v.id },
        create: { id: v.id, contaId: v.contaId, ofertaId: v.ofertaId, criadoEm: v.criadoEm, ...dados },
        update: dados,
      }),
    );
  }
  async removerCampanha(tx: Transacao, i: Id): Promise<void> {
    await traduzindo(() => obterTx(tx).campanha.deleteMany({ where: { id: i } }));
  }

  // Nichos
  async buscarNicho(i: Id, tx?: Transacao): Promise<Nicho | null> {
    const l = await this.c(tx).nicho.findUnique({ where: { id: i } });
    return l ? nicho(l) : null;
  }
  async listarNichos(o: Paginacao & { campanhaId?: Id }, tx?: Transacao): Promise<Pagina<Nicho>> {
    const where = o.campanhaId ? { campanhaId: o.campanhaId } : {};
    const c = this.c(tx);
    return this.paginar(
      () => c.nicho.count({ where }),
      () => c.nicho.findMany({ where, orderBy: ORDEM, take: o.limite, skip: o.deslocamento }),
      nicho,
    );
  }
  async salvarNicho(tx: Transacao, v: Nicho): Promise<void> {
    const dados = { nome: v.nome, atualizadoEm: v.atualizadoEm };
    await traduzindo(() =>
      obterTx(tx).nicho.upsert({
        where: { id: v.id },
        create: { id: v.id, campanhaId: v.campanhaId, criadoEm: v.criadoEm, ...dados },
        update: dados,
      }),
    );
  }
  async removerNicho(tx: Transacao, i: Id): Promise<void> {
    await traduzindo(() => obterTx(tx).nicho.deleteMany({ where: { id: i } }));
  }

  // Landings
  async buscarLanding(i: Id, tx?: Transacao): Promise<Landing | null> {
    const l = await this.c(tx).landing.findUnique({ where: { id: i } });
    return l ? landing(l) : null;
  }
  async listarLandings(o: Paginacao & { contaId?: Id }, tx?: Transacao): Promise<Pagina<Landing>> {
    const where = o.contaId ? { contaId: o.contaId } : {};
    const c = this.c(tx);
    return this.paginar(
      () => c.landing.count({ where }),
      () => c.landing.findMany({ where, orderBy: ORDEM, take: o.limite, skip: o.deslocamento }),
      landing,
    );
  }
  async salvarLanding(tx: Transacao, v: Landing): Promise<void> {
    const dados = { nome: v.nome, subdominio: v.subdominio, chaveId: v.chaveId, atualizadoEm: v.atualizadoEm };
    await traduzindo(() =>
      obterTx(tx).landing.upsert({
        where: { id: v.id },
        create: {
          id: v.id,
          contaId: v.contaId,
          campanhaId: v.campanhaId,
          nichoId: v.nichoId,
          criadoEm: v.criadoEm,
          ...dados,
        },
        update: dados,
      }),
    );
  }
  async removerLanding(tx: Transacao, i: Id): Promise<void> {
    await traduzindo(() => obterTx(tx).landing.deleteMany({ where: { id: i } }));
  }

  // Chaves de formulário
  async buscarChave(i: Id, tx?: Transacao): Promise<ChaveFormulario | null> {
    const l = await this.c(tx).chaveFormulario.findUnique({ where: { id: i } });
    return l ? chave(l) : null;
  }
  async buscarChavePorValor(valor: string, tx?: Transacao): Promise<ChaveFormulario | null> {
    const l = await this.c(tx).chaveFormulario.findUnique({ where: { valor } });
    return l ? chave(l) : null;
  }
  async listarChaves(
    o: Paginacao & { ofertaId?: Id; estado?: EstadoChave },
    tx?: Transacao,
  ): Promise<Pagina<ChaveFormulario>> {
    const where = {
      ...(o.ofertaId ? { ofertaId: o.ofertaId } : {}),
      ...(o.estado ? { estado: o.estado } : {}),
    };
    const c = this.c(tx);
    return this.paginar(
      () => c.chaveFormulario.count({ where }),
      () => c.chaveFormulario.findMany({ where, orderBy: ORDEM, take: o.limite, skip: o.deslocamento }),
      chave,
    );
  }
  async chavesAtivasDaFila(filaId: Id, tx?: Transacao): Promise<Array<{ jornada: Jornada; contaId: Id }>> {
    const linhas = await this.c(tx).chaveFormulario.findMany({
      where: { filaId, estado: "ATIVA" },
      select: { jornada: true, contaId: true },
      orderBy: ORDEM,
    });
    return linhas.map((l) => ({ jornada: l.jornada, contaId: l.contaId as Id }));
  }
  async salvarChave(tx: Transacao, v: ChaveFormulario): Promise<void> {
    // Valor, jornada, conta, oferta, campanha e nicho só entram na criação: nunca mudam.
    const dados = {
      rotulo: v.rotulo,
      filaId: v.filaId,
      estado: v.estado,
      ativadaEm: v.ativadaEm,
      atualizadoEm: v.atualizadoEm,
    };
    await traduzindo(() =>
      obterTx(tx).chaveFormulario.upsert({
        where: { id: v.id },
        create: {
          id: v.id,
          valor: v.valor,
          jornada: v.jornada,
          contaId: v.contaId,
          ofertaId: v.ofertaId,
          campanhaId: v.campanhaId,
          nichoId: v.nichoId,
          criadoEm: v.criadoEm,
          ...dados,
        },
        update: dados,
      }),
    );
  }
  async removerChave(tx: Transacao, i: Id): Promise<void> {
    await traduzindo(() => obterTx(tx).chaveFormulario.deleteMany({ where: { id: i } }));
  }

  async travarSeed(tx: Transacao): Promise<void> {
    await obterTx(tx).$executeRaw`SELECT pg_advisory_xact_lock(${CHAVE_TRAVA_SEED})`;
  }

  async seedAplicado(versao: number, tx: Transacao): Promise<boolean> {
    return (await obterTx(tx).seedCatalogo.findUnique({ where: { versao } })) !== null;
  }

  async registrarSeed(tx: Transacao, versao: number, aplicadoEm: Date): Promise<void> {
    await traduzindo(() => obterTx(tx).seedCatalogo.create({ data: { versao, aplicadoEm } }));
  }
}
