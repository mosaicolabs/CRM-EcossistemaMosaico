import { WarningCircleIcon } from "@phosphor-icons/react";
import { cn, Icone } from "@mosaico-crm/ui";
import { ErroApi } from "../api/cliente";

/** Textos fixos por código de erro. CONFLITO usa a mensagem da API (regra de negócio, sem dado pessoal). */
const POR_CODIGO: Record<string, string> = {
  FILA_SEM_RESPONSAVEL:
    "A chave não foi ativada: a fila escolhida não tem responsável disponível. Use uma fila ativa, da mesma jornada e conta da chave, com horário, prazo e ao menos um atendente ativo na carteira.",
  SEM_PERMISSAO: "Você não tem permissão para esta ação.",
  NAO_ENCONTRADO: "O registro não foi encontrado. Atualize a página e tente de novo.",
  LIMITE: "Muitas requisições em pouco tempo. Aguarde um pouco e tente de novo.",
  SEM_SESSAO: "Sua sessão expirou. Saia e entre de novo.",
  SEM_RESPOSTA: "Sem resposta do servidor. Verifique sua conexão e tente de novo.",
};

/** Texto em português para qualquer erro da API, com o código da ocorrência quando houver. */
export function textoDoErro(erro: unknown): string {
  if (!(erro instanceof ErroApi)) return "Não foi possível concluir a ação.";
  let texto = POR_CODIGO[erro.codigo];
  if (texto === undefined) {
    if (erro.codigo === "CONFLITO") texto = erro.message;
    else if (erro.codigo === "VALIDACAO") texto = `Confira os dados informados${erro.campo ? ` (campo: ${erro.campo})` : ""}.`;
    else texto = "Não foi possível concluir a ação.";
  }
  return erro.requestId && erro.status >= 500 ? `${texto} Código da ocorrência: ${erro.requestId}.` : texto;
}

/** Erro de ação, anunciado ao leitor de tela. Não renderiza nada sem erro. */
export function AlertaErro({ erro, prefixo, className }: { erro: unknown; prefixo?: string; className?: string }) {
  if (erro === null || erro === undefined) return null;
  return (
    <div
      role="alert"
      className={cn("flex items-start gap-2 rounded-padrao border border-erro bg-erro-fundo px-4 py-3 text-sm text-erro", className)}
    >
      <Icone icone={WarningCircleIcon} size={20} className="mt-0.5 shrink-0" />
      <p>
        {prefixo ? <strong className="font-semibold">{prefixo} </strong> : null}
        {textoDoErro(erro)}
      </p>
    </div>
  );
}
