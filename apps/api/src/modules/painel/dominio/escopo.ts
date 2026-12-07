import { falha, ok, type Id, type Resultado } from "@mosaico-crm/kernel";

export const JORNADAS_PAINEL = ["AFILIADO", "EMPRESA", "COMPRADOR_PARCEIRO"] as const;
export type JornadaPainel = (typeof JORNADAS_PAINEL)[number];

/**
 * Quem pede o painel, como o `acesso` o leu do banco do CRM (nunca do Clerk nem do cliente).
 * Estrutural: o painel não importa o domínio de outro módulo.
 */
export interface AtorPainel {
  id: Id;
  perfil: string;
  estado: string;
  contasNaCarteira: readonly Id[];
  /** Capacidade `painel.ver` da matriz de perfis do `acesso` (fonte única da permissão). */
  podeVerPainel: boolean;
  /** Capacidade `afiliados.avaliar` (CEO e gestor de afiliados): quem vê a seção Afiliados do painel. */
  podeVerAfiliados?: boolean;
}

/**
 * Até onde o painel alcança:
 * - `TUDO`: CEO;
 * - `JORNADA`: gestor de afiliados (só AFILIADO);
 * - `CONTAS`: gestor de parceiro (a conta escolhida, sempre da carteira, D7).
 * O atendente não vê o painel (o spec reserva o painel ao CEO e aos gestores).
 */
export type EscopoPainel =
  | { tipo: "TUDO" }
  | { tipo: "JORNADA"; jornada: JornadaPainel }
  | { tipo: "CONTAS"; contaIds: readonly Id[] };

export interface FiltrosPainel {
  jornada?: JornadaPainel | undefined;
  contaId?: Id | undefined;
  campanhaId?: Id | undefined;
  nichoId?: Id | undefined;
}

/**
 * Decide o escopo pelo perfil e confere os filtros contra ele. O que está fora do alcance
 * responde `NAO_ENCONTRADO` (não revela que existe), como a fila e a ficha.
 */
export function resolverEscopo(ator: AtorPainel, filtros: FiltrosPainel): Resultado<{ escopo: EscopoPainel; filtros: FiltrosPainel }> {
  const negado = falha("SEM_PERMISSAO", "Sem permissão para ver o painel.");
  const fora = falha("NAO_ENCONTRADO", "Não encontrado.");
  if (ator.estado !== "ATIVO" || !ator.podeVerPainel) return negado;
  switch (ator.perfil) {
    case "CEO":
      return ok({ escopo: { tipo: "TUDO" }, filtros });
    case "GESTOR_AFILIADOS":
      if (filtros.jornada !== undefined && filtros.jornada !== "AFILIADO") return fora;
      return ok({ escopo: { tipo: "JORNADA", jornada: "AFILIADO" }, filtros: { ...filtros, jornada: "AFILIADO" } });
    case "GESTOR_PARCEIRO": {
      const carteira = ator.contasNaCarteira;
      // Falha fechada: gestor de parceiro sem conta não vê nada.
      if (carteira.length === 0) return negado;
      let contaId = filtros.contaId;
      if (contaId === undefined) {
        if (carteira.length > 1) return falha("VALIDACAO", "Escolha a conta.", { campo: "contaId" });
        contaId = carteira[0]!;
      }
      if (!carteira.includes(contaId)) return fora;
      return ok({ escopo: { tipo: "CONTAS", contaIds: [contaId] }, filtros: { ...filtros, contaId } });
    }
    default:
      return negado;
  }
}

/** Jornadas que aparecem como linhas (com zeros) no escopo e no filtro. */
export function jornadasVisiveis(escopo: EscopoPainel, filtros: FiltrosPainel): JornadaPainel[] {
  if (escopo.tipo === "JORNADA") return [escopo.jornada];
  if (filtros.jornada) return [filtros.jornada];
  return [...JORNADAS_PAINEL];
}

/**
 * Escopo da lista e do detalhe de empresas (Tarefa H, D10). Mesma regra de jornada da busca de
 * contatos: CEO vê todas as jornadas; gestor de afiliados só AFILIADO (e as empresas todas, sem
 * dado de compradores); gestor de parceiro só as contas da carteira, com COMPRADOR_PARCEIRO.
 * Atendente e quem não vê o painel recebem `SEM_PERMISSAO`.
 */
export type EscopoEmpresas =
  | { tipo: "TUDO" }
  | { tipo: "AFILIADOS" }
  | { tipo: "CONTAS"; contaIds: readonly Id[] };

export function resolverEscopoEmpresas(ator: AtorPainel): Resultado<EscopoEmpresas> {
  const negado = falha("SEM_PERMISSAO", "Sem permissão para ver as empresas.");
  if (ator.estado !== "ATIVO" || !ator.podeVerPainel) return negado;
  switch (ator.perfil) {
    case "CEO":
      return ok({ tipo: "TUDO" });
    case "GESTOR_AFILIADOS":
      return ok({ tipo: "AFILIADOS" });
    case "GESTOR_PARCEIRO":
      // Falha fechada: sem conta na carteira, nenhuma empresa.
      if (ator.contasNaCarteira.length === 0) return negado;
      return ok({ tipo: "CONTAS", contaIds: [...ator.contasNaCarteira] });
    default:
      return negado;
  }
}

/** Jornadas que aparecem nas contagens de cada empresa para este escopo. */
export function jornadasDaEmpresa(escopo: EscopoEmpresas): JornadaPainel[] {
  switch (escopo.tipo) {
    case "TUDO":
      return [...JORNADAS_PAINEL];
    case "AFILIADOS":
      return ["AFILIADO"];
    case "CONTAS":
      return ["COMPRADOR_PARCEIRO"];
  }
}

/** Afiliados interessados por empresa: só CEO e gestor de afiliados (D10). */
export function veAfiliadosDaEmpresa(escopo: EscopoEmpresas): boolean {
  return escopo.tipo !== "CONTAS";
}

/**
 * Seção Afiliados do painel (plano 005, Tarefa G): só quem avalia afiliados (CEO e gestor de
 * afiliados). Gestor de parceiro e atendente recebem `SEM_PERMISSAO`.
 */
export function resolverAcessoAfiliados(ator: AtorPainel): Resultado<true> {
  if (ator.estado !== "ATIVO" || ator.podeVerAfiliados !== true) {
    return falha("SEM_PERMISSAO", "Sem permissão para ver os afiliados no painel.");
  }
  return ok(true);
}
