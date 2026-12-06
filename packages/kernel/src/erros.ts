export type CodigoErro =
  | "VALIDACAO"
  | "SEM_SESSAO"
  | "SEM_PERMISSAO"
  | "NAO_ENCONTRADO"
  | "CONFLITO"
  | "LIMITE"
  | "INDISPONIVEL"
  | "INTERNO"
  // Catálogo (T1.1): ativar chave sem fila com responsável ativo; resolver chave do formulário.
  | "FILA_SEM_RESPONSAVEL"
  | "CHAVE_INVALIDA"
  | "CHAVE_INATIVA";

/** Erro esperado de negócio. `detalhes` nunca leva dado pessoal (ex.: nome do campo inválido). */
export interface ErroDeDominio {
  codigo: CodigoErro;
  mensagem: string;
  detalhes?: Record<string, string>;
}
