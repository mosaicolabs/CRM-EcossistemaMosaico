import { falha, ok, type Id, type Resultado } from "@mosaico-crm/kernel";
import type { CategoriaBase } from "../dominio/funil.js";
import type { Jornada } from "../dominio/tipos.js";
import { rotuloDoResponsavel } from "@mosaico-crm/contracts";
import { jornadasDoEscopo, visibilidadeDe } from "./permissao-lead.js";
import type { AtorAtendimento, DependenciasAtendimento, NomesDoCatalogo } from "./portas.js";
import type { AtribuicoesDoLead, FiltroContatos } from "./portas-trabalho.js";
import type { SituacaoDeAvaliacao, SituacoesDeAvaliacao } from "./portas-situacoes.js";

/** Tamanho fixo da página de contatos (o servidor decide; a tela só navega). */
export const LIMITE_CONTATOS = 20;

/** Um contato da lista. `nome` e `responsavel` são dados pessoais: só na resposta, nunca em log ou URL. */
export interface ItemContato {
  leadId: Id;
  nome: string | null;
  rotuloSecundario: string | null;
  conta: string;
  oferta: string;
  etapa: { nome: string; categoriaBase: CategoriaBase };
  responsavel: string | null;
  ultimaAtividadeEm: Date;
  origem: string | null;
  /** Só na jornada AFILIADO (`SEM_AVALIACAO` quando não há avaliação); `null` nas outras. */
  situacaoAvaliacao: SituacaoDeAvaliacao | null;
}

export interface ConsultaDeContatos extends Omit<FiltroContatos, "leadIds" | "excluirLeadIds"> {
  pagina: number;
  /** Só AFILIADO: a situação da avaliação do lead (`SEM_AVALIACAO` = o lead não tem avaliação). */
  situacaoAvaliacao?: SituacaoDeAvaliacao;
  /** Só AFILIADO: aprovados (aguardando liberação ou liberados) com direcionamento vigente para a conta. */
  contaDirecionadaId?: Id;
}

/** Restrição de ids que o filtro de avaliação impõe à busca; `null` = nenhum lead pode casar. */
type RestricaoDeAvaliacao = { leadIds?: Id[]; excluirLeadIds?: Id[] } | null;

export interface PaginaDeContatos {
  itens: ItemContato[];
  total: number;
  pagina: number;
}

const unicos = (ids: (Id | null)[]): Id[] => [...new Set(ids.filter((i): i is Id => i !== null))];

/** Cidade/UF do afiliado, empresa do lead de empresa; o comprador mostra a conta (preenchida pelo caso de uso). */
function rotuloDaJornada(jornada: Jornada, linha: { cidade: string | null; uf: string | null; empresa: string | null }): string | null {
  if (jornada === "AFILIADO") {
    if (linha.cidade && linha.uf) return `${linha.cidade}/${linha.uf}`;
    return linha.cidade ?? linha.uf ?? null;
  }
  if (jornada === "EMPRESA") return linha.empresa;
  return null;
}

/**
 * Busca de contatos por jornada (plano 004, Tarefa G). A visibilidade é a da fila (`visibilidadeDe`,
 * um só lugar), a jornada pedida tem de estar no escopo do ator e o filtro roda no banco. Os nomes
 * de conta, oferta e responsável vêm do catálogo e do `acesso` pelas portas. Não audita nem loga:
 * o texto da busca não sai daqui.
 */
export class BuscarContatos<U extends { id: Id; nome: string }> {
  constructor(
    private readonly deps: DependenciasAtendimento<U>,
    private readonly atribuicoes: AtribuicoesDoLead,
    private readonly catalogo: NomesDoCatalogo,
    private readonly situacoes: SituacoesDeAvaliacao,
  ) {}

  /**
   * Restrição de ids do filtro de avaliação, pela porta. Sem filtro, `{}`. "Sem avaliação" é o
   * complemento de quem tem avaliação; aprovados por conta não existem sem lead com avaliação.
   */
  private async restricaoDeAvaliacao(
    situacao: SituacaoDeAvaliacao | undefined,
    conta: Id | undefined,
  ): Promise<RestricaoDeAvaliacao> {
    if (situacao === undefined && conta === undefined) return {};
    if (situacao === "SEM_AVALIACAO") {
      if (conta !== undefined) return null; // sem avaliação não há direcionamento
      return { excluirLeadIds: await this.situacoes.leadsPorFiltro({}) };
    }
    const leadIds = await this.situacoes.leadsPorFiltro({
      ...(situacao !== undefined ? { situacao } : {}),
      ...(conta !== undefined ? { contaDirecionadaId: conta } : {}),
    });
    return leadIds.length === 0 ? null : { leadIds };
  }

