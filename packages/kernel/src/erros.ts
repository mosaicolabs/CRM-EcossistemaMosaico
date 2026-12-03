export type CodigoErro =
  | "VALIDACAO"
  | "SEM_SESSAO"
  | "SEM_PERMISSAO"
  | "NAO_ENCONTRADO"
  | "CONFLITO"
  | "LIMITE"
  | "INDISPONIVEL"
  | "INTERNO";

/** Erro esperado de negócio. `detalhes` nunca leva dado pessoal (ex.: nome do campo inválido). */
export interface ErroDeDominio {
  codigo: CodigoErro;
  mensagem: string;
  detalhes?: Record<string, string>;
}
