/**
 * Rótulos da avaliação de afiliados (plano 005, Tarefa E): os códigos dos formulários (ficha e
 * configuração), a situação e os valores de marcação. Código desconhecido aparece como veio.
 */
/**
 * Rótulos legíveis dos códigos dos formulários: serviços com os nomes oficiais da Mosaico e os
 * textos de opção do site (Renda Mosaico). Código desconhecido aparece como veio.
 */
export const TEXTO_DO_CODIGO = {
  servico: {
    "diagnostico-de-vendas": "Diagnóstico de vendas",
    "geracao-de-leads": "Geração de leads",
    "consultoria-comercial": "Consultoria comercial",
    "operacao-de-vendas": "Operação de vendas",
    "palestras-comerciais": "Palestras comerciais",
    "nao-sei": "Não sei",
  },
  vendas: { atual: "Sim, trabalha com vendas hoje", passado: "Sim, já trabalhou", nao: "Ainda não" },
  segmento: {
    comercio: "Comércio e varejo",
    industria: "Empresários e indústria",
    liberais: "Profissionais liberais",
    saude: "Saúde e odontologia",
    automotivo: "Automotivo",
    imobiliario: "Imobiliário e construção",
    alimentacao: "Alimentação e eventos",
    "terceiro-setor": "Igrejas e terceiro setor",
    publico: "Setor público",
    outro: "Outro",
  },
  frente: {
    "sem-preferencia": "Sem preferência",
    radio: "Rádio 88 FM",
    canella: "Canella & Santos (contabilidade)",
    avenos: "AVENOS (sonorização)",
    free: "Free Automóveis (veículos)",
    bravite: "Bravite Tech (tecnologia)",
  },
  pagamento: { mei: "MEI", rpa: "RPA", indefinido: "Ainda não sabe" },
  origem: { indicacao: "Indicação de alguém", instagram: "Instagram", linkedin: "LinkedIn", evento: "Evento ou palestra", outro: "Outro" },
} as const satisfies Record<string, Record<string, string>>;

export const texto = (grupo: keyof typeof TEXTO_DO_CODIGO, codigo: string): string =>
  (TEXTO_DO_CODIGO[grupo] as Record<string, string>)[codigo] ?? codigo;

/** Situação da avaliação (estado da API). O rótulo acompanha o ícone: nunca só cor. */
export const ROTULO_SITUACAO = {
  SEM_AVALIACAO: "Sem avaliação",
  EM_AVALIACAO: "Em avaliação",
  COMPLEMENTO_PEDIDO: "Complemento pedido",
  APROVADO_AGUARDANDO_LIBERACAO: "Aprovado, aguardando liberação",
  LIBERADO: "Liberado",
  RECUSADO: "Recusado",
} as const;

export const ROTULO_MARCACAO = { ATENDE: "Atende", NAO_ATENDE: "Não atende", NAO_SE_APLICA: "Não se aplica" } as const;

/** Campo da parcela da nota (o nome técnico nunca aparece na tela). */
export const ROTULO_CAMPO_NOTA: Record<string, string> = {
  vendas: "Experiência com vendas",
  segmentos: "Segmento",
  pagamento: "Pagamento",
  comoConheceu: "Como conheceu",
  interesse: "Sinal morno (Quero indicar)",
};

/** Resposta de uma parcela da nota: códigos do formulário e os valores sem resposta ou sinal. */
export function respostaDaParcela(campo: string, valor: string): string {
  if (valor === "morno") return "Sinal morno";
  if (valor === "sem sinal") return "Sem sinal";
  if (valor === "sem resposta") return "Sem resposta";
  const grupo = campo === "segmentos" ? "segmento" : campo === "comoConheceu" ? "origem" : campo;
  return texto(grupo as keyof typeof TEXTO_DO_CODIGO, valor);
}
