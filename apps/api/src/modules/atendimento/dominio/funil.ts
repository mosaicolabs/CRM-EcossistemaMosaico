import { conflito, falha, type Id, novoId, ok, type Relogio, type Resultado } from "@mosaico-crm/kernel";

/**
 * Funil e etapas (T1.3). Toda etapa tem `categoriaBase` obrigatória: é ela que as métricas usam,
 * qualquer que seja o nome que a gestão der à etapa. Há um funil `PADRAO` (único); uma conta ou
 * uma campanha pode ganhar um funil próprio, copiado do padrão. Precedência ao escolher o funil de
 * um lead: campanha > conta > padrão.
 */
export const CATEGORIAS_BASE = ["NOVO", "EM_ANDAMENTO", "GANHO", "PERDIDO"] as const;
export type CategoriaBase = (typeof CATEGORIAS_BASE)[number];

export const ESCOPOS_FUNIL = ["PADRAO", "CONTA", "CAMPANHA"] as const;
export type EscopoFunil = (typeof ESCOPOS_FUNIL)[number];

export function ehCategoriaBase(valor: unknown): valor is CategoriaBase {
  return typeof valor === "string" && (CATEGORIAS_BASE as readonly string[]).includes(valor);
}

export interface Etapa {
  id: Id;
  funilId: Id;
  nome: string;
  categoriaBase: CategoriaBase;
  /** Posição no funil (menor primeiro; empate pela criação). */
  ordem: number;
  /** Etapa do seed marcada EXEMPLO FICTÍCIO até a gestão aprovar (o CEO desmarca). */
  exemploFicticio: boolean;
  criadoEm: Date;
  atualizadoEm: Date;
}

export interface Funil {
  id: Id;
  nome: string;
  escopo: EscopoFunil;
  /** `CONTA` e `CAMPANHA`: a conta do catálogo (na campanha, a conta dela). `PADRAO`: null. */
  contaId: Id | null;
  /** Só `CAMPANHA`. */
  campanhaId: Id | null;
  /** Em ordem (`ordem`, depois criação, depois id). */
  etapas: Etapa[];
  criadoEm: Date;
  atualizadoEm: Date;
}

export const LIMITE_NOME_FUNIL = 120;
export const LIMITE_NOME_ETAPA = 80;
export const LIMITE_ETAPAS_POR_FUNIL = 30;
export const ORDEM_MAXIMA = 1000;

function validarNome(nome: unknown, limite: number): Resultado<string> {
  const limpo = typeof nome === "string" ? nome.trim() : "";
  if (limpo.length === 0 || limpo.length > limite) return falha("VALIDACAO", "Nome inválido.", { campo: "nome" });
  return ok(limpo);
}

function validarOrdem(ordem: unknown): Resultado<number> {
  if (typeof ordem !== "number" || !Number.isInteger(ordem) || ordem < 0 || ordem > ORDEM_MAXIMA) {
    return falha("VALIDACAO", "Ordem inválida.", { campo: "ordem" });
  }
  return ok(ordem);
}

const categoriaInvalida = () =>
  falha("VALIDACAO", "Toda etapa precisa de uma categoria base válida.", { campo: "categoriaBase" });

export function ordenarEtapas(etapas: readonly Etapa[]): Etapa[] {
  return [...etapas].sort(
    (a, b) => a.ordem - b.ordem || a.criadoEm.getTime() - b.criadoEm.getTime() || a.id.localeCompare(b.id),
  );
}

/** Cria uma etapa. Sem `categoriaBase` válida a etapa é inválida (`etapa_sem_categoria_invalida`). */
export function criarEtapa(
  dados: {
    funilId: Id;
    nome: string;
    categoriaBase: CategoriaBase | undefined;
    ordem: number;
    exemploFicticio?: boolean;
    id?: Id;
  },
  relogio: Relogio,
): Resultado<Etapa> {
  const nome = validarNome(dados.nome, LIMITE_NOME_ETAPA);
  if (!nome.ok) return nome;
  if (!ehCategoriaBase(dados.categoriaBase)) return categoriaInvalida();
  const ordem = validarOrdem(dados.ordem);
  if (!ordem.ok) return ordem;
  const agora = relogio.agora();
  return ok({
    id: dados.id ?? novoId(),
    funilId: dados.funilId,
    nome: nome.valor,
    categoriaBase: dados.categoriaBase,
    ordem: ordem.valor,
    exemploFicticio: dados.exemploFicticio ?? false,
    criadoEm: agora,
    atualizadoEm: agora,
  });
}

export interface MudancaEtapa {
  nome?: string;
  categoriaBase?: CategoriaBase;
  ordem?: number;
  /** Só aceita `false`: o CEO aprova a etapa (deixa de ser EXEMPLO FICTÍCIO). */
  exemploFicticio?: false;
}

