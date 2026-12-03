import { z } from "zod";

export const CODIGOS_ERRO = [
  "VALIDACAO",
  "SEM_SESSAO",
  "SEM_PERMISSAO",
  "NAO_ENCONTRADO",
  "CONFLITO",
  "LIMITE",
  "INDISPONIVEL",
  "INTERNO",
  "FILA_SEM_RESPONSAVEL",
  "CHAVE_INVALIDA",
  "CHAVE_INATIVA",
] as const;

export type CodigoErroApi = (typeof CODIGOS_ERRO)[number];

/** Envelope de erro de toda a API. `detalhes` só nomeia campos, nunca devolve valores. */
export const esquemaErro = z.object({
  erro: z.object({
    codigo: z.enum(CODIGOS_ERRO),
    mensagem: z.string(),
    requestId: z.string(),
    detalhes: z.record(z.string(), z.string()).optional(),
  }),
});
export type RespostaErro = z.infer<typeof esquemaErro>;

export interface ErroDeValidacao {
  codigo: "VALIDACAO";
  mensagem: string;
  detalhes: { campo: string };
}

/**
 * Valida `dados` com `esquema`. Em falha devolve só o NOME do campo (primeiro problema),
 * nunca o valor recebido nem a mensagem do Zod.
 */
export function analisar<T>(
  esquema: z.ZodType<T>,
  dados: unknown,
): { ok: true; valor: T } | { ok: false; erro: ErroDeValidacao } {
  const r = esquema.safeParse(dados);
  if (r.success) return { ok: true, valor: r.data };
  const caminho = r.error.issues[0]?.path.map(String).join(".");
  return {
    ok: false,
    erro: {
      codigo: "VALIDACAO",
      mensagem: "Dados inválidos.",
      detalhes: { campo: caminho && caminho.length > 0 ? caminho : "corpo" },
    },
  };
}
