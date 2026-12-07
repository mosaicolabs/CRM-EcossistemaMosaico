import { falha, type Id, type Resultado, type Transacao } from "@mosaico-crm/kernel";
import { acessoAoLead } from "../casos-de-uso/permissao-lead.js";
import type { DependenciasAtendimento } from "../casos-de-uso/portas.js";
import type { DadosAfiliadoLido } from "../casos-de-uso/portas-funis.js";
import type { Jornada } from "../dominio/tipos.js";

/** O mínimo de um lead para outro módulo decidir: id, jornada e conta. Nenhum dado pessoal. */
export interface LeadLido {
  id: Id;
  jornada: Jornada;
  contaId: Id;
}

/**
 * Leitura PÚBLICA de um lead para outros módulos (API pública do `atendimento`, usada pelo
 * `afiliados` na Fase 2). Relê o usuário no banco e aplica a MESMA visibilidade da ficha
 * (`acessoAoLead`): lead inexistente ou fora do alcance responde `NAO_ENCONTRADO`, sem revelar que
 * existe. Não expõe o repositório nem devolve dado pessoal.
 */
export class LeitorDeLeads<U extends { id: Id }> {
  constructor(private readonly deps: Pick<DependenciasAtendimento<U>, "funis" | "repo" | "autorizacao" | "usuarios">) {}

  async lerLead(ator: { readonly id: Id }, leadId: Id, tx?: Transacao): Promise<Resultado<LeadLido>> {
    const usuario = await this.deps.usuarios.buscar(ator.id, tx);
    if (!usuario) return falha("NAO_ENCONTRADO", "Lead não encontrado.");
    const lead = await this.deps.funis.buscarLead(leadId, tx);
    const acesso = await acessoAoLead(this.deps, usuario, lead, { paraEscrever: false, ...(tx ? { tx } : {}) });
    if (!acesso.ok) return acesso;
    if (!lead) return falha("NAO_ENCONTRADO", "Lead não encontrado.");
    return { ok: true, valor: { id: lead.id, jornada: lead.jornada, contaId: lead.contaId } };
  }

  /**
   * Campos fechados do formulário de um lead AFILIADO, para a nota (Fase 2, Tarefa B). Mesma
   * visibilidade de `lerLead`. Lead de outra jornada responde `NAO_ENCONTRADO`. Sem nome, contato,
   * cidade nem indicação: só os campos fechados e o sinal "morno".
   */
  async lerDadosAfiliado(ator: { readonly id: Id }, leadId: Id, tx?: Transacao): Promise<Resultado<DadosAfiliadoLido>> {
    const base = await this.lerLead(ator, leadId, tx);
    if (!base.ok) return base;
    if (base.valor.jornada !== "AFILIADO") return falha("NAO_ENCONTRADO", "Lead não encontrado.");
    const dados = await this.deps.funis.buscarDadosAfiliado(leadId, tx);
    // Projeção explícita: a linha tem pessoais (nome, cidade, indicação), que nunca saem daqui.
    // Sem linha de `lead_afiliado` (lead de teste antigo): todos os campos vazios.
    const linha = dados ?? { vendas: null, segmentos: [], pagamento: null, comoConheceu: null, interesse: false };
    return {
      ok: true,
      valor: {
        vendas: linha.vendas,
        segmentos: [...linha.segmentos],
        pagamento: linha.pagamento,
        comoConheceu: linha.comoConheceu,
        interesse: linha.interesse,
      },
    };
  }
}
