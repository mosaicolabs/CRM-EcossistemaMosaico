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
