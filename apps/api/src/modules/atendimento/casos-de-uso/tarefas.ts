import { conflito, falha, type Id, ok, type Resultado, type Transacao } from "@mosaico-crm/kernel";
import { ACOES_AUDITORIA_ATENDIMENTO as ACOES } from "../dominio/auditoria.js";
import { estadoPorCategoria } from "../dominio/lead.js";
import { novaTarefa, type Tarefa } from "../dominio/tarefa.js";
import { concluirTarefa, fimDoDiaLocal, validarProxima, type ProximaAcao } from "../dominio/trabalho.js";
import { auditar } from "./comum.js";
import { aplicarMovimento } from "./etapas.js";
import { acessoAoLead, visibilidadeDe } from "./permissao-lead.js";
import type { AtorAtendimento, DependenciasAtendimento, Pagina, Paginacao } from "./portas.js";
import type { TarefaDoDia } from "./portas-trabalho.js";

/**
 * Como a tarefa se conclui:
 * - `proxima`: o lead segue aberto e ganha a próxima tarefa (obrigatória enquanto aberto);
 * - `encerramento`: a conclusão encerra o lead, movendo-o para uma etapa GANHO/PERDIDO do funil
 *   dele (PERDIDO exige motivo);
 * - nenhum dos dois: só vale se o lead já está GANHO/PERDIDO (tarefa que sobrou aberta).
 */
export type ConclusaoDeTarefa =
  | { proxima: ProximaAcao; encerramento?: undefined }
  | { encerramento: { etapaId: Id; motivo?: string }; proxima?: undefined }
  | { proxima?: undefined; encerramento?: undefined };

export interface TarefaConcluida {
  concluida: Tarefa;
  /** A próxima tarefa criada, ou `null` se o lead está (ou ficou) encerrado. */
  proxima: Tarefa | null;
}

const tarefaNaoEncontrada = () => falha("NAO_ENCONTRADO", "Tarefa não encontrada.");

/** Tarefas do lead (T1.6): conclusão com a próxima obrigatória e "minhas tarefas de hoje". */
export class Tarefas<U extends { id: Id }> {
  constructor(private readonly deps: DependenciasAtendimento<U>) {}

