import { novoId, type Id, type Relogio } from "@mosaico-crm/kernel";

/**
 * Tarefa do lead (plano mestre): próxima ação com `vencimento`. Todo lead aberto tem exatamente
 * uma tarefa ABERTA (`PROXIMA_ACAO` ou `ACOMPANHAMENTO`). O dono é o responsável do lead.
 * `prazoEstouradoEm` marca que o `PrazoEstourado` já saiu (uma vez por tarefa). Conclusão com a
 * próxima tarefa obrigatória e encerramento chegam na Tarefa G.
 */
export const TIPOS_TAREFA = ["PROXIMA_ACAO", "ACOMPANHAMENTO"] as const;
export type TipoTarefa = (typeof TIPOS_TAREFA)[number];

export const ESTADOS_TAREFA = ["ABERTA", "CONCLUIDA", "CANCELADA"] as const;
export type EstadoTarefa = (typeof ESTADOS_TAREFA)[number];

export interface Tarefa {
  id: Id;
  leadId: Id;
  tipo: TipoTarefa;
  /** Texto do sistema ou da equipe; nunca dado pessoal do lead. */
  descricao: string;
  vencimento: Date;
  estado: EstadoTarefa;
  prazoEstouradoEm: Date | null;
  encerradaEm: Date | null;
  criadoEm: Date;
  atualizadoEm: Date;
}

/** Descrição da tarefa criada quando a exclusão de uma etapa reabre um lead encerrado (T1.6). */
export const DESCRICAO_RETOMADA = "Retomar o atendimento (etapa excluída)";

/** Descrição da tarefa inicial criada pela distribuição. */
export const DESCRICAO_PRIMEIRO_CONTATO = "Fazer o primeiro contato";

export function novaTarefa(
  dados: { leadId: Id; tipo: TipoTarefa; descricao: string; vencimento: Date },
  relogio: Relogio,
): Tarefa {
  const agora = relogio.agora();
  return {
    id: novoId(),
    leadId: dados.leadId,
    tipo: dados.tipo,
    descricao: dados.descricao,
    vencimento: dados.vencimento,
    estado: "ABERTA",
    prazoEstouradoEm: null,
    encerradaEm: null,
    criadoEm: agora,
    atualizadoEm: agora,
  };
}

/** A tarefa venceu e o alerta ainda não saiu? */
export function prazoEstourou(t: Tarefa, instante: Date): boolean {
  return t.estado === "ABERTA" && t.prazoEstouradoEm === null && t.vencimento.getTime() <= instante.getTime();
}

export function marcarPrazoEstourado(t: Tarefa, instante: Date, relogio: Relogio): Tarefa {
  return { ...t, prazoEstouradoEm: instante, atualizadoEm: relogio.agora() };
}

/** Encerra sem concluir (ex.: a redistribuição automática troca a tarefa vencida por uma nova). */
export function cancelarTarefa(t: Tarefa, relogio: Relogio): Tarefa {
  const agora = relogio.agora();
  return { ...t, estado: "CANCELADA", encerradaEm: agora, atualizadoEm: agora };
}
