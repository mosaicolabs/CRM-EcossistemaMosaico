import { falha, ok, type Id, type Resultado } from "@mosaico-crm/kernel";

/**
 * Nota automática e explicável (plano 005, Tarefa B, D7). Função pura: sem relógio, sem banco e sem
 * dado pessoal. A nota é apoio: nenhuma decisão automática sai daqui (D8).
 */

/**
 * Valores aceitos pela regra, por campo fechado do formulário de afiliado. Espelho do contrato de
 * `packages/contracts/src/captacao.ts`; o teste `regra_so_aceita_valores_do_contrato_do_formulario`
 * quebra se as listas divergirem (o domínio não importa o pacote de contratos).
 */
export const VALORES_DO_FORMULARIO = {
  vendas: ["atual", "passado", "nao"],
  segmentos: [
    "comercio",
    "industria",
    "liberais",
    "saude",
    "automotivo",
    "imobiliario",
    "alimentacao",
    "terceiro-setor",
    "publico",
    "outro",
  ],
  pagamento: ["mei", "rpa", "indefinido"],
  comoConheceu: ["indicacao", "instagram", "linkedin", "evento", "outro"],
} as const;

export type CampoNota = keyof typeof VALORES_DO_FORMULARIO;
export const CAMPOS_NOTA: readonly CampoNota[] = ["vendas", "segmentos", "pagamento", "comoConheceu"];

/** Pontos de cada valor (inteiro de 0 a 100). Valor sem peso vale zero. */
export const LIMITE_PONTOS = 100;
export const SEM_RESPOSTA = "sem resposta";
export const SEM_SINAL = "sem sinal";
export const SINAL_MORNO = "morno";

export type PesosRegraNota = Record<CampoNota, Record<string, number>>;

/** Uma versão da regra. Imutável: editar cria outra versão; a anterior fica `ativa = false`. */
export interface RegraNota {
  id: Id;
  versao: number;
  ativa: boolean;
  pesos: PesosRegraNota;
  bonusMorno: number;
  criadaEm: Date;
  criadaPor: Id;
}

/** O que a nota lê do lead: só os campos fechados e o sinal "morno". Nunca nome, contato, cidade ou indicação. */
export interface DadosAfiliadoParaNota {
  vendas: string | null;
  segmentos: readonly string[];
  pagamento: string | null;
  comoConheceu: string | null;
  interesse: boolean;
}

/** Uma linha da explicação: de onde veio cada ponto. Só campo, valor e pontos. */
export interface ParcelaNota {
  campo: string;
  valor: string;
  pontos: number;
}

export interface NotaCalculada {
  total: number;
  parcelas: ParcelaNota[];
  versaoRegra: number;
}

/** Nota gravada: o cálculo, a versão da regra usada, o momento e quem abriu ou recalculou. */
export interface NotaDaAvaliacao {
  id: Id;
  avaliacaoId: Id;
  regraId: Id;
  regraVersao: number;
  total: number;
  parcelas: ParcelaNota[];
  calculadaEm: Date;
  atorId: Id;
}

const temPeso = (tabela: Record<string, number>, valor: string): boolean => Object.hasOwn(tabela, valor);

/** Pontos de um valor. Valor fora da tabela (ou sem peso) vale zero. */
function pontosDe(tabela: Record<string, number>, valor: string): number {
  return temPeso(tabela, valor) ? (tabela[valor] ?? 0) : 0;
}

/**
 * Calcula a nota com a regra informada. Cada campo gera uma parcela, mesmo quando a resposta não
 * tem peso (aparece com pontos zero). O total é a soma das parcelas.
 */
export function calcularNota(
  lead: DadosAfiliadoParaNota,
  regra: Pick<RegraNota, "versao" | "pesos" | "bonusMorno">,
): NotaCalculada {
  const parcelas: ParcelaNota[] = [];

  for (const campo of ["vendas", "pagamento", "comoConheceu"] as const) {
    const valor = lead[campo];
    parcelas.push(
      valor === null
        ? { campo, valor: SEM_RESPOSTA, pontos: 0 }
        : { campo, valor, pontos: pontosDe(regra.pesos[campo], valor) },
    );
  }

  if (lead.segmentos.length === 0) {
    parcelas.push({ campo: "segmentos", valor: SEM_RESPOSTA, pontos: 0 });
  }
  for (const segmento of lead.segmentos) {
    parcelas.push({ campo: "segmentos", valor: segmento, pontos: pontosDe(regra.pesos.segmentos, segmento) });
  }

  parcelas.push(
    lead.interesse
      ? { campo: "interesse", valor: SINAL_MORNO, pontos: regra.bonusMorno }
      : { campo: "interesse", valor: SEM_SINAL, pontos: 0 },
  );

  const total = parcelas.reduce((soma, p) => soma + p.pontos, 0);
  return { total, parcelas, versaoRegra: regra.versao };
}

/** Função pura exposta como `Nota.calcular(lead, regra)`, como no plano 005. */
export const Nota = { calcular: calcularNota };

const erroDeRegra = (mensagem: string) => falha("VALIDACAO", mensagem);

/**
 * Confere a regra antes de gravar: campos fechados, só valores do formulário, pontos inteiros de 0
 * a 100 e bônus morno no mesmo intervalo. Devolve cópias limpas.
 */
export function validarRegraNota(entrada: {
  pesos: PesosRegraNota;
  bonusMorno: number;
}): Resultado<{ pesos: PesosRegraNota; bonusMorno: number }> {
  const pontosValidos = (p: unknown): p is number =>
    typeof p === "number" && Number.isInteger(p) && p >= 0 && p <= LIMITE_PONTOS;

  if (!pontosValidos(entrada.bonusMorno)) {
    return erroDeRegra("O bônus do sinal morno precisa ser um inteiro de 0 a 100.");
  }

  const pesos = {} as PesosRegraNota;
  for (const campo of CAMPOS_NOTA) {
    const tabela: unknown = entrada.pesos?.[campo];
    if (typeof tabela !== "object" || tabela === null || Array.isArray(tabela)) {
      return erroDeRegra(`A regra precisa dos pesos de ${campo}.`);
    }
    const aceitos: readonly string[] = VALORES_DO_FORMULARIO[campo];
    const copia: Record<string, number> = {};
    for (const [valor, pontos] of Object.entries(tabela as Record<string, unknown>)) {
      if (!aceitos.includes(valor)) return erroDeRegra(`Valor fora do formulário em ${campo}.`);
      if (!pontosValidos(pontos)) return erroDeRegra(`Pontos inválidos em ${campo}: use inteiro de 0 a 100.`);
      copia[valor] = pontos;
    }
    pesos[campo] = copia;
  }
  return ok({ pesos, bonusMorno: entrada.bonusMorno });
}