  /**
   * `Tarefas.concluir(tarefaId, proxima{descricao, vencimento} | encerramento)`. Trava lead →
   * tarefa (a mesma ordem do verificador de prazos e da redistribuição), confere de novo e grava
   * tudo numa transação: a conclusão, a próxima (ou o encerramento do lead), a auditoria e a linha
   * do tempo. Tarefa de lead fora da visibilidade responde `NAO_ENCONTRADO`.
   */
  async concluir(
    tarefaId: Id,
    conclusao: ConclusaoDeTarefa,
    ator: AtorAtendimento,
    contexto: { requestId: string },
  ): Promise<Resultado<TarefaConcluida>> {
    const { deps } = this;
    if (conclusao.proxima && conclusao.encerramento) {
      return falha("VALIDACAO", "Informe a próxima ação ou o encerramento, não os dois.", { campo: "encerramento" });
    }
    // Leitura sem trava só para achar o lead; a decisão é tomada depois das travas.
    const previa = await deps.distribuicao.buscarTarefa(tarefaId);
    if (!previa) return tarefaNaoEncontrada();
    return deps.uow.executar(async (tx) => {
      await deps.funis.travarLead(tx, previa.leadId);
      await deps.distribuicao.travarTarefa(tx, tarefaId);
      const tarefa = await deps.distribuicao.buscarTarefa(tarefaId, tx);
      const lead = await deps.funis.buscarLead(previa.leadId, tx);
      const acesso = await acessoAoLead(deps, ator, lead, { paraEscrever: true, tx });
      if (!acesso.ok) return acesso.erro.codigo === "NAO_ENCONTRADO" ? tarefaNaoEncontrada() : acesso;
      if (!lead || !tarefa || tarefa.leadId !== lead.id) return tarefaNaoEncontrada();
      if (tarefa.estado !== "ABERTA") return conflito("TAREFA_JA_ENCERRADA", "A tarefa já foi encerrada.");

      const atual = await deps.funis.buscarEtapa(lead.etapaId, tx);
      if (!atual) throw new Error("lead aponta para etapa inexistente");
      const aberto = estadoPorCategoria(atual.categoriaBase) === "ABERTO";

      if (!aberto && conclusao.proxima) {
        return conflito("LEAD_ENCERRADO_SEM_TAREFA", "Lead encerrado não recebe próxima ação; reabra o lead mudando a etapa.", {
          campo: "proxima",
        });
      }
      if (!aberto && conclusao.encerramento) return conflito("LEAD_JA_ENCERRADO", "O lead já está encerrado.", { campo: "encerramento" });
      if (aberto && !conclusao.proxima && !conclusao.encerramento) {
        return falha("VALIDACAO", "Com o lead aberto, informe a próxima ação.", { campo: "proxima" });
      }

      let proxima: Tarefa | null = null;
      if (conclusao.proxima) {
        const p = validarProxima(conclusao.proxima, deps.relogio.agora());
        if (!p.ok) return p;
        proxima = novaTarefa({ leadId: lead.id, ...p.valor }, deps.relogio);
      }

      const concluida = concluirTarefa(tarefa, deps.relogio);
      // A concluída sai do índice "uma ABERTA por lead" antes de a próxima entrar.
      await deps.distribuicao.salvarTarefa(tx, concluida);
      await auditar(deps.auditoria, tx, ator, ACOES.tarefaConcluida, { tipo: "tarefa", id: tarefa.id }, contexto.requestId, {
        leadId: lead.id,
        com: conclusao.proxima ? "PROXIMA" : conclusao.encerramento ? "ENCERRAMENTO" : "LEAD_JA_ENCERRADO",
      });

      if (conclusao.encerramento) {
        const { etapaId, motivo } = conclusao.encerramento;
        await deps.funis.travarEtapa(tx, etapaId, "compartilhado");
        const destino = await deps.funis.buscarEtapa(etapaId, tx);
        if (!destino || destino.funilId !== lead.funilId) {
          return falha("NAO_ENCONTRADO", "Etapa não encontrada no funil do lead.", { campo: "encerramento.etapaId" });
        }
        if (estadoPorCategoria(destino.categoriaBase) === "ABERTO") {
          return falha("VALIDACAO", "O encerramento precisa de uma etapa GANHO ou PERDIDO.", {
            campo: "encerramento.etapaId",
          });
        }
        const movido = await aplicarMovimento(deps, tx, ator, lead, atual, destino, motivo, contexto.requestId);
        if (!movido.ok) return movido;
      }

      if (proxima) {
        await deps.distribuicao.salvarTarefa(tx, proxima);
        await auditar(deps.auditoria, tx, ator, ACOES.tarefaCriada, { tipo: "tarefa", id: proxima.id }, contexto.requestId, {
          leadId: lead.id,
          tipo: proxima.tipo,
          vencimento: proxima.vencimento.toISOString(),
        });
      }
      return ok({ concluida, proxima });
    });
  }

  /**
   * `Tarefas.minhasDoDia(usuario, instante)`: as tarefas ABERTAS dos leads de que o usuário é o
   * responsável, com vencimento até o fim do dia local (America/Sao_Paulo) do instante — inclusive
   * as vencidas de dias anteriores —, por vencimento, dentro da visibilidade dele.
   */
  async minhasDoDia(
    usuario: AtorAtendimento,
    instante: Date,
    paginacao: Paginacao = { limite: 50, deslocamento: 0 },
    tx?: Transacao,
  ): Promise<Resultado<Pagina<TarefaDoDia>>> {
    const vis = await visibilidadeDe(this.deps, usuario, tx);
    if (!vis.ok) return vis;
    const ate = fimDoDiaLocal(this.deps.fuso, instante);
    return ok(await this.deps.trabalho.tarefasAbertasDoResponsavel(usuario.id, ate, vis.valor, paginacao, instante, tx));
  }
}
