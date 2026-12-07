import { respostaListaEmpresas, resumoEmpresaDetalhe } from "@mosaico-crm/contracts";
import { seg, useConsultaApi } from "./consultas";

/** Empresas do portfólio (plano 004, Tarefa H). Só agregados: as pessoas vêm de `useContatos`. */
export const CHAVE_EMPRESAS = ["painel", "empresas"] as const;

export function useEmpresas() {
  return useConsultaApi([...CHAVE_EMPRESAS, "lista"], { metodo: "GET", caminho: "/painel/empresas" }, respostaListaEmpresas);
}

export function useEmpresa(contaId: string) {
  return useConsultaApi(
    [...CHAVE_EMPRESAS, contaId],
    { metodo: "GET", caminho: `/painel/empresas/${seg(contaId)}` },
    resumoEmpresaDetalhe,
    contaId !== "",
  );
}
