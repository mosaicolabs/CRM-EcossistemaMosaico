import { useQuery } from "@tanstack/react-query";
import {
  respostaFila,
  respostaFunil,
  respostaEtapa,
  respostaExcluirEtapa,
  respostaListaFilas,
  respostaMembro,
  respostaMembros,
  type RespostaFila,
} from "@mosaico-crm/contracts";
import { ErroApi } from "./cliente";
import { useClienteApi } from "./contexto";
import { seg, useConsultaApi, useMutacaoApi } from "./consultas";
import { LIMITE_PAGINA, RECURSOS } from "./recursos";

const FILAS = RECURSOS.filas;
const FUNIS = RECURSOS.funis;

/**
 * Uma fila pelo id. A API não tem `GET /filas/:id`: percorre as páginas da lista (as filas são
 * poucas; no máximo 20 páginas de 50) até achar.
 */
export function useFila(id: string) {
  const cliente = useClienteApi();
  return useQuery({
    queryKey: [...FILAS.chave, "item", id],
    queryFn: async (): Promise<RespostaFila> => {
      for (let deslocamento = 0, pagina = 0; pagina < 20; pagina++, deslocamento += LIMITE_PAGINA) {
        const dados = await cliente.requisitar({
          metodo: "GET",
          caminho: FILAS.caminho,
          consulta: { limite: LIMITE_PAGINA, deslocamento },
        });
        const r = respostaListaFilas.safeParse(dados);
        if (!r.success) throw new ErroApi({ status: 0, codigo: "RESPOSTA_INVALIDA", mensagem: "Resposta inesperada.", requestId: undefined });
        const achada = r.data.itens.find((f) => f.id === id);
        if (achada) return achada;
        if (deslocamento + LIMITE_PAGINA >= r.data.total) break;
      }
      throw new ErroApi({ status: 404, codigo: "NAO_ENCONTRADO", mensagem: "Fila não encontrada.", requestId: undefined });
    },
  });
}

function useAcaoFila(id: string, metodo: "PATCH" | "PUT" | "POST", sufixo: string) {
  return useMutacaoApi(
    (corpo: unknown) => ({ metodo, caminho: `${FILAS.caminho}/${seg(id)}${sufixo}`, corpo }),
    respostaFila,
    [FILAS.chave],
  );
}

/** Escritas numa fila; todas devolvem a fila atualizada. */
export function useAcoesFila(id: string) {
  return {
    alterar: useAcaoFila(id, "PATCH", ""),
    horario: useAcaoFila(id, "PUT", "/horario"),
    prazo: useAcaoFila(id, "PUT", "/prazo"),
    autoRedistribuicao: useAcaoFila(id, "PUT", "/auto-redistribuicao"),
    ativar: useAcaoFila(id, "POST", "/ativar"),
    desativar: useAcaoFila(id, "POST", "/desativar"),
  };
}

export function useMembrosFila(id: string) {
  const chave = [...FILAS.chave, "membros", id];
  const caminho = `${FILAS.caminho}/${seg(id)}/membros`;
  return {
    lista: useConsultaApi(chave, { metodo: "GET", caminho }, respostaMembros),
    adicionar: useMutacaoApi((usuarioId: string) => ({ metodo: "POST", caminho, corpo: { usuarioId } }), respostaMembro, [chave]),
    remover: useMutacaoApi((usuarioId: string) => ({ metodo: "DELETE", caminho: `${caminho}/${seg(usuarioId)}` }), null, [chave]),
  };
}

export function useFunil(id: string) {
  return useConsultaApi([...FUNIS.chave, "item", id], { metodo: "GET", caminho: `${FUNIS.caminho}/${seg(id)}` }, respostaFunil);
}

/** Escritas num funil e nas etapas dele. */
export function useAcoesFunil(id: string) {
  const base = `${FUNIS.caminho}/${seg(id)}`;
  const invalidar = [FUNIS.chave];
  return {
    criarEtapa: useMutacaoApi((corpo: unknown) => ({ metodo: "POST", caminho: `${base}/etapas`, corpo }), respostaEtapa, invalidar),
    alterarEtapa: useMutacaoApi(
      ({ etapaId, corpo }: { etapaId: string; corpo: unknown }) => ({ metodo: "PATCH", caminho: `${base}/etapas/${seg(etapaId)}`, corpo }),
      respostaEtapa,
      invalidar,
    ),
    excluirEtapa: useMutacaoApi(
      ({ etapaId, corpo }: { etapaId: string; corpo: unknown }) => ({ metodo: "POST", caminho: `${base}/etapas/${seg(etapaId)}/excluir`, corpo }),
      respostaExcluirEtapa,
      invalidar,
    ),
  };
}
