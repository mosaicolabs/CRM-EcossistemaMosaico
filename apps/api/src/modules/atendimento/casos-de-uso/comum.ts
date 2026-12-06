import { conflito, falha, ok, type Id, type Resultado, type Transacao } from "@mosaico-crm/kernel";
import { ConflitoDeUnicidade, type AtorAtendimento, type AuditoriaAtendimento } from "./portas.js";

/** Grava e traduz a violação de unicidade em CONFLITO (o perdedor de uma corrida também cai aqui). */
export async function salvarTratando(salvar: () => Promise<void>, motivo: string, mensagem: string): Promise<Resultado<void>> {
  try {
    await salvar();
    return ok(undefined);
  } catch (erro) {
    if (erro instanceof ConflitoDeUnicidade) return conflito(motivo, mensagem);
    throw erro;
  }
}

/** Registra a escrita na auditoria, na mesma transação. Metadados só com ids, números e enums. */
export async function auditar(
  auditoria: AuditoriaAtendimento,
  tx: Transacao,
  ator: AtorAtendimento | "sistema",
  acao: string,
  alvo: { tipo: string; id: Id },
  requestId: string,
  metadados?: Record<string, string>,
): Promise<void> {
  await auditoria.registrar(tx, {
    atorId: ator === "sistema" ? "sistema" : ator.id,
    acao,
    alvoTipo: alvo.tipo,
    alvoId: alvo.id,
    requestId,
    ...(metadados ? { metadados } : {}),
  });
}

export const filaNaoEncontrada = () => falha("NAO_ENCONTRADO", "Fila não encontrada.");
