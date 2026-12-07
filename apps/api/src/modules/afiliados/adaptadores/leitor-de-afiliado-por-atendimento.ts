import { ok, type Id, type Resultado, type Transacao } from "@mosaico-crm/kernel";
import type { DadosAfiliadoLido, LeadLido, LeitorDeLeads } from "../../atendimento/index.js";
import type { DadosAfiliadoParaNota } from "../dominio/nota.js";
import type { AtorAfiliados, LeadParaAvaliacao, LeitorDeAfiliado } from "../casos-de-uso/portas.js";

/**
 * Liga a porta `LeitorDeAfiliado` à leitura pública do `atendimento` (`LeitorDeLeads`). Nunca lê as
 * tabelas do `atendimento`: recebe a leitura pronta pela composição. O erro do `atendimento` passa
 * sem ser reclassificado.
 */
export class LeitorDeAfiliadoPorAtendimento implements LeitorDeAfiliado {
  constructor(private readonly leitor: Pick<LeitorDeLeads<{ id: Id }>, "lerLead" | "lerDadosAfiliado">) {}

  async lerLead(ator: AtorAfiliados, leadId: Id, tx?: Transacao): Promise<Resultado<LeadParaAvaliacao>> {
    const r: Resultado<LeadLido> = await this.leitor.lerLead(ator, leadId, tx);
    if (!r.ok) return r;
    return ok({ id: r.valor.id, jornada: r.valor.jornada, contaId: r.valor.contaId });
  }

  async lerDadosNota(ator: AtorAfiliados, leadId: Id, tx?: Transacao): Promise<Resultado<DadosAfiliadoParaNota>> {
    const r: Resultado<DadosAfiliadoLido> = await this.leitor.lerDadosAfiliado(ator, leadId, tx);
    if (!r.ok) return r;
    return ok({
      vendas: r.valor.vendas,
      segmentos: [...r.valor.segmentos],
      pagamento: r.valor.pagamento,
      comoConheceu: r.valor.comoConheceu,
      interesse: r.valor.interesse,
    });
  }
}
