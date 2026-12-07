import { conflito, falha, type Id, novoId, ok, type Relogio, type Resultado } from "@mosaico-crm/kernel";
import { ETAPA_ALTERADA, type DadosEtapaAlterada } from "./eventos.js";
import { etapaInicial, type CategoriaBase, type Etapa, type Funil } from "./funil.js";
import type { Jornada } from "./tipos.js";

/**
 * Base comum de atendimento do lead (T1.3, esqueleto). Cada jornada tem a sua tabela
 * (`lead_afiliado`, `lead_empresa`, `lead_comprador`) ligada a esta base; os campos de cada
 * jornada chegam na Tarefa F, e responsável e tarefas nas Tarefas E e G. Nenhum dado pessoal aqui.
 *
 * O estado (aberto, ganho, perdido) não é coluna: deriva da `categoriaBase` da etapa atual.
 */
export interface Lead {
  id: Id;
  jornada: Jornada;
  contaId: Id;
  ofertaId: Id;
  campanhaId: Id | null;
  nichoId: Id | null;
  funilId: Id;
  etapaId: Id;
  responsavelId: Id | null;
  /** Fila de origem (a da chave de formulário). `null` só em leads de teste sem fila. */
  filaId: Id | null;
  /** O lead está na `FilaReserva` (ninguém da fila de origem pôde recebê-lo na distribuição). */
  naReserva: boolean;
  /** Preenchido só quando a etapa atual é PERDIDO. Texto livre: nunca vai para log, evento ou auditoria. */
  motivoPerda: string | null;
  /** Entrega ao parceiro (plano 006, Tarefa C): `entregueEm` e `entreguePorId` andam juntos. */
  entregueEm: Date | null;
  entreguePorId: Id | null;
  criadoEm: Date;
  atualizadoEm: Date;
}

export const ESTADOS_LEAD = ["ABERTO", "GANHO", "PERDIDO"] as const;
export type EstadoLead = (typeof ESTADOS_LEAD)[number];

export const LIMITE_MOTIVO_PERDA = 500;

export function estadoPorCategoria(categoria: CategoriaBase): EstadoLead {
  if (categoria === "GANHO") return "GANHO";
  if (categoria === "PERDIDO") return "PERDIDO";
  return "ABERTO";
}

/** Lead novo na etapa de entrada (a primeira `NOVO`) do funil escolhido por `Funis.funilDe`. */
export function novoLead(
  dados: {
    jornada: Jornada;
    contaId: Id;
    ofertaId: Id;
    campanhaId?: Id | null;
    nichoId?: Id | null;
    responsavelId?: Id | null;
    filaId?: Id | null;
  },
  funil: Funil,
  relogio: Relogio,
): Resultado<Lead> {
  const entrada = etapaInicial(funil);
  if (!entrada) return conflito("FUNIL_SEM_ETAPA_NOVO", "O funil não tem etapa da categoria NOVO.");
  const agora = relogio.agora();
  return ok({
    id: novoId(),
    jornada: dados.jornada,
    contaId: dados.contaId,
    ofertaId: dados.ofertaId,
    campanhaId: dados.campanhaId ?? null,
    nichoId: dados.nichoId ?? null,
    funilId: funil.id,
    etapaId: entrada.id,
    responsavelId: dados.responsavelId ?? null,
    filaId: dados.filaId ?? null,
    naReserva: false,
    motivoPerda: null,
    entregueEm: null,
    entreguePorId: null,
    criadoEm: agora,
    atualizadoEm: agora,
  });
}

/** Valida o motivo de perda (obrigatório só para etapa PERDIDO). */
export function validarMotivoPerda(motivo: string | undefined): Resultado<string> {
  const limpo = typeof motivo === "string" ? motivo.trim() : "";
  if (limpo.length === 0) return falha("VALIDACAO", "Informe o motivo da perda.", { campo: "motivo" });
  if (limpo.length > LIMITE_MOTIVO_PERDA) return falha("VALIDACAO", "Motivo longo demais.", { campo: "motivo" });
  return ok(limpo);
}

/**
 * Move o lead para outra etapa DO MESMO funil. Perder (etapa PERDIDO) exige motivo. Devolve o lead
 * novo e os dados do evento `EtapaAlterada` (só ids e categorias).
 */
export function moverLead(
  lead: Lead,
  atual: Etapa,
  destino: Etapa,
  motivo: string | undefined,
  relogio: Relogio,
): Resultado<{ lead: Lead; tipoEvento: typeof ETAPA_ALTERADA; dadosEvento: DadosEtapaAlterada }> {
  if (destino.funilId !== lead.funilId) {
    return falha("NAO_ENCONTRADO", "Etapa não encontrada no funil do lead.", { campo: "etapaId" });
  }
  if (destino.id === lead.etapaId) return conflito("LEAD_JA_NA_ETAPA", "O lead já está nesta etapa.", { campo: "etapaId" });
  let motivoPerda: string | null = null;
  if (destino.categoriaBase === "PERDIDO") {
    const m = validarMotivoPerda(motivo);
    if (!m.ok) return m;
    motivoPerda = m.valor;
  }
  const novo: Lead = { ...lead, etapaId: destino.id, motivoPerda, atualizadoEm: relogio.agora() };
  return ok({
    lead: novo,
    tipoEvento: ETAPA_ALTERADA,
    dadosEvento: {
      leadId: lead.id,
      jornada: lead.jornada,
      contaId: lead.contaId,
      funilId: lead.funilId,
      etapaAnteriorId: atual.id,
      categoriaAnterior: atual.categoriaBase,
      etapaId: destino.id,
      categoria: destino.categoriaBase,
    },
  });
}
