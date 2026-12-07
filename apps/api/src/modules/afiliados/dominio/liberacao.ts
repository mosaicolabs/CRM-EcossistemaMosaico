import { falha, ok, type Id, type Resultado } from "@mosaico-crm/kernel";

/**
 * Liberação manual (plano 005, Tarefa D; D5). Quem confirma é o CEO (`afiliados.liberar`), depois de
 * criar o usuário no Sistema Comercial por fora do CRM. A observação é texto livre: fica só na
 * tabela do módulo, nunca em log, evento, auditoria ou envelope de erro.
 */

/** Limite da observação da liberação. */
export const LIMITE_OBSERVACAO_LIBERACAO = 1000;

/** Liberação confirmada: uma por avaliação (índice único em `avaliacaoId`). */
export interface LiberacaoDaAvaliacao {
  id: Id;
  avaliacaoId: Id;
  confirmadaPor: Id;
  confirmadaEm: Date;
  observacao: string | null;
}

/** Observação aparada; vazia vira `null`. Acima do limite, `VALIDACAO` no campo `observacao`. */
export function validarObservacaoLiberacao(observacao: string | null | undefined): Resultado<string | null> {
  const limpa = observacao && observacao.trim() ? observacao.trim() : null;
  if (limpa !== null && limpa.length > LIMITE_OBSERVACAO_LIBERACAO) {
    return falha("VALIDACAO", `A observação passa de ${LIMITE_OBSERVACAO_LIBERACAO} caracteres.`, { campo: "observacao" });
  }
  return ok(limpa);
}
