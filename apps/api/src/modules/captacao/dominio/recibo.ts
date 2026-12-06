import type { Id } from "@mosaico-crm/kernel";
import type { Jornada } from "./tipos.js";

/** Comprovante de um envio aceito. `protocolo` é o que a pessoa recebe: opaco, não é o id do lead. */
export interface Recibo {
  id: Id;
  protocolo: string;
  leadId: Id;
  novoLead: boolean;
  chaveId: Id;
  jornada: Jornada;
  contaId: Id;
  ofertaId: Id;
  aceiteVersao: string;
  /** Conteúdo validado recebido (dados pessoais: fica só no banco). */
  dados: Record<string, unknown>;
  requestId: string;
  recebidoEm: Date;
}

/** `Atribuicao` do plano mestre, gravada por recibo. */
export interface Atribuicao {
  origem: string | null;
  utm: {
    source: string | null;
    medium: string | null;
    campaign: string | null;
    content: string | null;
    term: string | null;
  };
  fbclid: string | null;
  gclid: string | null;
  landingId: Id | null;
}

export interface RegistroIdempotencia {
  chave: Id;
  hash: string;
  reciboId: Id;
  protocolo: string;
  criadoEm: Date;
}

/** Alfabeto Base32 de Crockford (sem I, L, O, U): fácil de ditar e sem confusão visual. */
const ALFABETO = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/** Protocolo aleatório de 60 bits, `XXXX-XXXX-XXXX` (fonte criptográfica; sem relação com ids). */
export function gerarProtocolo(): string {
  const bytes = new Uint8Array(12);
  globalThis.crypto.getRandomValues(bytes);
  const letras = [...bytes].map((b) => ALFABETO[b & 31]).join("");
  return `${letras.slice(0, 4)}-${letras.slice(4, 8)}-${letras.slice(8, 12)}`;
}
