import { MOTIVOS_ERRO, type MotivoErro } from "@mosaico-crm/contracts";
import { ErroApi } from "../api/cliente";

export interface MensagemAmigavel {
  titulo: string;
  descricao: string;
  /** Código da ocorrência (`requestId`), só em falha do servidor (status 5xx). */
  suporte?: string;
}

export interface ContextoErro {
  /** Rótulo de tela de cada campo técnico (`{ valorCentavos: "Valor da venda" }`). */
  rotuloCampo?: Record<string, string>;
}

type Texto = { titulo: string; descricao: string };

const CONFLITO_GENERICO: Texto = {
  titulo: "Não deu para concluir",
  descricao: "A situação mudou enquanto você trabalhava. Atualize a página e tente de novo.",
};

const GENERICO: Texto = {
  titulo: "Não deu para concluir",
  descricao: "Algo não saiu como esperado. Tente de novo em instantes.",
};

/**
 * Motivos que o portal pode receber. Os demais (de operação interna do CRM) caem em NAO_DO_PORTAL:
 * o portal nunca os pede, mas o catálogo continua completo por tipo (todo_motivo_tem_mensagem).
 */
const NAO_DO_PORTAL: Texto = {
  titulo: "Esta ação não está disponível no portal",
  descricao: "Atualize a página para ver a situação atual. Se precisar dessa ação, fale com a Mosaico.",
};

const ESPECIFICOS: Partial<Record<MotivoErro, Texto>> = {
  LEAD_JA_NA_ETAPA: { titulo: "O lead já está nessa etapa", descricao: "Atualize a página para ver a situação atual." },
  LEAD_ENCERRADO: {
    titulo: "Este lead já foi encerrado",
    descricao: "Leads ganhos ou perdidos não são reabertos pelo portal. Atualize a página para ver a situação atual.",
  },
  LEAD_JA_ENCERRADO: {
    titulo: "Este lead já foi encerrado",
    descricao: "Leads ganhos ou perdidos não são reabertos pelo portal. Atualize a página para ver a situação atual.",
  },
  VENDA_EXIGE_VALOR: { titulo: "Informe o valor da venda", descricao: "Para marcar o lead como ganho, informe um valor maior que zero." },
};

/** Uma entrada por motivo de `MOTIVOS_ERRO`: o tipo garante que nenhum fica sem texto. */
const POR_MOTIVO = Object.fromEntries(MOTIVOS_ERRO.map((m) => [m, ESPECIFICOS[m] ?? NAO_DO_PORTAL])) as Record<MotivoErro, Texto>;

const POR_CODIGO: Record<string, Texto> = {
  NAO_ENCONTRADO: { titulo: "Não encontramos esse registro", descricao: "Ele pode ter sido removido ou não está disponível para a sua empresa." },
  SEM_PERMISSAO: { titulo: "Sua empresa não pode fazer esta ação", descricao: "Fale com a Mosaico se precisar de acesso." },
  LIMITE: { titulo: "Muitas tentativas seguidas", descricao: "Espere um pouco e tente de novo." },
  SEM_SESSAO: { titulo: "Sua sessão terminou", descricao: "Saia e entre de novo para continuar." },
  SEM_RESPOSTA: { titulo: "Sem conexão com o servidor", descricao: "Confira a sua internet e tente de novo." },
  INDISPONIVEL: { titulo: "O portal está indisponível", descricao: "Tente de novo em alguns minutos." },
  INTERNO: {
    titulo: "Tivemos um problema do nosso lado",
    descricao: "Tente de novo. Se continuar, informe à Mosaico o código da ocorrência.",
  },
  DESCONHECIDO: GENERICO,
};

const MOTIVOS_CONHECIDOS = new Set<string>(MOTIVOS_ERRO);

function ehMotivo(valor: string | undefined): valor is MotivoErro {
  return valor !== undefined && MOTIVOS_CONHECIDOS.has(valor);
}

function textoDeValidacao(campo: string | undefined, contexto: ContextoErro | undefined): Texto {
  const rotulo = campo === undefined ? undefined : contexto?.rotuloCampo?.[campo];
  // O nome técnico do campo nunca aparece: sem rótulo, a mensagem fica geral.
  if (rotulo === undefined) return { titulo: "Confira os dados informados", descricao: "Algum campo está vazio ou fora do formato. Revise e tente de novo." };
  return { titulo: `Confira o campo “${rotulo}”`, descricao: `O valor de “${rotulo}” está vazio ou fora do formato. Corrija e tente de novo.` };
}

/**
 * Traduz qualquer erro da API para texto de parceiro. Nunca usa a `mensagem` do servidor; código ou
 * motivo que o catálogo não conhece caem num texto genérico. `suporte` (o `requestId`) só vem em
 * falha do servidor (status 5xx).
 */
export function mensagemAmigavel(erro: unknown, contexto?: ContextoErro): MensagemAmigavel {
  if (!(erro instanceof ErroApi)) return { ...GENERICO };
  let texto: Texto;
  // Motivo conhecido vale em CONFLITO e em VALIDACAO (a venda sem valor sai como VALIDACAO com motivo).
  if ((erro.codigo === "CONFLITO" || erro.codigo === "VALIDACAO") && ehMotivo(erro.motivo)) texto = POR_MOTIVO[erro.motivo];
  else if (erro.codigo === "CONFLITO") texto = CONFLITO_GENERICO;
  else if (erro.codigo === "VALIDACAO") texto = textoDeValidacao(erro.campo, contexto);
  else texto = POR_CODIGO[erro.codigo] ?? GENERICO;
  const resultado: MensagemAmigavel = { ...texto };
  if (erro.status >= 500 && erro.requestId) resultado.suporte = erro.requestId;
  return resultado;
}
