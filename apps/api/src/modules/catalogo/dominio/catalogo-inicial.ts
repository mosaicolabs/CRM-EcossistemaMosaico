import type { Aquisicao, Jornada } from "./tipos.js";

export interface OfertaInicial {
  nome: string;
  jornada: Jornada;
  aquisicao: Aquisicao | null;
  /** Rótulo da chave de formulário criada para a oferta (inativa e sem fila). */
  rotuloChave: string;
}

/**
 * Conteúdo do seed (plano mestre T1.1 e D12 do plan-003). Só nomes conhecidos:
 * - conta INTERNA "Mosaico" com "Renda Mosaico" (AFILIADO), os cinco serviços (EMPRESA, com a
 *   aquisição OFICIAL de docs/MARCA.md §2) e a oferta genérica "Ainda não sei" (EMPRESA, D12);
 * - contas PARCEIRO com os nomes de docs/ECOSSISTEMA.md §2; todo o resto fica PENDENTE (null);
 * - uma chave por oferta da conta interna (6 EMPRESA + 1 AFILIADO), INATIVA e sem fila até a
 *   Tarefa C ligar as filas.
 */
export const CATALOGO_INICIAL = {
  contaInterna: {
    nome: "Mosaico",
    ofertas: [
      { nome: "Renda Mosaico", jornada: "AFILIADO", aquisicao: null, rotuloChave: "Site Mosaico · Renda Mosaico" },
      { nome: "Diagnóstico de vendas", jornada: "EMPRESA", aquisicao: "ATIVA", rotuloChave: "Site Mosaico · /para-empresas · Diagnóstico de vendas" },
      { nome: "Geração de leads", jornada: "EMPRESA", aquisicao: "ATIVA", rotuloChave: "Site Mosaico · /para-empresas · Geração de leads" },
      { nome: "Consultoria comercial", jornada: "EMPRESA", aquisicao: "PASSIVA", rotuloChave: "Site Mosaico · /para-empresas · Consultoria comercial" },
      { nome: "Operação de vendas", jornada: "EMPRESA", aquisicao: "PASSIVA", rotuloChave: "Site Mosaico · /para-empresas · Operação de vendas" },
      { nome: "Palestras comerciais", jornada: "EMPRESA", aquisicao: "PASSIVA", rotuloChave: "Site Mosaico · /para-empresas · Palestras comerciais" },
      { nome: "Ainda não sei", jornada: "EMPRESA", aquisicao: null, rotuloChave: "Site Mosaico · /para-empresas · Ainda não sei" },
    ] satisfies readonly OfertaInicial[],
  },
  parceiros: ["Canella & Santos", "AVENOS", "Free Automóveis", "Rádio 88 FM", "Bravite Tech"],
} as const;
