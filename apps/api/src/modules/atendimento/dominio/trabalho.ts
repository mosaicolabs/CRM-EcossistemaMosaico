import { falha, novoId, ok, type Id, type Relogio, type Resultado } from "@mosaico-crm/kernel";
import type { DataLocal, Fuso } from "./horario.js";
import type { TipoHistorico } from "./entrada.js";
import { TIPOS_TAREFA, type Tarefa, type TipoTarefa } from "./tarefa.js";

/**
 * Trabalho no lead (T1.6): movimentos e notas da linha do tempo, conclusão de tarefa com a
 * próxima obrigatória e o "hoje" no fuso da operação.
 */

export const TIPOS_MOVIMENTO = ["ATRIBUICAO", "REDISTRIBUICAO", "ETAPA"] as const;
export type TipoMovimento = (typeof TIPOS_MOVIMENTO)[number];

/** Movimento do lead para a linha do tempo. Só ids e enums: nenhum dado pessoal. */
export interface MovimentoLead {
  id: Id;
  leadId: Id;
  tipo: TipoMovimento;
  ocorridoEm: Date;
  /** Quem agiu; `null` = o sistema (distribuição, prazos). */
  atorId: Id | null;
  responsavelId: Id | null;
  responsavelAnteriorId: Id | null;
  filaId: Id | null;
  naReserva: boolean | null;
  /** Motivo da atribuição/redistribuição (enum). Nunca o motivo da perda. */
  motivo: string | null;
  etapaAnteriorId: Id | null;
  etapaId: Id | null;
  /** Movimento pelo portal (plano 006, Tarefa C): a CONTA do parceiro. `atorId` fica nulo nesse caso. */
  atorContaPortalId: Id | null;
  /** Correção do gestor de etapa: o motivo fica só aqui (nunca em log, evento ou auditoria). */
  correcaoGestor: boolean;
  motivoCorrecao: string | null;
}

export function novoMovimento(
  dados: Partial<Omit<MovimentoLead, "id" | "leadId" | "tipo" | "ocorridoEm">> & { leadId: Id; tipo: TipoMovimento },
  relogio: Relogio,
): MovimentoLead {
  return {
    id: novoId(),
    leadId: dados.leadId,
    tipo: dados.tipo,
    ocorridoEm: relogio.agora(),
    atorId: dados.atorId ?? null,
    responsavelId: dados.responsavelId ?? null,
    responsavelAnteriorId: dados.responsavelAnteriorId ?? null,
    filaId: dados.filaId ?? null,
    naReserva: dados.naReserva ?? null,
    motivo: dados.motivo ?? null,
    etapaAnteriorId: dados.etapaAnteriorId ?? null,
    etapaId: dados.etapaId ?? null,
    atorContaPortalId: dados.atorContaPortalId ?? null,
    correcaoGestor: dados.correcaoGestor ?? false,
    motivoCorrecao: dados.motivoCorrecao ?? null,
  };
}

export const LIMITE_NOTA = 2000;

/** Nota livre da equipe. Pode ter dado pessoal: nunca em log, evento, auditoria ou URL. */
export interface NotaLead {
  id: Id;
  leadId: Id;
  autorId: Id;
  texto: string;
  criadoEm: Date;
}

export function novaNota(dados: { leadId: Id; autorId: Id; texto: string }, relogio: Relogio): Resultado<NotaLead> {
  const texto = dados.texto.trim();
  if (texto.length === 0) return falha("VALIDACAO", "Escreva a nota.", { campo: "texto" });
  if (texto.length > LIMITE_NOTA) return falha("VALIDACAO", "Nota longa demais.", { campo: "texto" });
  return ok({ id: novoId(), leadId: dados.leadId, autorId: dados.autorId, texto, criadoEm: relogio.agora() });
}

export const LIMITE_DESCRICAO_TAREFA = 300;
/** A próxima ação vence em até um ano (evita "empurrar" o lead indefinidamente). */
export const HORIZONTE_PROXIMA_MS = 366 * 24 * 60 * 60 * 1000;

/** A próxima ação exigida ao concluir uma tarefa de lead aberto. */
export interface ProximaAcao {
  descricao: string;
  vencimento: Date;
  tipo?: TipoTarefa;
}

export function validarProxima(p: ProximaAcao, agora: Date): Resultado<Required<ProximaAcao>> {
  const descricao = p.descricao.trim();
  if (descricao.length === 0 || descricao.length > LIMITE_DESCRICAO_TAREFA) {
    return falha("VALIDACAO", "Descreva a próxima ação (até 300 caracteres).", { campo: "proxima.descricao" });
  }
  const venc = p.vencimento.getTime();
  if (Number.isNaN(venc) || venc <= agora.getTime() || venc > agora.getTime() + HORIZONTE_PROXIMA_MS) {
    return falha("VALIDACAO", "O vencimento da próxima ação precisa ser futuro (até um ano).", {
      campo: "proxima.vencimento",
    });
  }
  const tipo = p.tipo ?? "PROXIMA_ACAO";
  if (!(TIPOS_TAREFA as readonly string[]).includes(tipo)) {
    return falha("VALIDACAO", "Tipo de tarefa inválido.", { campo: "proxima.tipo" });
  }
  return ok({ descricao, vencimento: p.vencimento, tipo });
}

