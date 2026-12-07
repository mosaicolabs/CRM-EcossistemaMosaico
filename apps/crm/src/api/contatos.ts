import { respostaContatos, type ConsultaContatos } from "@mosaico-crm/contracts";
import { useConsultaApi } from "./consultas";

export const CHAVE_CONTATOS = ["atendimento", "contatos"] as const;

/** Tamanho da página, igual ao do servidor (`LIMITE_CONTATOS` em `buscar-contatos.ts`). */
export const LIMITE_CONTATOS = 20;

/**
 * Lista de contatos por jornada. A busca (nome, e-mail ou telefone) vai no CORPO do POST, nunca na
 * URL nem em log (D8). A resposta não traz telefone nem e-mail.
 */
export function useContatos(consulta: ConsultaContatos, habilitada = true) {
  return useConsultaApi(
    [...CHAVE_CONTATOS, consulta],
    { metodo: "POST", caminho: "/atendimento/contatos/busca", corpo: consulta },
    respostaContatos,
    habilitada,
  );
}