export function alterarEtapa(etapa: Etapa, m: MudancaEtapa, relogio: Relogio): Resultado<Etapa> {
  let { nome, categoriaBase, ordem, exemploFicticio } = etapa;
  if (m.nome !== undefined) {
    const n = validarNome(m.nome, LIMITE_NOME_ETAPA);
    if (!n.ok) return n;
    nome = n.valor;
  }
  if (m.categoriaBase !== undefined) {
    if (!ehCategoriaBase(m.categoriaBase)) return categoriaInvalida();
    categoriaBase = m.categoriaBase;
  }
  if (m.ordem !== undefined) {
    const o = validarOrdem(m.ordem);
    if (!o.ok) return o;
    ordem = o.valor;
  }
  if (m.exemploFicticio !== undefined) {
    if (m.exemploFicticio !== false) return falha("VALIDACAO", "Valor inválido.", { campo: "exemploFicticio" });
    exemploFicticio = false;
  }
  return ok({ ...etapa, nome, categoriaBase, ordem, exemploFicticio, atualizadoEm: relogio.agora() });
}

/**
 * Regras do conjunto de etapas de um funil: ao menos uma etapa `NOVO` (a entrada do lead), nomes
 * únicos e no máximo `LIMITE_ETAPAS_POR_FUNIL`.
 */
export function conferirEtapasDoFunil(etapas: readonly Etapa[]): Resultado<void> {
  if (etapas.length > LIMITE_ETAPAS_POR_FUNIL) {
    return conflito("FUNIL_LIMITE_ETAPAS", `O funil aceita no máximo ${LIMITE_ETAPAS_POR_FUNIL} etapas.`);
  }
  if (!etapas.some((e) => e.categoriaBase === "NOVO")) {
    return conflito("FUNIL_SEM_ETAPA_NOVO", "O funil precisa de ao menos uma etapa da categoria NOVO.", { campo: "categoriaBase" });
  }
  const nomes = new Set(etapas.map((e) => e.nome.toLocaleLowerCase("pt-BR")));
  if (nomes.size !== etapas.length) return conflito("ETAPA_NOME_REPETIDO", "Já existe uma etapa com este nome no funil.", { campo: "nome" });
  return ok(undefined);
}

/** A etapa de entrada: a primeira `NOVO`, na ordem do funil. */
export function etapaInicial(funil: Funil): Etapa | null {
  return ordenarEtapas(funil.etapas).find((e) => e.categoriaBase === "NOVO") ?? null;
}

/** Funil padrão (só o seed cria; id fixo). */
export function criarFunilPadrao(
  dados: { id: Id; nome: string; etapas: readonly { id: Id; nome: string; categoriaBase: CategoriaBase }[] },
  relogio: Relogio,
): Resultado<Funil> {
  const nome = validarNome(dados.nome, LIMITE_NOME_FUNIL);
  if (!nome.ok) return nome;
  const etapas: Etapa[] = [];
  for (const [i, e] of dados.etapas.entries()) {
    const etapa = criarEtapa({ ...e, funilId: dados.id, ordem: i, exemploFicticio: true }, relogio);
    if (!etapa.ok) return etapa;
    etapas.push(etapa.valor);
  }
  const conferido = conferirEtapasDoFunil(etapas);
  if (!conferido.ok) return conferido;
  const agora = relogio.agora();
  return ok({ id: dados.id, nome: nome.valor, escopo: "PADRAO", contaId: null, campanhaId: null, etapas, criadoEm: agora, atualizadoEm: agora });
}

/**
 * Funil próprio de uma conta ou campanha, copiado do padrão (mesmos nomes, categorias, ordem e
 * marca EXEMPLO FICTÍCIO; ids novos).
 */
export function copiarFunilDoPadrao(
  padrao: Funil,
  destino: { escopo: "CONTA"; contaId: Id; nome: string } | { escopo: "CAMPANHA"; contaId: Id; campanhaId: Id; nome: string },
  relogio: Relogio,
): Resultado<Funil> {
  const nome = validarNome(destino.nome, LIMITE_NOME_FUNIL);
  if (!nome.ok) return nome;
  const id = novoId();
  const agora = relogio.agora();
  const etapas = ordenarEtapas(padrao.etapas).map((e) => ({ ...e, id: novoId(), funilId: id, criadoEm: agora, atualizadoEm: agora }));
  return ok({
    id,
    nome: nome.valor,
    escopo: destino.escopo,
    contaId: destino.contaId,
    campanhaId: destino.escopo === "CAMPANHA" ? destino.campanhaId : null,
    etapas,
    criadoEm: agora,
    atualizadoEm: agora,
  });
}

export function renomearFunil(funil: Funil, nome: string, relogio: Relogio): Resultado<Funil> {
  const n = validarNome(nome, LIMITE_NOME_FUNIL);
  if (!n.ok) return n;
  return ok({ ...funil, nome: n.valor, atualizadoEm: relogio.agora() });
}

/**
 * Precedência campanha > conta > padrão, entre os candidatos já lidos. O funil da campanha só
 * vale se for da mesma conta (defesa contra dado incoerente).
 */
export function escolherFunil(
  alvo: { contaId: Id; campanhaId?: Id | null },
  candidatos: { campanha: Funil | null; conta: Funil | null; padrao: Funil | null },
): Funil | null {
  if (alvo.campanhaId && candidatos.campanha && candidatos.campanha.contaId === alvo.contaId) return candidatos.campanha;
  if (candidatos.conta && candidatos.conta.contaId === alvo.contaId) return candidatos.conta;
  return candidatos.padrao;
}
