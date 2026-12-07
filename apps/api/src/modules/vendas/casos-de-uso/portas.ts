import type { Id, Transacao } from "@mosaico-crm/kernel";
import type { Venda } from "../dominio/venda.js";

/** Conflito de unicidade vindo do banco (venda ativa já existe para o lead). */
export class ConflitoDeUnicidadeVenda extends Error {
  constructor() {
    super("conflito de unicidade de venda");
    this.name = "ConflitoDeUnicidadeVenda";
  }
}

/** Repositório das vendas (schema `vendas`). Gravações aceitam a transação de quem chama. */
export interface RepositorioVendas {
  /** Lança `ConflitoDeUnicidadeVenda` se o lead já tem venda REGISTRADA. */
  registrar(tx: Transacao, venda: Venda): Promise<void>;
  /** Venda REGISTRADA do lead, se houver. */
  buscarAtivaDoLead(leadId: Id, tx?: Transacao): Promise<Venda | null>;
  salvar(tx: Transacao, venda: Venda): Promise<void>;
}

/** Auditoria: só ids e enums nos metadados (nunca o motivo). */
export interface AuditoriaVendas {
  registrar(
    tx: Transacao,
    r: {
      atorId: Id | "sistema";
      acao: string;
      alvoTipo: string;
      alvoId: Id;
      requestId: string;
      metadados?: Record<string, string>;
    },
  ): Promise<void>;
}
