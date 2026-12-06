import { criarEvento, ok, type Id, type Resultado, type Transacao } from "@mosaico-crm/kernel";
import { ACOES_AUDITORIA_ATENDIMENTO as ACOES } from "../dominio/auditoria.js";
import { PRAZO_ESTOURADO, type DadosPrazoEstourado } from "../dominio/eventos.js";
import { filaAtendeDestino, filaOperando } from "../dominio/fila.js";
import { estadoPorCategoria, type Lead } from "../dominio/lead.js";
import { cancelarTarefa, marcarPrazoEstourado, novaTarefa, prazoEstourou, type Tarefa } from "../dominio/tarefa.js";
import { auditar } from "./comum.js";
import { Filas, Horario } from "./consultas.js";
import { escolherNaFila, registrarRedistribuicao, vencimentoUtil } from "./distribuicao.js";
import type { DependenciasAtendimento } from "./portas.js";
import type { PosicaoDeTarefa } from "./portas-distribuicao.js";

/** Nome da tarefa periódica no pg-boss (registrada só no worker). */
export const TAREFA_VERIFICAR_PRAZOS = "atendimento.prazos.verificar";
/** A cada minuto (cron de 5 campos, fuso America/Sao_Paulo). */
export const CRON_VERIFICAR_PRAZOS = "* * * * *";

export interface ResultadoVerificacaoPrazos {
  /** `PrazoEstourado` emitidos nesta passada. */
  alertados: number;
  /** Leads movidos pela redistribuição automática. */
  redistribuidos: number;
  /** Tarefas cuja transação lançou: ficam para a próxima passada, sem travar as outras. */
  falharam: number;
}

/** Aviso de falha de uma tarefa da passada: só o id da tarefa e um código, nunca a mensagem. */
export type AoFalharVerificacao = (falha: { tarefaId: Id; codigo: string }) => void;

/** Código seguro para log: o `code` do PostgreSQL/Prisma, ou o nome do erro. Nunca a mensagem. */
function codigoDoErro(erro: unknown): string {
  const codigo = (erro as { code?: unknown } | null)?.code;
  if (typeof codigo === "string" && /^[A-Za-z0-9_]{1,20}$/.test(codigo)) return codigo;
  return erro instanceof Error ? erro.name : "desconhecido";
}

const LIMITE_PADRAO = 100;
const REQUEST_ID_PRAZOS = "prazos";

/**
 * Verificador de prazos (T1.5), rodado periodicamente pelo worker (pg-boss, sem sobreposição).
 * Para cada tarefa ABERTA vencida e ainda sem alerta, numa transação própria:
 * - trava o lead e a tarefa (nessa ordem) e confere de novo;
 * - grava a marca `prazoEstouradoEm` e registra `PrazoEstourado` (responsável + gestores),
 *   uma vez por tarefa, mesmo com verificadores concorrentes;
 * Cada passada olha até `limite` tarefas e segue um cursor `(vencimento, id)` guardado na
 * instância: a próxima passada começa depois da última examinada, para que tarefas que falham
 * sempre (ou que caem em "nada" sem mudar de estado) não bloqueiem as demais. Ao chegar ao fim da
 * lista, o cursor volta ao início. Reiniciar o worker só zera o cursor.
 * - se a fila de origem tem a redistribuição automática ligada (desligada por padrão), passa o
 *   lead ao próximo disponível da carteira, cancela a tarefa vencida e abre outra igual com
 *   prazo novo. O histórico fica na auditoria e no `LeadAtribuido`.
 */
export class Prazos<U extends { id: Id }> {
  private readonly filas: Filas<U>;
  private readonly horario: Horario<U>;
  /** Última tarefa examinada na passada anterior (`undefined` = começar do início). */
  private cursor: PosicaoDeTarefa | undefined;

  constructor(private readonly deps: DependenciasAtendimento<U>) {
    this.filas = new Filas(deps);
    this.horario = new Horario(deps);
  }

  /** `Prazos.verificar(instante)`. Processa até `limite` tarefas por passada. */
  async verificar(
    instante: Date,
    opcoes: { limite?: number; aoFalhar?: AoFalharVerificacao } = {},
  ): Promise<Resultado<ResultadoVerificacaoPrazos>> {
    const limite = opcoes.limite ?? LIMITE_PADRAO;
    let candidatas = await this.deps.distribuicao.vencidasSemAlerta(instante, limite, this.cursor);
    // Passou do fim: recomeça do início na mesma passada, em vez de gastá-la à toa.
    if (candidatas.length === 0 && this.cursor !== undefined) {
      this.cursor = undefined;
      candidatas = await this.deps.distribuicao.vencidasSemAlerta(instante, limite);
    }
    const ultima = candidatas.at(-1);
    this.cursor = candidatas.length >= limite && ultima ? { vencimento: ultima.vencimento, id: ultima.tarefaId } : undefined;
    let alertados = 0;
    let redistribuidos = 0;
    let falharam = 0;
    for (const c of candidatas) {
      // Cada tarefa isolada: uma que lança (dado ruim, deadlock, FK) não impede as demais.
      let r: Resultado<{ alertou: boolean; moveu: boolean }>;
      try {
        r = await this.deps.uow.executar((tx) => this.processar(tx, c.leadId, c.tarefaId, instante));
      } catch (erro) {
        falharam += 1;
        opcoes.aoFalhar?.({ tarefaId: c.tarefaId, codigo: codigoDoErro(erro) });
        continue;
      }
      if (!r.ok) continue;
      if (r.valor.alertou) alertados += 1;
      if (r.valor.moveu) redistribuidos += 1;
    }
    return ok({ alertados, redistribuidos, falharam });
  }

