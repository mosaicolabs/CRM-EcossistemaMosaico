import { falha, ok, type Resultado } from "@mosaico-crm/kernel";

export const JORNADAS = ["AFILIADO", "EMPRESA", "COMPRADOR_PARCEIRO"] as const;
export type Jornada = (typeof JORNADAS)[number];

/** `INTERNA` é a Mosaico (sem portal); `PARCEIRO` são as empresas do portfólio. */
export const TIPOS_CONTA = ["INTERNA", "PARCEIRO"] as const;
export type TipoConta = (typeof TIPOS_CONTA)[number];

export const NIVEIS_PORTAL = ["1_AGREGADO", "2_LISTA", "3_STATUS"] as const;
export type NivelPortal = (typeof NIVEIS_PORTAL)[number];

/** Estratégia interna de aquisição dos serviços. Nunca sai para endpoint público nem portal. */
export const AQUISICOES = ["ATIVA", "PASSIVA"] as const;
export type Aquisicao = (typeof AQUISICOES)[number];

export const ESTADOS_CHAVE = ["INATIVA", "ATIVA"] as const;

/**
 * Frente da Renda Mosaico ligada a uma conta de parceiro (plano 004, D9). Mesmo código das
 * `PRODUTOS_INTERESSE` da captação. Opcional e único: quem preenche é o CEO.
 */
export const CODIGOS_FRENTE = ["radio", "canella", "avenos", "free", "bravite"] as const;
export type CodigoFrente = (typeof CODIGOS_FRENTE)[number];
export type EstadoChave = (typeof ESTADOS_CHAVE)[number];

const pertence =
  <T extends string>(lista: readonly T[]) =>
  (valor: unknown): valor is T =>
    typeof valor === "string" && (lista as readonly string[]).includes(valor);

export const ehJornada = pertence(JORNADAS);
export const ehTipoConta = pertence(TIPOS_CONTA);
export const ehNivelPortal = pertence(NIVEIS_PORTAL);
export const ehAquisicao = pertence(AQUISICOES);
export const ehCodigoFrente = pertence(CODIGOS_FRENTE);

export const LIMITE_NOME = 120;

/** Nome de item do catálogo: aparado, de 1 a 120 caracteres. */
export function validarNome(nome: string, campo = "nome"): Resultado<string> {
  const limpo = nome.trim();
  if (limpo.length === 0 || limpo.length > LIMITE_NOME) {
    return falha("VALIDACAO", "Nome inválido.", { campo });
  }
  return ok(limpo);
}
