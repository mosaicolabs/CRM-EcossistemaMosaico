import type { Id, Transacao } from "@mosaico-crm/kernel";
import type { Etapa, Funil } from "../dominio/funil.js";
import type { Lead } from "../dominio/lead.js";
import type { ContagemPorCategoria } from "../dominio/metricas.js";
import type { Jornada } from "../dominio/tipos.js";

/**
 * Repositório de funis, etapas e do esqueleto de leads (schema `atendimento`). Leituras aceitam
 * `tx` opcional. Gravações que violam unicidade (segundo funil padrão, segundo funil da mesma
 * conta ou campanha, nome de etapa repetido no funil) lançam `ConflitoDeUnicidade`.
 */
/**
 * Campos fechados do formulário de afiliado e o sinal "morno", como a Fase 2 os lê (para a nota).
 * Nenhum dado pessoal (nome, contato, cidade, indicação) entra aqui.
 */
export interface DadosAfiliadoLido {
  vendas: string | null;
  segmentos: string[];
  pagamento: string | null;
  comoConheceu: string | null;
  /** `true` quando há o sinal "morno" (interesse gravado). */
  interesse: boolean;
}

export interface RepositorioFunis {
  buscarFunil(id: Id, tx?: Transacao): Promise<Funil | null>;
  buscarFunilPadrao(tx?: Transacao): Promise<Funil | null>;
  /** Funil próprio da conta (escopo `CONTA`). */
  buscarFunilDaConta(contaId: Id, tx?: Transacao): Promise<Funil | null>;
  /** Funil próprio da campanha (escopo `CAMPANHA`). */
  buscarFunilDaCampanha(campanhaId: Id, tx?: Transacao): Promise<Funil | null>;
  listarFunis(opcoes: { limite: number; deslocamento: number }, tx?: Transacao): Promise<{ itens: Funil[]; total: number }>;
  /** Cria o funil com as etapas dele. */
  criarFunil(tx: Transacao, funil: Funil): Promise<void>;
  /** Atualiza só os dados do funil (nome, atualizadoEm); etapas têm os métodos próprios. */
  atualizarFunil(tx: Transacao, funil: Funil): Promise<void>;
  /** Exclui o funil e as etapas (o chamador garante que não há leads). */
  excluirFunil(tx: Transacao, id: Id): Promise<void>;
  /** Trava a linha do funil até o fim da transação (mudanças de etapas não se cruzam). */
  travarFunil(tx: Transacao, id: Id): Promise<void>;

  buscarEtapa(id: Id, tx?: Transacao): Promise<Etapa | null>;
  /** Cria ou atualiza a etapa. */
  salvarEtapa(tx: Transacao, etapa: Etapa): Promise<void>;
  excluirEtapa(tx: Transacao, id: Id): Promise<void>;
  /**
   * Trava a etapa: `compartilhado` ao mover um lead para ela (impede a exclusão concorrente),
   * `exclusivo` ao excluí-la ou mudar a categoria.
   */
  travarEtapa(tx: Transacao, id: Id, modo: "compartilhado" | "exclusivo"): Promise<void>;
  contarLeadsNaEtapa(etapaId: Id, tx?: Transacao): Promise<number>;
  contarLeadsNoFunil(funilId: Id, tx?: Transacao): Promise<number>;
  /** Ids dos leads na etapa, travados até o fim da transação. */
  leadsNaEtapa(tx: Transacao, etapaId: Id): Promise<Id[]>;

  buscarLead(id: Id, tx?: Transacao): Promise<Lead | null>;
  /** Campos fechados do afiliado do lead (linha de `lead_afiliado`); `null` se não há linha. */
  buscarDadosAfiliado(leadId: Id, tx?: Transacao): Promise<DadosAfiliadoLido | null>;
  /** Trava a linha do lead até o fim da transação. */
  travarLead(tx: Transacao, id: Id): Promise<void>;
  /**
   * Cria ou atualiza o lead (base comum). Na criação, também grava a linha da tabela da jornada
   * (`lead_afiliado`, `lead_empresa` ou `lead_comprador`).
   */
  salvarLead(tx: Transacao, lead: Lead): Promise<void>;

  /** Contagem de leads por jornada e categoria base da etapa atual, com filtro opcional de conta. */
  contarLeadsPorJornadaECategoria(
    filtro: { contaId?: Id; jornada?: Jornada },
    tx?: Transacao,
  ): Promise<ContagemPorCategoria[]>;
}