  async buscar(ator: AtorAtendimento, consulta: ConsultaDeContatos): Promise<Resultado<PaginaDeContatos>> {
    const { deps } = this;
    const vis = await visibilidadeDe(deps, ator);
    if (!vis.ok) return vis;
    const jornadas = await jornadasDoEscopo(deps, vis.valor);
    if (!jornadas.includes(consulta.jornada)) {
      return falha("SEM_PERMISSAO", "Sem permissão para esta jornada.");
    }
    const { pagina, situacaoAvaliacao, contaDirecionadaId, ...filtro } = consulta;
    const comAvaliacao = situacaoAvaliacao !== undefined || contaDirecionadaId !== undefined;
    if (comAvaliacao && filtro.jornada !== "AFILIADO") {
      // O contrato já recusa; aqui vale também para quem chama o caso de uso direto.
      return falha("VALIDACAO", "Filtro de avaliação só vale para a jornada AFILIADO.", { campo: "situacaoAvaliacao" });
    }
    const restricao = await this.restricaoDeAvaliacao(situacaoAvaliacao, contaDirecionadaId);
    if (restricao === null) return ok({ itens: [], total: 0, pagina });

    const pedido = await deps.trabalho.buscarContatos({ ...filtro, ...restricao }, vis.valor, {
      limite: LIMITE_CONTATOS,
      deslocamento: (pagina - 1) * LIMITE_CONTATOS,
    });
    // Situação só na jornada AFILIADO: uma consulta à porta para a página inteira (sem uma por lead).
    const situacaoDosLeads =
      filtro.jornada === "AFILIADO" ? await this.situacoes.situacoesPorLeads(pedido.itens.map((l) => l.leadId)) : null;

    const nomes = await this.catalogo.nomes({
      contas: unicos(pedido.itens.map((l) => l.contaId)),
      campanhas: [],
      nichos: [],
      ofertas: unicos(pedido.itens.map((l) => l.ofertaId)),
    });
    const nomeConta = new Map(nomes.contas.map((c) => [c.id, c.nome]));
    const nomeOferta = new Map(nomes.ofertas.map((o) => [o.id, o.nome]));

    // Nome de usuário só para quem gerencia usuários (regra da fila); os demais veem "Você" ou "Outra pessoa".
    const podeVerNomes = deps.autorizacao.podeVerNomesDeUsuarios(ator);
    const nomeDeUsuario = new Map<Id, string>();
    if (podeVerNomes) {
      for (const usuario of await deps.usuarios.buscarVarios(unicos(pedido.itens.map((l) => l.responsavelId)))) {
        nomeDeUsuario.set(usuario.id, usuario.nome);
      }
    }

    // Atribuições das linhas da página numa consulta só (sem uma por lead).
    const atribuicoesPorLead = await this.atribuicoes.doLeads(pedido.itens.map((l) => l.leadId));

    const itens: ItemContato[] = [];
    for (const linha of pedido.itens) {
      const atribuicoes = atribuicoesPorLead.get(linha.leadId) ?? [];
      const maisRecente = [...atribuicoes].sort((a, b) => b.recebidoEm.getTime() - a.recebidoEm.getTime())[0];
      const conta = nomeConta.get(linha.contaId) ?? "—";
      itens.push({
        leadId: linha.leadId,
        nome: linha.nome,
        rotuloSecundario: filtro.jornada === "COMPRADOR_PARCEIRO" ? conta : rotuloDaJornada(filtro.jornada, linha),
        conta,
        oferta: nomeOferta.get(linha.ofertaId) ?? "—",
        etapa: { nome: linha.etapaNome, categoriaBase: linha.categoriaBase },
        responsavel:
          linha.responsavelId === null
            ? null
            : rotuloDoResponsavel({
                responsavelId: linha.responsavelId,
                atorId: ator.id,
                podeVerNomes,
                nomeDe: (id) => nomeDeUsuario.get(id as Id) ?? null,
              }),
        ultimaAtividadeEm: linha.ultimaAtividadeEm,
        origem: maisRecente?.origem ?? null,
        situacaoAvaliacao: situacaoDosLeads ? (situacaoDosLeads.get(linha.leadId) ?? "SEM_AVALIACAO") : null,
      });
    }
    return ok({ itens, total: pedido.total, pagina });
  }
}
