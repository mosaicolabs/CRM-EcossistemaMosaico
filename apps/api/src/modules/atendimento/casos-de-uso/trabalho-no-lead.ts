import { falha, ok, type Id, type Resultado } from "@mosaico-crm/kernel";
import { ACOES_AUDITORIA_ATENDIMENTO as ACOES } from "../dominio/auditoria.js";
import { montarLinha, novaNota, type ItemLinha, type NotaLead } from "../dominio/trabalho.js";
import { controleDaEtapa, type ControleDaEtapa } from "../dominio/entrega.js";
import { leadVisivel, type Visibilidade } from "../dominio/visibilidade.js";
import type { Funil } from "../dominio/funil.js";
import type { Jornada } from "../dominio/tipos.js";
import type { Tarefa } from "../dominio/tarefa.js";
import { auditar } from "./comum.js";
import { acessoAoLead, jornadasDoEscopo, leadNaoEncontrado, visibilidadeDe } from "./permissao-lead.js";
import type { AtorAtendimento, DependenciasAtendimento, NomesDoCatalogo, Pagina, Paginacao, RotuloDoCatalogo } from "./portas.js";
import type { AtribuicaoDoLead, AtribuicoesDoLead, DadosDoLead, FiltroLeads, LeadResumo } from "./portas-trabalho.js";

/**
 * `Linha.do(leadId) -> Item[]`: a linha do tempo única do lead, com todos os tipos (recebimento e
 * reenvios, atribuição e redistribuição, etapa, nota, tarefa criada/concluída/cancelada), do mais
 * antigo para o mais novo. Lead fora da visibilidade → `NAO_ENCONTRADO`.
 */
export class Linha<U extends { id: Id }> {
  constructor(private readonly deps: DependenciasAtendimento<U>) {}

  async do(leadId: Id, ator: AtorAtendimento): Promise<Resultado<ItemLinha[]>> {
    const { deps } = this;
    const lead = await deps.funis.buscarLead(leadId);
    const acesso = await acessoAoLead(deps, ator, lead, { paraEscrever: false });
    if (!acesso.ok) return acesso;
    const [historico, movimentos, notas, tarefas] = await Promise.all([
      deps.entradas.historicoDoLead(leadId),
      deps.trabalho.movimentosDoLead(leadId),
      deps.trabalho.notasDoLead(leadId),
      deps.trabalho.tarefasDoLead(leadId),
    ]);
    return ok(montarLinha({ historico, movimentos, notas, tarefas }));
  }
}

/** Aviso "possível mesmo contato" na ficha, sem vazar o que o leitor não enxerga. */
export interface AvisoMesmoContato {
  /** Ids dos outros registros que o leitor enxerga (link na ficha). */
  visiveis: Id[];
  /** Há registro relacionado fora da visibilidade do leitor (só o aviso, sem id). */
  haOutrosRelacionados: boolean;
}

export interface FichaDoLead {
  lead: LeadResumo;
  motivoPerda: string | null;
  dados: DadosDoLead;
  atribuicoes: AtribuicaoDoLead[];
  tarefaAberta: Tarefa | null;
  possivelMesmoContato: AvisoMesmoContato;
  /** Data da entrega ao parceiro (`null` sem entrega). */
  entregueEm: Date | null;
  /** Quem move a etapa agora (plano 006, D10): depende do nível atual da conta, lido na hora. */
  controleEtapa: ControleDaEtapa;
}

/** Etapa com o funil dela, para o filtro e a coluna de etapa da fila. */
export interface RotuloDeEtapa {
  id: Id;
  nome: string;
  categoriaBase: Funil["etapas"][number]["categoriaBase"];
  funilId: Id;
  funilNome: string;
}

/**
 * Rótulos dos filtros da fila, só dentro da visibilidade de quem chama. `escopo` diz o alcance
 * (o gestor de parceiro com mais de uma conta vê o seletor das contas dele, D7).
 */
