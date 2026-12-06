import type { Id } from "@mosaico-crm/kernel";
import type { Aquisicao, Jornada } from "./tipos.js";

export interface OfertaInicial {
  /** Id fixo da oferta semeada. */
  id: Id;
  nome: string;
  jornada: Jornada;
  aquisicao: Aquisicao | null;
  /** Id fixo e rótulo da chave de formulário criada para a oferta (inativa e sem fila). */
  chaveId: Id;
  rotuloChave: string;
}

/**
 * Versão do seed. O seed de uma versão roda UMA vez por banco (marca em `catalogo.seed_aplicado`):
 * depois disso, o catálogo é do CEO, e renomear ou remover um item semeado nunca é desfeito.
 * Conteúdo novo para o seed entra numa versão nova, com ids novos.
 */
export const VERSAO_SEED_CATALOGO = 1;

/** Ids fixos (UUID v4 válidos, prefixo `5eed`): identidade estável dos itens semeados. */
const ID = (grupo: number, n: number) =>
  `5eed000${grupo}-0000-4000-8000-${String(n).padStart(12, "0")}` as Id;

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
    id: ID(1, 1),
    nome: "Mosaico",
    ofertas: [
      { id: ID(2, 1), nome: "Renda Mosaico", jornada: "AFILIADO", aquisicao: null, chaveId: ID(3, 1), rotuloChave: "Site Mosaico · Renda Mosaico" },
      { id: ID(2, 2), nome: "Diagnóstico de vendas", jornada: "EMPRESA", aquisicao: "ATIVA", chaveId: ID(3, 2), rotuloChave: "Site Mosaico · /para-empresas · Diagnóstico de vendas" },
      { id: ID(2, 3), nome: "Geração de leads", jornada: "EMPRESA", aquisicao: "ATIVA", chaveId: ID(3, 3), rotuloChave: "Site Mosaico · /para-empresas · Geração de leads" },
      { id: ID(2, 4), nome: "Consultoria comercial", jornada: "EMPRESA", aquisicao: "PASSIVA", chaveId: ID(3, 4), rotuloChave: "Site Mosaico · /para-empresas · Consultoria comercial" },
      { id: ID(2, 5), nome: "Operação de vendas", jornada: "EMPRESA", aquisicao: "PASSIVA", chaveId: ID(3, 5), rotuloChave: "Site Mosaico · /para-empresas · Operação de vendas" },
      { id: ID(2, 6), nome: "Palestras comerciais", jornada: "EMPRESA", aquisicao: "PASSIVA", chaveId: ID(3, 6), rotuloChave: "Site Mosaico · /para-empresas · Palestras comerciais" },
      { id: ID(2, 7), nome: "Ainda não sei", jornada: "EMPRESA", aquisicao: null, chaveId: ID(3, 7), rotuloChave: "Site Mosaico · /para-empresas · Ainda não sei" },
    ] satisfies readonly OfertaInicial[],
  },
  parceiros: [
    { id: ID(1, 2), nome: "Canella & Santos" },
    { id: ID(1, 3), nome: "AVENOS" },
    { id: ID(1, 4), nome: "Free Automóveis" },
    { id: ID(1, 5), nome: "Rádio 88 FM" },
    { id: ID(1, 6), nome: "Bravite Tech" },
  ],
} as const;
