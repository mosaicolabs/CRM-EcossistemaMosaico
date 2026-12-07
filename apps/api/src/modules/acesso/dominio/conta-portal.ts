import { conflito, falha, novoId, ok, type Id, type Relogio, type Resultado } from "@mosaico-crm/kernel";
import { normalizarEmail } from "./usuario.js";

/** Nível de visão do portal. Mesmos valores de `catalogo` (`NIVEIS_PORTAL`); o `acesso` não importa o catálogo. */
export const NIVEIS_PORTAL = ["1_AGREGADO", "2_LISTA", "3_STATUS"] as const;
export type NivelPortal = (typeof NIVEIS_PORTAL)[number];

/** Tipo de conta do catálogo, só o necessário para o portal. */
export type TipoContaPortal = "INTERNA" | "PARCEIRO";

export const ESTADOS_CONTA_PORTAL = ["CONVIDADA", "ATIVA", "BLOQUEADA"] as const;
export type EstadoContaPortal = (typeof ESTADOS_CONTA_PORTAL)[number];

/**
 * Login de uma empresa parceira no portal (D4). Uma por conta PARCEIRO. O `idExterno` é o do Clerk
 * do PORTAL, nunca o do CRM. Só o estado e o vínculo decidem o acesso; o nível vem do catálogo.
 */
export interface ContaPortal {
  id: Id;
  contaId: Id;
  /** Sempre em minúsculas e sem espaços nas pontas. Nunca vai a log, evento ou auditoria. */
  email: string;
  /** Id no Clerk do portal. `null` até o primeiro login com o e-mail verificado. */
  idExterno: string | null;
  estado: EstadoContaPortal;
  criadoEm: Date;
  atualizadoEm: Date;
}

const FORMATO_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LIMITE_EMAIL = 254;

/** Cria a conta de portal no estado CONVIDADA. A regra da conta (PARCEIRO, com nível) fica no caso de uso. */
export function criarContaPortal(dados: { contaId: Id; email: string }, relogio: Relogio): Resultado<ContaPortal> {
  const email = normalizarEmail(dados.email);
  if (email.length > LIMITE_EMAIL || !FORMATO_EMAIL.test(email)) {
    return falha("VALIDACAO", "E-mail inválido.", { campo: "email" });
  }
  const agora = relogio.agora();
  return ok({
    id: novoId(),
    contaId: dados.contaId,
    email,
    idExterno: null,
    estado: "CONVIDADA",
    criadoEm: agora,
    atualizadoEm: agora,
  });
}

/** Vincula a identidade do portal no primeiro login. Só CONVIDADA sem identidade vincula. */
export function vincularContaPortal(conta: ContaPortal, idExterno: string, relogio: Relogio): Resultado<ContaPortal> {
  if (conta.estado !== "CONVIDADA" || conta.idExterno !== null) {
    return conflito("CONTA_PORTAL_JA_EXISTE", "Esta conta de portal já está vinculada.");
  }
  return ok({ ...conta, idExterno, estado: "ATIVA", atualizadoEm: relogio.agora() });
}

/** Bloqueia a conta. A revogação das sessões do portal sai pelo outbox. */
export function bloquearContaPortal(conta: ContaPortal, relogio: Relogio): ContaPortal {
  return { ...conta, estado: "BLOQUEADA", atualizadoEm: relogio.agora() };
}

/**
 * Libera a conta bloqueada. Volta a ATIVA se já havia identidade vinculada, e a CONVIDADA se ainda
 * não entrou (o convite continua valendo).
 */
export function liberarContaPortal(conta: ContaPortal, relogio: Relogio): ContaPortal {
  const estado: EstadoContaPortal = conta.idExterno === null ? "CONVIDADA" : "ATIVA";
  return { ...conta, estado, atualizadoEm: relogio.agora() };
}

/** Máscara para tela e lista: `contato@empresa.com.br` vira `c***@e***.com.br`. Nunca o e-mail inteiro. */
export function mascararEmail(email: string): string {
  const arroba = email.indexOf("@");
  if (arroba <= 0) return "***";
  const local = email.slice(0, arroba);
  const dominio = email.slice(arroba + 1);
  const primeiroPonto = dominio.indexOf(".");
  const primeiroRotulo = primeiroPonto > 0 ? dominio.slice(0, primeiroPonto) : dominio;
  const resto = primeiroPonto > 0 ? dominio.slice(primeiroPonto) : "";
  return `${local.charAt(0)}***@${primeiroRotulo.charAt(0)}***${resto}`;
}