export function concluirTarefa(t: Tarefa, relogio: Relogio): Tarefa {
  const agora = relogio.agora();
  return { ...t, estado: "CONCLUIDA", encerradaEm: agora, atualizadoEm: agora };
}

/** Fim do dia local (meia-noite seguinte, exclusiva) do instante, no fuso da operação. */
export function fimDoDiaLocal(fuso: Fuso, instante: Date): Date {
  const { data } = fuso.localDe(instante);
  return fuso.instanteDe(data as DataLocal, 24 * 60);
}

// ---------------------------------------------------------------------------------------------
// Linha do tempo única

export type ItemLinha =
  | { tipo: TipoHistorico; id: Id; em: Date; referenciaId: Id }
  | { tipo: "ATRIBUICAO"; id: Id; em: Date; responsavelId: Id | null; filaId: Id | null; naReserva: boolean }
  | {
      tipo: "REDISTRIBUICAO";
      id: Id;
      em: Date;
      responsavelId: Id | null;
      responsavelAnteriorId: Id | null;
      motivo: string | null;
      atorId: Id | null;
    }
  | {
      tipo: "ETAPA";
      id: Id;
      em: Date;
      etapaAnteriorId: Id | null;
      etapaId: Id | null;
      atorId: Id | null;
      atorContaPortalId: Id | null;
      correcaoGestor: boolean;
    }
  | { tipo: "NOTA"; id: Id; em: Date; autorId: Id; texto: string }
  | { tipo: "TAREFA_CRIADA"; id: Id; em: Date; tipoTarefa: TipoTarefa; descricao: string; vencimento: Date }
  | { tipo: "TAREFA_CONCLUIDA" | "TAREFA_CANCELADA"; id: Id; em: Date };

export type TipoItemLinha = ItemLinha["tipo"];

/** Desempate de itens no mesmo instante: a ordem natural de um atendimento. */
const ORDEM_NO_MESMO_INSTANTE: Record<TipoItemLinha, number> = {
  RECEBIDO: 0,
  REENVIO: 1,
  ATRIBUICAO: 2,
  TAREFA_CONCLUIDA: 3,
  TAREFA_CANCELADA: 4,
  ETAPA: 5,
  REDISTRIBUICAO: 6,
  TAREFA_CRIADA: 7,
  NOTA: 8,
};

/** Monta a linha do tempo única: todas as fontes, do mais antigo para o mais novo. */
export function montarLinha(fontes: {
  historico: ReadonlyArray<{ id: Id; tipo: TipoHistorico; referenciaId: Id; ocorridoEm: Date }>;
  movimentos: readonly MovimentoLead[];
  notas: readonly NotaLead[];
  tarefas: readonly Tarefa[];
}): ItemLinha[] {
  const itens: ItemLinha[] = [];
  for (const h of fontes.historico) itens.push({ tipo: h.tipo, id: h.id, em: h.ocorridoEm, referenciaId: h.referenciaId });
  for (const m of fontes.movimentos) {
    if (m.tipo === "ATRIBUICAO") {
      itens.push({
        tipo: "ATRIBUICAO",
        id: m.id,
        em: m.ocorridoEm,
        responsavelId: m.responsavelId,
        filaId: m.filaId,
        naReserva: m.naReserva ?? false,
      });
    } else if (m.tipo === "REDISTRIBUICAO") {
      itens.push({
        tipo: "REDISTRIBUICAO",
        id: m.id,
        em: m.ocorridoEm,
        responsavelId: m.responsavelId,
        responsavelAnteriorId: m.responsavelAnteriorId,
        motivo: m.motivo,
        atorId: m.atorId,
      });
    } else {
      itens.push({
        tipo: "ETAPA",
        id: m.id,
        em: m.ocorridoEm,
        etapaAnteriorId: m.etapaAnteriorId,
        etapaId: m.etapaId,
        atorId: m.atorId,
        atorContaPortalId: m.atorContaPortalId,
        correcaoGestor: m.correcaoGestor,
      });
    }
  }
  for (const n of fontes.notas) itens.push({ tipo: "NOTA", id: n.id, em: n.criadoEm, autorId: n.autorId, texto: n.texto });
  for (const t of fontes.tarefas) {
    itens.push({
      tipo: "TAREFA_CRIADA",
      id: t.id,
      em: t.criadoEm,
      tipoTarefa: t.tipo,
      descricao: t.descricao,
      vencimento: t.vencimento,
    });
    if (t.estado !== "ABERTA" && t.encerradaEm) {
      itens.push({ tipo: t.estado === "CONCLUIDA" ? "TAREFA_CONCLUIDA" : "TAREFA_CANCELADA", id: t.id, em: t.encerradaEm });
    }
  }
  return itens.sort(
    (a, b) =>
      a.em.getTime() - b.em.getTime() ||
      ORDEM_NO_MESMO_INSTANTE[a.tipo] - ORDEM_NO_MESMO_INSTANTE[b.tipo] ||
      a.id.localeCompare(b.id),
  );
}