export interface RotulosDaFila {
  escopo: Visibilidade["tipo"];
  /** A jornada fixa do gestor de afiliados; `null` nos demais escopos. */
  jornada: Jornada | null;
  /** Jornadas que o perfil alcança (abas de Contatos). */
  jornadas: Jornada[];
  contas: RotuloDoCatalogo[];
  campanhas: RotuloDoCatalogo[];
  nichos: RotuloDoCatalogo[];
  etapas: RotuloDeEtapa[];
}

const porNome = (a: { nome: string }, b: { nome: string }) => a.nome.localeCompare(b.nome, "pt-BR");

/** Fila de leads (filtros da T1.7) e ficha do lead, sempre filtradas pela visibilidade no servidor. */
export class ConsultaLeads<U extends { id: Id }> {
  constructor(
    private readonly deps: DependenciasAtendimento<U>,
    private readonly atribuicoes: AtribuicoesDoLead,
    private readonly catalogo: NomesDoCatalogo,
  ) {}

  /**
   * Nomes para os filtros e colunas da fila (T1.7), sem sair da visibilidade: o CEO recebe o
   * catálogo e os funis inteiros; os demais, só o que os leads visíveis usam, mais as contas da
   * carteira (gestor de parceiro) ou das filas em que está (atendente). Sem dado pessoal.
   */
  async rotulosDaFila(ator: AtorAtendimento): Promise<Resultado<RotulosDaFila>> {
    const { deps } = this;
    const vis = await visibilidadeDe(deps, ator);
    if (!vis.ok) return vis;
    const v = vis.valor;
    let funis: Funil[];
    let pedido: { contas: Id[] | null; campanhas: Id[] | null; nichos: Id[] | null };
    if (v.tipo === "TUDO") {
      funis = [];
      for (let deslocamento = 0; deslocamento < 2000; deslocamento += 200) {
        const p = await deps.funis.listarFunis({ limite: 200, deslocamento });
        funis.push(...p.itens);
        if (deslocamento + 200 >= p.total) break;
      }
      pedido = { contas: null, campanhas: null, nichos: null };
    } else {
      const ids = await deps.trabalho.idsDosLeadsVisiveis(v);
      const contas = new Set(ids.contaIds);
      if (v.tipo === "CONTAS") for (const c of v.contaIds) contas.add(c);
      if (v.tipo === "FILAS") {
        for (const filaId of v.filaIds) for (const c of (await deps.repo.buscarFila(filaId))?.contas ?? []) contas.add(c);
      }
      funis = [];
      for (const funilId of ids.funilIds) {
        const f = await deps.funis.buscarFunil(funilId);
        if (f) funis.push(f);
      }
      pedido = { contas: [...contas], campanhas: ids.campanhaIds, nichos: ids.nichoIds };
    }
    const nomes = await this.catalogo.nomes(pedido);
    const etapas = funis
      .sort(porNome)
      .flatMap((f) => f.etapas.map((e) => ({ id: e.id, nome: e.nome, categoriaBase: e.categoriaBase, funilId: f.id, funilNome: f.nome })));
    return ok({
      escopo: v.tipo,
      jornada: v.tipo === "JORNADA" ? v.jornada : null,
      jornadas: await jornadasDoEscopo(deps, v),
      contas: nomes.contas.sort(porNome),
      campanhas: nomes.campanhas.sort(porNome),
      nichos: nomes.nichos.sort(porNome),
      etapas,
    });
  }

  /** Paginada; o filtro de visibilidade vai junto para o banco (nada de filtrar na memória). */
  async listar(
    ator: AtorAtendimento,
    filtro: FiltroLeads,
    paginacao: Paginacao,
    instante: Date,
  ): Promise<Resultado<Pagina<LeadResumo>>> {
    const vis = await visibilidadeDe(this.deps, ator);
    if (!vis.ok) return vis;
    return ok(await this.deps.trabalho.listarLeads(filtro, vis.valor, paginacao, instante));
  }

