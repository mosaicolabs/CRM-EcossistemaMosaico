import { ehId, type EventoDeDominio, type Id, type ManipuladorDeEvento } from "@mosaico-crm/kernel";
import { USUARIO_DESATIVADO } from "../../acesso/index.js";
import { AFILIADO_APROVADO } from "../../afiliados/index.js";
import { LEAD_ATRIBUIDO, LEAD_ENTREGUE, LEAD_NA_RESERVA, PRAZO_ESTOURADO } from "../../atendimento/index.js";
import { LEAD_RECEBIDO } from "../../captacao/index.js";
import type { AvisosDeEventos } from "../casos-de-uso/avisos-de-eventos.js";
import type { AvisosAoParceiro } from "../casos-de-uso/avisos-ao-parceiro.js";

type Dados = Record<string, unknown>;

const dadosDe = (evento: EventoDeDominio): Dados | null =>
  typeof evento.dados === "object" && evento.dados !== null && !Array.isArray(evento.dados) ? (evento.dados as Dados) : null;

const idOuNulo = (v: unknown): Id | null | undefined => (v === null ? null : ehId(v) ? v : undefined);
const listaDeIds = (v: unknown): Id[] | null => (Array.isArray(v) && v.every((x) => ehId(x)) ? (v as Id[]) : null);

/**
 * Manipuladores do outbox do módulo `notificacoes` (T1.8). Rodam no worker, cada evento à parte
 * e DEPOIS da transação que o gerou: uma falha aqui nunca desfaz nem trava o lead (o outbox só
 * tenta de novo). Dados fora do formato (só ids e enums esperados) são ignorados.
 */
export function criarManipuladoresNotificacoes(avisos: AvisosDeEventos): Record<string, ManipuladorDeEvento> {
  return {
    [LEAD_ATRIBUIDO]: async (evento) => {
      const d = dadosDe(evento);
      if (!d || !ehId(evento.id) || !ehId(d["leadId"]) || !ehId(d["responsavelId"])) return;
      await avisos.leadAtribuido(evento.id, { leadId: d["leadId"], responsavelId: d["responsavelId"] });
    },
    [PRAZO_ESTOURADO]: async (evento) => {
      const d = dadosDe(evento);
      if (!d || !ehId(evento.id) || !ehId(d["leadId"])) return;
      const responsavelId = idOuNulo(d["responsavelId"]);
      const gestorIds = listaDeIds(d["gestorIds"]);
      if (responsavelId === undefined || gestorIds === null) return;
      await avisos.prazoEstourado(evento.id, { leadId: d["leadId"], responsavelId, gestorIds });
    },
    [LEAD_NA_RESERVA]: async (evento) => {
      const d = dadosDe(evento);
      if (!d || !ehId(evento.id) || !ehId(d["leadId"])) return;
      const responsavelId = idOuNulo(d["responsavelId"]);
      const gestorIds = listaDeIds(d["gestorIds"]);
      if (responsavelId === undefined || gestorIds === null) return;
      await avisos.leadNaReserva(evento.id, { leadId: d["leadId"], responsavelId, gestorIds });
    },
    [LEAD_RECEBIDO]: async (evento) => {
      const d = dadosDe(evento);
      if (!d || !ehId(evento.id) || !ehId(d["leadId"]) || typeof d["novoLead"] !== "boolean") return;
      await avisos.leadRecebido(evento.id, { leadId: d["leadId"], novoLead: d["novoLead"] });
    },
    [AFILIADO_APROVADO]: async (evento) => {
      const d = dadosDe(evento);
      if (!d || !ehId(evento.id) || !ehId(d["leadId"]) || !ehId(d["avaliacaoId"]) || listaDeIds(d["contaIds"]) === null) return;
      await avisos.afiliadoAprovado(evento.id, { leadId: d["leadId"] });
    },
    [USUARIO_DESATIVADO]: async (evento) => {
      const d = dadosDe(evento);
      if (!d || !ehId(d["usuarioId"])) return;
      await avisos.usuarioDesativado({ usuarioId: d["usuarioId"] });
    },
  };
}

/**
 * Manipuladores dos avisos ao parceiro (plano 006, Tarefa D). Só `LeadRecebido` de comprador
 * parceiro NOVO vira "lead novo"; reenvio de lead existente não avisa o parceiro. `LeadEntregue`
 * avisa a conta. Cada entrega é idempotente: uma falha de e-mail lança e o outbox repete.
 */
export function criarManipuladoresAvisosParceiro(avisos: AvisosAoParceiro): Record<string, ManipuladorDeEvento> {
  return {
    [LEAD_RECEBIDO]: async (evento) => {
      const d = dadosDe(evento);
      if (!d || !ehId(evento.id) || !ehId(d["leadId"]) || !ehId(d["contaId"])) return;
      if (d["jornada"] !== "COMPRADOR_PARCEIRO" || d["novoLead"] !== true) return;
      await avisos.enviar({ eventoId: evento.id, contaId: d["contaId"], chave: "LEAD_NOVO", leadId: d["leadId"] }, ["PORTAL", "EMAIL"]);
    },
    [LEAD_ENTREGUE]: async (evento) => {
      const d = dadosDe(evento);
      if (!d || !ehId(evento.id) || !ehId(d["leadId"]) || !ehId(d["contaId"])) return;
      await avisos.enviar({ eventoId: evento.id, contaId: d["contaId"], chave: "LEAD_ENTREGUE", leadId: d["leadId"] }, ["PORTAL", "EMAIL"]);
    },
  };
}
