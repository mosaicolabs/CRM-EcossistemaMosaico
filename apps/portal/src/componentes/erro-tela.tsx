import { mensagemAmigavel } from "../erros/mensagens";
import { EstadoErro } from "@mosaico-crm/ui";

/** Erro de carregamento: o texto vem do catálogo e o código da ocorrência (`requestId`) só em falha do servidor. */
export function ErroTela({ erro, aoTentarNovamente }: { erro: unknown; aoTentarNovamente?: () => void }) {
  const { titulo, descricao, suporte } = mensagemAmigavel(erro);
  const detalhe = suporte ? `${descricao} Código da ocorrência: ${suporte}.` : descricao;
  return <EstadoErro titulo={titulo} descricao={detalhe} {...(aoTentarNovamente ? { aoTentarNovamente } : {})} />;
}
