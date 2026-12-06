import {
  respostaCampanha,
  respostaChave,
  respostaConta,
  respostaFila,
  respostaFunil,
  respostaLanding,
  respostaListaCampanhas,
  respostaListaChaves,
  respostaListaContas,
  respostaListaFilas,
  respostaListaFunis,
  respostaListaLandings,
  respostaListaNichos,
  respostaListaOfertas,
  respostaListaUsuarios,
  respostaNicho,
  respostaOferta,
  respostaUsuario,
} from "@mosaico-crm/contracts";
import { seg, useConsultaApi, useMutacaoApi, type Esquema } from "./consultas";

type Pagina<T> = { itens: T[]; total: number; limite: number; deslocamento: number };

/** Um recurso listável da configuração: caminho na API, chave de cache e contratos de resposta. */
export interface Recurso<T> {
  chave: readonly string[];
  caminho: string;
  lista: Esquema<Pagina<T>>;
  item: Esquema<T>;
}

function recurso<T>(chave: readonly string[], caminho: string, lista: Esquema<Pagina<T>>, item: Esquema<T>): Recurso<T> {
  return { chave, caminho, lista, item };
}

export const RECURSOS = {
  contas: recurso(["catalogo", "contas"], "/catalogo/contas", respostaListaContas, respostaConta),
  ofertas: recurso(["catalogo", "ofertas"], "/catalogo/ofertas", respostaListaOfertas, respostaOferta),
  campanhas: recurso(["catalogo", "campanhas"], "/catalogo/campanhas", respostaListaCampanhas, respostaCampanha),
  nichos: recurso(["catalogo", "nichos"], "/catalogo/nichos", respostaListaNichos, respostaNicho),
  landings: recurso(["catalogo", "landings"], "/catalogo/landings", respostaListaLandings, respostaLanding),
  chaves: recurso(["catalogo", "chaves"], "/catalogo/chaves", respostaListaChaves, respostaChave),
  filas: recurso(["atendimento", "filas"], "/atendimento/filas", respostaListaFilas, respostaFila),
  funis: recurso(["atendimento", "funis"], "/atendimento/funis", respostaListaFunis, respostaFunil),
  usuarios: recurso(["usuarios"], "/usuarios", respostaListaUsuarios, respostaUsuario),
} as const;

/** Maior página que a API entrega (`limiteMaximoListagem`). */
export const LIMITE_PAGINA = 50;

/**
 * Uma página da lista. `filtro`: filtros que a API do recurso aceita (só ids e valores fixos, nunca
 * dado pessoal; vão na query string).
 */
export function useLista<T>(r: Recurso<T>, deslocamento = 0, limite = LIMITE_PAGINA, habilitada = true, filtro: Readonly<Record<string, string>> = {}) {
  const consulta = { ...filtro, limite, deslocamento };
  return useConsultaApi([...r.chave, "lista", consulta], { metodo: "GET", caminho: r.caminho, consulta }, r.lista, habilitada);
}

export function useCriar<T>(r: Recurso<T>) {
  return useMutacaoApi((corpo: unknown) => ({ metodo: "POST", caminho: r.caminho, corpo }), r.item, [r.chave]);
}

export function useAlterar<T>(r: Recurso<T>) {
  return useMutacaoApi(
    ({ id, corpo }: { id: string; corpo: unknown }) => ({ metodo: "PATCH", caminho: `${r.caminho}/${seg(id)}`, corpo }),
    r.item,
    [r.chave],
  );
}

export function useRemover<T>(r: Recurso<T>) {
  return useMutacaoApi((id: string) => ({ metodo: "DELETE", caminho: `${r.caminho}/${seg(id)}` }), null, [r.chave]);
}

/**
 * Opções para um seletor e o nome de cada id (primeira página: até 50 itens). `habilitada: false`
 * não chama a API (perfil sem acesso à lista): devolve opções vazias.
 */
export function useOpcoes<T extends { id: string }>(
  r: Recurso<T>,
  rotulo: (item: T) => string,
  habilitada = true,
  /** Quais itens aparecem no seletor; `nomeDe` continua conhecendo todos (ex.: carteira antiga). */
  incluir: (item: T) => boolean = () => true,
) {
  const lista = useLista(r, 0, LIMITE_PAGINA, habilitada);
  const itens = lista.data?.itens ?? [];
  const todas = itens.map((i) => ({ valor: i.id, rotulo: rotulo(i) }));
  const opcoes = itens.filter(incluir).map((i) => ({ valor: i.id, rotulo: rotulo(i) }));
  const nomes = new Map(todas.map((o) => [o.valor, o.rotulo]));
  return { opcoes, nomeDe: (id: string | null) => (id === null ? "—" : (nomes.get(id) ?? "—")), carregando: lista.isPending, consulta: lista };
}

/** Ativa (`ativar`) ou desativa uma chave de formulário. A ativação exige fila com responsável. */
export function useAcaoChave(acao: "ativar" | "desativar") {
  const r = RECURSOS.chaves;
  return useMutacaoApi((id: string) => ({ metodo: "POST", caminho: `${r.caminho}/${seg(id)}/${acao}` }), r.item, [r.chave]);
}