  private async processar(
    tx: Transacao,
    leadId: Id,
    tarefaId: Id,
    instante: Date,
  ): Promise<Resultado<{ alertou: boolean; moveu: boolean }>> {
    const { deps } = this;
    const nada = ok({ alertou: false, moveu: false });
    // Ordem fixa: lead, depois tarefa (a mesma de quem conclui ou mexe no lead).
    await deps.funis.travarLead(tx, leadId);
    await deps.distribuicao.travarTarefa(tx, tarefaId);
    const tarefa = await deps.distribuicao.buscarTarefa(tarefaId, tx);
    // Outro verificador já alertou, ou a tarefa foi concluída/cancelada entre a leitura e a trava.
    if (!tarefa || tarefa.leadId !== leadId || !prazoEstourou(tarefa, instante)) return nada;
    const lead = await deps.funis.buscarLead(leadId, tx);
    if (!lead) return nada;
    // Lead encerrado (GANHO/PERDIDO) não alerta: a tarefa que sobrou aberta (dado antigo, de antes
    // de o encerramento fechar a tarefa) é cancelada, para não voltar a cada passada.
    const etapaAtual = await deps.funis.buscarEtapa(lead.etapaId, tx);
    if (!etapaAtual || estadoPorCategoria(etapaAtual.categoriaBase) !== "ABERTO") {
      await deps.distribuicao.salvarTarefa(tx, cancelarTarefa(tarefa, deps.relogio));
      await auditar(deps.auditoria, tx, "sistema", ACOES.tarefaCancelada, { tipo: "tarefa", id: tarefa.id }, REQUEST_ID_PRAZOS, {
        leadId: lead.id,
        motivo: "LEAD_ENCERRADO",
      });
      return nada;
    }

    const marcada = marcarPrazoEstourado(tarefa, instante, deps.relogio);
    await deps.distribuicao.salvarTarefa(tx, marcada);
    await auditar(deps.auditoria, tx, "sistema", ACOES.prazoEstourado, { tipo: "tarefa", id: tarefa.id }, REQUEST_ID_PRAZOS, {
      leadId: lead.id,
      responsavelId: lead.responsavelId ?? "nenhum",
      vencimento: tarefa.vencimento.toISOString(),
    });
    const dados: DadosPrazoEstourado = {
      tarefaId: tarefa.id,
      leadId: lead.id,
      responsavelId: lead.responsavelId,
      filaId: lead.filaId,
      naReserva: lead.naReserva,
      jornada: lead.jornada,
      contaId: lead.contaId,
      vencimento: tarefa.vencimento.toISOString(),
      gestorIds: await deps.usuarios.gestoresDoLead(lead.jornada, lead.contaId, tx),
    };
    await deps.outbox.registrar(tx, criarEvento(PRAZO_ESTOURADO, dados, deps.relogio));

    const moveu = await this.redistribuirAutomaticamente(tx, lead, marcada, instante);
    return ok({ alertou: true, moveu });
  }

  private async redistribuirAutomaticamente(tx: Transacao, lead: Lead, tarefa: Tarefa, instante: Date): Promise<boolean> {
    const { deps } = this;
    if (!lead.filaId) return false;
    const fila = await deps.repo.buscarFila(lead.filaId, tx);
    if (!fila || !fila.autoRedistribuir || !filaOperando(fila) || !filaAtendeDestino(fila, lead)) return false;
    const etapa = await deps.funis.buscarEtapa(lead.etapaId, tx);
    if (!etapa || estadoPorCategoria(etapa.categoriaBase) !== "ABERTO") return false;

    // Próximo disponível da carteira, nunca o responsável atual.
    const novo = await escolherNaFila(deps, this.filas, tx, fila.id, instante, lead.responsavelId);
    if (!novo) return false;

    const cancelada = cancelarTarefa(tarefa, deps.relogio);
    await deps.distribuicao.salvarTarefa(tx, cancelada);
    const vencimento = await vencimentoUtil(this.horario, tx, [fila], instante);
    const nova = novaTarefa({ leadId: lead.id, tipo: tarefa.tipo, descricao: tarefa.descricao, vencimento }, deps.relogio);
    await deps.distribuicao.salvarTarefa(tx, nova);
    await deps.funis.salvarLead(tx, { ...lead, responsavelId: novo, naReserva: false, atualizadoEm: deps.relogio.agora() });

    await auditar(deps.auditoria, tx, "sistema", ACOES.tarefaCancelada, { tipo: "tarefa", id: tarefa.id }, REQUEST_ID_PRAZOS, {
      leadId: lead.id,
      motivo: "REDISTRIBUICAO_AUTOMATICA",
      substitutaId: nova.id,
    });
    await auditar(deps.auditoria, tx, "sistema", ACOES.tarefaCriada, { tipo: "tarefa", id: nova.id }, REQUEST_ID_PRAZOS, {
      leadId: lead.id,
      tipo: nova.tipo,
      vencimento: vencimento.toISOString(),
    });
    await registrarRedistribuicao(deps, tx, {
      lead,
      novoResponsavelId: novo,
      filaUsada: fila.id,
      naReserva: false,
      motivo: "REDISTRIBUICAO_AUTOMATICA",
      ator: "sistema",
      requestId: REQUEST_ID_PRAZOS,
    });
    return true;
  }
}
