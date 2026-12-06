import type { Id, Transacao } from "@mosaico-crm/kernel";
import type { ContatoDoLead, DetalhesDoLead, ItemHistorico } from "../dominio/entrada.js";
import type { Jornada } from "../dominio/tipos.js";

/**
 * Entradas de leads pela captação (T1.4): contato normalizado, dados da jornada, histórico de
 * entradas e o aviso "possível mesmo contato". Leituras aceitam `tx` opcional.
 */
export interface RepositorioEntradas {
  /**
   * Serializa, até o fim da transação, as entradas com o mesmo telefone ou e-mail (travas
   * consultivas, sempre na mesma ordem). Sem isso, dois envios simultâneos do mesmo contato
   * criariam dois leads, ou perderiam o aviso entre jornadas.
   */
  travarContato(tx: Transacao, contato: ContatoDoLead): Promise<void>;
  /** Lead da mesma jornada e conta com o mesmo telefone OU o mesmo e-mail (D6), o mais antigo. */
  leadDoContato(tx: Transacao, jornada: Jornada, contaId: Id, contato: ContatoDoLead): Promise<Id | null>;
  /** Outros leads com o mesmo telefone ou e-mail, exceto `excetoLeadId`. */
  outrosLeadsDoContato(tx: Transacao, contato: ContatoDoLead, excetoLeadId: Id): Promise<Id[]>;
  /** Grava o contato e os dados da jornada do lead (a linha da jornada já existe). */
  salvarEntrada(
    tx: Transacao,
    lead: { id: Id; jornada: Jornada; contaId: Id },
    contato: ContatoDoLead,
    detalhes: DetalhesDoLead,
  ): Promise<void>;
  /** Grava o aviso nos dois sentidos (idempotente). */
  vincularMesmoContato(tx: Transacao, leadId: Id, outroLeadId: Id, em: Date): Promise<void>;
  registrarHistorico(tx: Transacao, item: ItemHistorico): Promise<void>;
  historicoDoLead(leadId: Id, tx?: Transacao): Promise<ItemHistorico[]>;
  possiveisMesmoContato(leadId: Id, tx?: Transacao): Promise<Id[]>;
}
