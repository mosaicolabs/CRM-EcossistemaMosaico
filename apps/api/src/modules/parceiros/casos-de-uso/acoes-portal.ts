import type { Id, Resultado, Transacao, UnidadeDeTrabalho } from "@mosaico-crm/kernel";
import { PoliticaPortal, type SessaoDoPortal } from "../dominio/politica.js";

/**
 * Ações do portal do parceiro (plano 006, Tarefa C): mover a etapa e registrar a venda. Cada ação
 * roda numa única transação, com a política do nível antes de tudo. A conta vem da sessão; o
 * movimento e a venda são sempre da conta da sessão. Quem age é a conta do portal.
 *
 * Só fala com o `atendimento` pela forma estrutural abaixo (a composição liga o `Etapas` real):
 * o caso de uso do parceiro não importa tipos do atendimento.
 */

/** Sessão do portal já lida do banco do CRM (conta, nível e conta do portal que age). */
export type SessaoAgente = SessaoDoPortal & { contaPortalId: Id };

/** Quem move pelo portal: a conta da sessão e a conta do portal (quem age é a conta). */
export interface AtorDoPortal {
  contaId: Id;
  contaPortalId: Id;
}

/** O que o portal vê do movimento: o lead, a etapa de destino e o estado (ABERTO, GANHO, PERDIDO). */
export interface MovimentoDoLeadPortal {
  lead: { id: Id };
  etapa: { id: Id; categoriaBase: string };
  estado: string;
}

/** Movimento de etapa feito pelo parceiro, no atendimento (`Etapas.moverPeloParceiro`). */
export interface EtapasDoPortal {
  moverPeloParceiro(
    leadId: Id,
    etapaId: Id,
    ator: AtorDoPortal,
    opcoes: { motivoPerda?: string; valorCentavos?: unknown; requestId: string; exigirGanho?: boolean; tx?: Transacao },
  ): Promise<Resultado<MovimentoDoLeadPortal>>;
}

/** Venda registrada pelo portal: a própria conta do portal é quem registra (`CONTA_PORTAL`). */
export interface RegistrarVendaDoPortal {
  executar(
    tx: Transacao,
    dados: {
      origem: "PORTAL";
      leadId: Id;
      contaId: Id;
      valorCentavos: unknown;
      registradaPor: { tipo: "CONTA_PORTAL"; id: Id };
      requestId: string;
    },
  ): Promise<Resultado<{ id: Id; valorCentavos: number }>>;
}

export interface DependenciasPortal {
  uow: UnidadeDeTrabalho;
  etapas: EtapasDoPortal;
  registrarVenda: RegistrarVendaDoPortal;
}

export interface PedidoMoverEtapa {
  requestId: string;
  /** Obrigatório se a etapa for PERDIDO (texto livre: só vai para o movimento). */
  motivoPerda?: string;
  /** Obrigatório se a etapa for GANHO: a venda nasce com este valor, na mesma transação. */
  valorCentavos?: unknown;
}

export interface PedidoRegistrarVenda {
  etapaGanhoId: Id;
  valorCentavos: unknown;
  requestId: string;
}

/** Resultado de `registrarVenda`: a etapa de ganho e a venda criada (id e valor em centavos). */
export interface VendaRegistradaPeloPortal {
  movimento: MovimentoDoLeadPortal;
  venda: { id: Id; valorCentavos: number };
}

export class Portal {
  constructor(private readonly deps: DependenciasPortal) {}

  /**
   * Move o lead entregue da conta para outra etapa aberta ou de encerramento. Ir para GANHO exige
   * valor e registra a venda no mesmo movimento (sem valor, nada muda).
   */
  async moverEtapa(sessao: SessaoAgente, leadId: Id, etapaId: Id, pedido: PedidoMoverEtapa): Promise<Resultado<MovimentoDoLeadPortal>> {
    const permitido = PoliticaPortal.permitir(sessao, "mover_etapa");
    if (!permitido.ok) return permitido;
    const r = await this.deps.uow.executar((tx) =>
      this.moverComVenda(tx, sessao, leadId, etapaId, {
        motivoPerda: pedido.motivoPerda,
        valorCentavos: pedido.valorCentavos,
        requestId: pedido.requestId,
        exigirGanho: false,
      }),
    );
    if (!r.ok) return r;
    return { ok: true, valor: r.valor.movimento };
  }

  /** Registra a venda: move o lead para a etapa de ganho e cria a venda ativa, na mesma transação. */
  async registrarVenda(sessao: SessaoAgente, leadId: Id, pedido: PedidoRegistrarVenda): Promise<Resultado<VendaRegistradaPeloPortal>> {
    const permitido = PoliticaPortal.permitir(sessao, "registrar_venda");
    if (!permitido.ok) return permitido;
    const r = await this.deps.uow.executar((tx) =>
      this.moverComVenda(tx, sessao, leadId, pedido.etapaGanhoId, {
        valorCentavos: pedido.valorCentavos,
        requestId: pedido.requestId,
        exigirGanho: true,
      }),
    );
    if (!r.ok) return r;
    // Com `exigirGanho`, a etapa é de ganho e a venda sempre existe quando o movimento deu certo.
    if (r.valor.venda === null) throw new Error("registrarVenda sem venda: a etapa de ganho exige a venda");
    return { ok: true, valor: { movimento: r.valor.movimento, venda: r.valor.venda } };
  }

  /**
   * Movimento do parceiro e, se a etapa for GANHO, a venda. Qualquer falha devolve o resultado sem
   * gravar nada (a unidade de trabalho desfaz tudo).
   */
  private async moverComVenda(
    tx: Transacao,
    sessao: SessaoAgente,
    leadId: Id,
    etapaId: Id,
    opcoes: { motivoPerda?: string; valorCentavos?: unknown; requestId: string; exigirGanho: boolean },
  ): Promise<Resultado<{ movimento: MovimentoDoLeadPortal; venda: { id: Id; valorCentavos: number } | null }>> {
    const ator: AtorDoPortal = { contaId: sessao.contaId, contaPortalId: sessao.contaPortalId };
    const movido = await this.deps.etapas.moverPeloParceiro(leadId, etapaId, ator, {
      motivoPerda: opcoes.motivoPerda,
      valorCentavos: opcoes.valorCentavos,
      requestId: opcoes.requestId,
      exigirGanho: opcoes.exigirGanho,
      tx,
    });
    if (!movido.ok) return movido;
    if (movido.valor.etapa.categoriaBase !== "GANHO") return { ok: true, valor: { movimento: movido.valor, venda: null } };
    const venda = await this.deps.registrarVenda.executar(tx, {
      origem: "PORTAL",
      leadId,
      contaId: sessao.contaId,
      valorCentavos: opcoes.valorCentavos,
      registradaPor: { tipo: "CONTA_PORTAL", id: sessao.contaPortalId },
      requestId: opcoes.requestId,
    });
    if (!venda.ok) return venda;
    return { ok: true, valor: { movimento: movido.valor, venda: { id: venda.valor.id, valorCentavos: venda.valor.valorCentavos } } };
  }
}