  /**
   * O funil do lead com as etapas, para a tela mover a etapa (T1.7). Mesma visibilidade da ficha:
   * lead fora do alcance → `NAO_ENCONTRADO`. Sem dado pessoal (só nomes de etapa), sem auditoria.
   */
  async funilDoLead(leadId: Id, ator: AtorAtendimento): Promise<Resultado<Funil>> {
    const { deps } = this;
    const lead = await deps.funis.buscarLead(leadId);
    const acesso = await acessoAoLead(deps, ator, lead, { paraEscrever: false });
    if (!acesso.ok) return acesso;
    if (!lead) return leadNaoEncontrado();
    const funil = await deps.funis.buscarFunil(lead.funilId);
    if (!funil) return leadNaoEncontrado();
    return ok(funil);
  }

  /**
   * Ficha do lead: resumo, dados da jornada e contato, atribuições, tarefa aberta e o aviso
   * "possível mesmo contato" (o id do outro registro só se o leitor também o enxerga; nunca funde).
   * A leitura de dados pessoais fica na auditoria (só ids).
   */
  async ficha(leadId: Id, ator: AtorAtendimento, contexto: { requestId: string }, instante: Date): Promise<Resultado<FichaDoLead>> {
    const { deps } = this;
    const lead = await deps.funis.buscarLead(leadId);
    const acesso = await acessoAoLead(deps, ator, lead, { paraEscrever: false });
    if (!acesso.ok) return acesso;
    if (!lead) return leadNaoEncontrado();
    const resumo = await deps.trabalho.resumoDoLead(leadId, instante);
    if (!resumo) return leadNaoEncontrado();

    const visiveis: Id[] = [];
    let haOutrosRelacionados = false;
    for (const outroId of await deps.entradas.possiveisMesmoContato(leadId)) {
      const outro = await deps.funis.buscarLead(outroId);
      if (outro && leadVisivel(acesso.valor, outro)) visiveis.push(outroId);
      else haOutrosRelacionados = true;
    }
    const [dados, atribuicoes, tarefaAberta, nivelPortal] = await Promise.all([
      deps.trabalho.dadosDoLead(leadId),
      this.atribuicoes.doLead(leadId),
      deps.distribuicao.tarefaAbertaDoLead(leadId),
      lead.entregueEm === null ? Promise.resolve(null) : deps.contas.nivelPortal(lead.contaId),
    ]);
    await deps.uow.executar(async (tx) => {
      await auditar(deps.auditoria, tx, ator, ACOES.leadVisualizado, { tipo: "lead", id: leadId }, contexto.requestId);
      return ok(null);
    });
    return ok({
      lead: resumo,
      motivoPerda: lead.motivoPerda,
      dados,
      atribuicoes,
      tarefaAberta,
      possivelMesmoContato: { visiveis, haOutrosRelacionados },
      entregueEm: lead.entregueEm,
      controleEtapa: controleDaEtapa(lead, nivelPortal),
    });
  }
}

/** Notas do lead (texto livre; nunca em log, evento, auditoria ou URL). */
export class Notas<U extends { id: Id }> {
  constructor(private readonly deps: DependenciasAtendimento<U>) {}

  async adicionar(leadId: Id, texto: string, ator: AtorAtendimento, contexto: { requestId: string }): Promise<Resultado<NotaLead>> {
    const { deps } = this;
    if (typeof texto !== "string") return falha("VALIDACAO", "Escreva a nota.", { campo: "texto" });
    return deps.uow.executar(async (tx) => {
      // Trava o lead: a nota não entra num lead que está sendo redistribuído ao mesmo tempo.
      await deps.funis.travarLead(tx, leadId);
      const lead = await deps.funis.buscarLead(leadId, tx);
      const acesso = await acessoAoLead(deps, ator, lead, { paraEscrever: true, tx });
      if (!acesso.ok) return acesso;
      const nota = novaNota({ leadId, autorId: ator.id, texto }, deps.relogio);
      if (!nota.ok) return nota;
      await deps.trabalho.salvarNota(tx, nota.valor);
      await auditar(deps.auditoria, tx, ator, ACOES.notaAdicionada, { tipo: "lead", id: leadId }, contexto.requestId, {
        notaId: nota.valor.id,
      });
      return ok(nota.valor);
    });
  }
}
