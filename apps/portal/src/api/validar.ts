import { ErroApi } from "./cliente";

/** Qualquer esquema do contrato (zod) serve: só precisa de `safeParse`. */
export interface EsquemaResposta<T> {
  safeParse(dados: unknown): { success: true; data: T } | { success: false };
}

/** Valida a resposta com o contrato. Campo a mais ou tipo errado vira erro, nunca chega à tela. */
export async function validar<T>(esquema: EsquemaResposta<T>, resposta: Promise<unknown>): Promise<T> {
  const dados = await resposta;
  const resultado = esquema.safeParse(dados);
  if (!resultado.success) {
    throw new ErroApi({ status: 0, codigo: "RESPOSTA_INVALIDA", mensagem: "Resposta inesperada.", requestId: undefined });
  }
  return resultado.data;
}
