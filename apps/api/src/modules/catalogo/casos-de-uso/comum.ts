import { conflito, falha, ok, type Id, type Resultado, type Transacao } from "@mosaico-crm/kernel";
import {
  ConflitoDeDependencia,
  ConflitoDeUnicidade,
  type AtorCatalogo,
  type DependenciasCatalogo,
} from "./portas.js";

export interface EntradaRemover {
  id: Id;
  requestId: string;
}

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

/** Remove e traduz a dependência remanescente em CONFLITO. */
export async function removerTratando(remover: () => Promise<void>, motivo: string, mensagem: string): Promise<Resultado<void>> {
  try {
    await remover();
    return ok(undefined);
  } catch (erro) {
    if (erro instanceof ConflitoDeDependencia) return conflito(motivo, mensagem);
    throw erro;
  }
}

/** Registra a escrita na auditoria, na mesma transação. Metadados só com ids e enums. */
export async function auditar(
  deps: DependenciasCatalogo,
  tx: Transacao,
  ator: AtorCatalogo | "sistema",
  acao: string,
  alvo: { tipo: string; id: Id },
  requestId: string,
  metadados?: Record<string, string>,
): Promise<void> {
  await deps.auditoria.registrar(tx, {
    atorId: ator === "sistema" ? "sistema" : ator.id,
    acao,
    alvoTipo: alvo.tipo,
    alvoId: alvo.id,
    requestId,
    ...(metadados ? { metadados } : {}),
  });
}

export const naoEncontrado = (mensagem: string) => falha("NAO_ENCONTRADO", mensagem);
