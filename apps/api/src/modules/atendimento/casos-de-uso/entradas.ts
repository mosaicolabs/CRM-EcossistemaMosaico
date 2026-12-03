import { falha, novoId, ok, type Id, type Resultado, type Transacao } from "@mosaico-crm/kernel";
import { ACOES_AUDITORIA_ATENDIMENTO as ACOES } from "../dominio/auditoria.js";
import {
  normalizarEmail,
  normalizarTelefone,
  type ContatoDoLead,
  type DetalhesDoLead,
  type ItemHistorico,
} from "../dominio/entrada.js";
import { novoLead } from "../dominio/lead.js";
import { auditar } from "./comum.js";
import { Distribuicao } from "./distribuicao.js";
import { Funis } from "./funis.js";
import type { DependenciasAtendimento } from "./portas.js";

/** O que a captação entrega ao atendimento, já com a chave resolvida e o conteúdo validado. */
export interface EntradaDeLead {
  contaId: Id;
  ofertaId: Id;
  campanhaId: Id | null;
  nichoId: Id | null;
  /** Fila de origem: a da chave de formulário (sempre presente). */
  filaId: Id;
  /** Telefone e e-mail como chegaram; normalizados aqui (D6). Vazio conta como ausente. */
  contato: ContatoDoLead;
  detalhes: DetalhesDoLead;
  /** O recibo da captação (vai para o histórico, sem chave estrangeira entre módulos). */
  referenciaId: Id;
}

export interface EntradaRegistrada {
  leadId: Id;
  /** `false` quando o envio virou histórico de um lead já existente (D6). */
  novo: boolean;
  /** Outros registros com o mesmo telefone ou e-mail (jornada ou conta diferente), já avisados. */
  possivelMesmoContato: Id[];
}

/**
 * Entrada de leads pela captação (T1.4), sempre na transação de quem chama (spec §6.2: recibo,
 * lead, atribuição, responsável, tarefa, histórico e eventos numa unidade de trabalho só).
 *
 * - Mesmo telefone OU e-mail na mesma jornada e conta (D6): vira histórico (REENVIO) do lead
 *   existente; nenhum lead novo, nenhuma distribuição nova.
 * - Senão: lead novo na etapa de entrada do funil (`Funis.funilDe`), distribuído por
 *   `Distribuicao.atribuir` (com a fila da chave), com contato, dados da jornada e histórico
 *   (RECEBIDO). Outros registros com o mesmo contato (outra jornada ou conta) ganham o aviso
 *   "possível mesmo contato" nos dois sentidos, sem fundir.
 *
 * Nenhum dado pessoal vai para a auditoria ou para eventos: só ids e enums.
 */
export class EntradaDeLeads<U extends { id: Id }> {
  private readonly funis: Funis<U>;
  private readonly distribuicao: Distribuicao<U>;

  constructor(private readonly deps: DependenciasAtendimento<U>) {
    this.funis = new Funis(deps);
    this.distribuicao = new Distribuicao(deps);
  }

  async registrar(
    tx: Transacao,
    entrada: EntradaDeLead,
    instante: Date,
    contexto: { requestId: string },
  ): Promise<Resultado<EntradaRegistrada>> {
    const { deps } = this;
    const { detalhes } = entrada;
    const contato = normalizarContato(entrada.contato);
    if (contato.telefone === null && contato.email === null) {
      return falha("VALIDACAO", "Informe telefone ou e-mail.", { campo: "contato" });
    }
    const jornada = detalhes.jornada;

    await deps.entradas.travarContato(tx, contato);
    const existente = await deps.entradas.leadDoContato(tx, jornada, entrada.contaId, contato);
    if (existente) {
      await deps.entradas.registrarHistorico(tx, this.item(existente, "REENVIO", entrada.referenciaId, instante));
      await auditar(deps.auditoria, tx, "sistema", ACOES.leadReenviado, { tipo: "lead", id: existente }, contexto.requestId, {
        referenciaId: entrada.referenciaId,
      });
      return ok({ leadId: existente, novo: false, possivelMesmoContato: [] });
    }

    const funil = await this.funis.funilDe({ contaId: entrada.contaId, campanhaId: entrada.campanhaId }, tx);
    if (!funil.ok) return funil;
    const lead = novoLead(
      {
        jornada,
        contaId: entrada.contaId,
        ofertaId: entrada.ofertaId,
        campanhaId: entrada.campanhaId,
        nichoId: entrada.nichoId,
        filaId: entrada.filaId,
      },
      funil.valor,
      deps.relogio,
    );
    if (!lead.ok) return lead;
    const id = lead.valor.id;

    // Grava o lead (base + linha da jornada), o responsável, a tarefa inicial e os eventos.
    const atribuido = await this.distribuicao.atribuir(tx, lead.valor, instante, { requestId: contexto.requestId });
    if (!atribuido.ok) return atribuido;
    await deps.entradas.salvarEntrada(tx, { id, jornada, contaId: entrada.contaId }, contato, detalhes);
    await deps.entradas.registrarHistorico(tx, this.item(id, "RECEBIDO", entrada.referenciaId, instante));

    const outros = await deps.entradas.outrosLeadsDoContato(tx, contato, id);
    for (const outro of outros) await deps.entradas.vincularMesmoContato(tx, id, outro, deps.relogio.agora());
    await auditar(deps.auditoria, tx, "sistema", ACOES.leadRecebido, { tipo: "lead", id }, contexto.requestId, {
      referenciaId: entrada.referenciaId,
      jornada,
      possivelMesmoContato: String(outros.length > 0),
    });
    return ok({ leadId: id, novo: true, possivelMesmoContato: outros });
  }

  /** Histórico de entradas do lead (recebido e reenvios), mais antigo primeiro. */
  historico(leadId: Id, tx?: Transacao): Promise<ItemHistorico[]> {
    return this.deps.entradas.historicoDoLead(leadId, tx);
  }

  /** Registros com aviso "possível mesmo contato" ligados ao lead. */
  possiveisMesmoContato(leadId: Id, tx?: Transacao): Promise<Id[]> {
    return this.deps.entradas.possiveisMesmoContato(leadId, tx);
  }

  private item(leadId: Id, tipo: ItemHistorico["tipo"], referenciaId: Id, em: Date): ItemHistorico {
    return { id: novoId(), leadId, tipo, referenciaId, ocorridoEm: em };
  }
}

function normalizarContato(c: ContatoDoLead): ContatoDoLead {
  const telefone = c.telefone === null ? "" : normalizarTelefone(c.telefone);
  const email = c.email === null ? "" : normalizarEmail(c.email);
  return { telefone: telefone.length > 0 ? telefone : null, email: email.length > 0 ? email : null };
}
