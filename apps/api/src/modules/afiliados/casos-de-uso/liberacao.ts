import { conflito, novoId, ok, type Id, type Resultado, type Transacao } from "@mosaico-crm/kernel";
import { ConflitoDeUnicidade } from "./portas.js";
import { validarObservacaoLiberacao } from "../dominio/liberacao.js";
import { resumirAvaliacao, type AvaliacaoResumo } from "./avaliacao.js";
import { auditar, mudarEstado, naoEncontrado } from "./comum.js";
import type { AtorAfiliados, DependenciasAfiliados, LeadParaAvaliacao } from "./portas.js";

/**
 * Liberação manual (plano 005, Tarefa D; D5 e D13). O CEO confirma depois de criar o usuário no
 * Sistema Comercial por fora do CRM. A confirmação, na MESMA transação, trava a avaliação, exige o
 * estado `APROVADO_AGUARDANDO_LIBERACAO`, grava `Liberacao` e muda para `LIBERADO`, e registra
 * `AFILIADO_LIBERADO` (só ids).
 *
 * Concorrência (Review Focus 2): a trava `FOR UPDATE` põe a segunda confirmação para esperar; ela lê
 * `LIBERADO` e recebe `LIBERACAO_JA_CONFIRMADA`. A unicidade de `Liberacao` por avaliação é a
 * segunda barreira.
 *
 * A observação é texto livre: fica só na tabela do módulo, nunca em log, evento, auditoria ou erro.
 */
export class Liberacoes {
  constructor(private readonly deps: DependenciasAfiliados) {}

  /** `Afiliados.confirmarLiberacao(leadId, admin, observacao?)`, com o `requestId` da auditoria. */
  async confirmarLiberacao(
    leadId: Id,
    admin: AtorAfiliados,
    observacao: string | null | undefined,
    requestId: string,
  ): Promise<Resultado<AvaliacaoResumo>> {
    const { deps } = this;
    const permitido = deps.autorizacao.exigirLiberar(admin);
    if (!permitido.ok) return permitido;
    const lido = await this.lerAfiliado(admin, leadId);
    if (!lido.ok) return lido;
    const valida = validarObservacaoLiberacao(observacao);
    if (!valida.ok) return valida;
    const textoObservacao = valida.valor;

    return deps.uow.executar(async (tx: Transacao) => {
      const avaliacao = await deps.repo.travarAvaliacaoPorLead(tx, leadId);
      if (!avaliacao) return naoEncontrado("Avaliação não aberta.");
      if (avaliacao.estado === "LIBERADO") {
        return conflito("LIBERACAO_JA_CONFIRMADA", "A liberação já foi confirmada.");
      }
      if (avaliacao.estado !== "APROVADO_AGUARDANDO_LIBERACAO") {
        return conflito("LIBERAR_SEM_APROVACAO", "Só dá para liberar quem foi aprovado.");
      }
      const agora = deps.relogio.agora();
      const atual = await mudarEstado(deps, tx, avaliacao, "LIBERADO", admin, agora);
      const liberacaoId = novoId();
      try {
        await deps.repo.inserirLiberacao(tx, {
          id: liberacaoId,
          avaliacaoId: avaliacao.id,
          confirmadaPor: admin.id,
          confirmadaEm: agora,
          observacao: textoObservacao,
        });
      } catch (erro) {
        if (erro instanceof ConflitoDeUnicidade) {
          return conflito("LIBERACAO_JA_CONFIRMADA", "A liberação já foi confirmada.");
        }
        throw erro;
      }

      // A última decisão de uma avaliação aprovada é a aprovação: o direcionamento vem dela.
      const decisoes = await deps.repo.listarDecisoes(avaliacao.id, tx);
      const contaIds = [...(decisoes[decisoes.length - 1]?.contaIds ?? [])];
      // Porta do Sistema Comercial: o adaptador manual não abre rede (T7.4 troca por automação).
      await deps.sistemaComercial.liberarAfiliado({ avaliacaoId: avaliacao.id, leadId, contaIds });

      await auditar(deps, tx, admin, "AFILIADO_LIBERADO", { tipo: "avaliacao", id: avaliacao.id }, requestId, {
        liberacaoId,
      });
      return ok(await resumirAvaliacao(deps.repo, atual, tx));
    });
  }

  /** Lead de afiliado, lido pela leitura pública do `atendimento` (alcance e jornada). */
  private async lerAfiliado(admin: AtorAfiliados, leadId: Id): Promise<Resultado<LeadParaAvaliacao>> {
    const lido = await this.deps.leitor.lerLead(admin, leadId);
    if (!lido.ok) return lido;
    if (lido.valor.jornada !== "AFILIADO") {
      return conflito("AVALIACAO_SO_PARA_AFILIADO", "A avaliação é só para leads de afiliado.");
    }
    return lido;
  }
}
