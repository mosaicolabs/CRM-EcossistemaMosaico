// Dublês de teste do módulo `parceiros`. Fora da API pública de produção (`../index.ts`).
import { ConsultasPortal } from "../casos-de-uso/consultas-portal.js";
import { LeadsDaContaEmMemoria, NumerosDaContaEmMemoria, ReferenciasDaContaEmMemoria } from "./dubles-em-memoria.js";

export * from "./dubles-em-memoria.js";

/** Consultas do portal com os dublês em memória (leads, números e referências). */
export function criarParceirosEmMemoria() {
  const leads = new LeadsDaContaEmMemoria();
  const numeros = new NumerosDaContaEmMemoria();
  const referencias = new ReferenciasDaContaEmMemoria();
  return { consultas: new ConsultasPortal({ leads, numeros, referencias }), leads, numeros, referencias };
}
