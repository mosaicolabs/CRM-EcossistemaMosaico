import { conflito, criarEvento, falha, ok, type Id, type Resultado, type Transacao } from "@mosaico-crm/kernel";
import {
  bloquearContaPortal,
  criarContaPortal,
  liberarContaPortal,
  mascararEmail,
  vincularContaPortal,
  type ContaPortal,
  type EstadoContaPortal,
  type NivelPortal,
} from "../dominio/conta-portal.js";
import {
  ACOES_AUDITORIA,
  CONTA_PORTAL_BLOQUEADA,
  CONTA_PORTAL_CONVIDADA,
  type DadosContaPortalBloqueada,
  type DadosContaPortalConvidada,
} from "../dominio/eventos.js";
import { normalizarEmail, type Usuario } from "../dominio/usuario.js";
import { exigir } from "./exigir.js";
import { ConflitoDeUnicidade, type DependenciasContasPortal } from "./portas.js";

/** Sessão do portal: sai do banco do CRM a cada requisição. Nada aqui vem do token. */
export interface SessaoPortal {
  contaPortalId: Id;
  contaId: Id;
  nivel: NivelPortal;
}

export interface EntradaObterSessaoPortal {
  idExterno: string;
  /** E-mail que o Clerk do portal marcou como verificado; `null` se não houver. */
  emailVerificado: string | null;
  requestId: string;
}

const negado = () => falha("SEM_PERMISSAO", "Sem permissão para acessar o portal.");

/**
 * Resolve o login do portal para uma sessão. Conta bloqueada ou sem nível atual no catálogo é
 * SEM_PERMISSAO. No primeiro login, a conta CONVIDADA vincula pelo e-mail verificado; qualquer
 * outro e-mail é negado sem vincular nada.
 */
export class ObterSessaoPortal {
  constructor(private readonly deps: DependenciasContasPortal) {}

  async executar(entrada: EntradaObterSessaoPortal): Promise<Resultado<SessaoPortal>> {
    const { uow, contasPortal, auditoria, relogio } = this.deps;

    const existente = await contasPortal.buscarPorIdExterno(entrada.idExterno);
    if (existente) return this.sessaoSePodeEntrar(existente);

    if (entrada.emailVerificado === null) return negado();
    const email = normalizarEmail(entrada.emailVerificado);

    return uow.executar(async (tx) => {
      // Outro pedido do mesmo primeiro login pode ter vinculado enquanto esperávamos.
      const jaVinculada = await contasPortal.buscarPorIdExterno(entrada.idExterno, tx);
      if (jaVinculada) return this.sessaoSePodeEntrar(jaVinculada, tx);

      const convidada = await contasPortal.buscarPorEmail(email, tx);
      if (!convidada || convidada.estado !== "CONVIDADA" || convidada.idExterno !== null) return negado();
      const vinculada = vincularContaPortal(convidada, entrada.idExterno, relogio);
      if (!vinculada.ok) return negado();
      if (!(await contasPortal.vincular(tx, vinculada.valor))) return negado();
      await auditoria.registrar(tx, {
        atorId: vinculada.valor.id,
        acao: ACOES_AUDITORIA.contaPortalVinculada,
        alvoTipo: "ContaPortal",
        alvoId: vinculada.valor.id,
        requestId: entrada.requestId,
      });
      return this.sessaoSePodeEntrar(vinculada.valor, tx);
    });
  }

  /** Só ATIVA entra, e só com conta de PARCEIRO que ainda tem nível no catálogo. */
  private async sessaoSePodeEntrar(conta: ContaPortal, tx?: Transacao): Promise<Resultado<SessaoPortal>> {
    if (conta.estado !== "ATIVA") return negado();
    const contaCatalogo = await this.deps.contas.buscar(conta.contaId, tx);
    if (!contaCatalogo || contaCatalogo.tipo !== "PARCEIRO" || contaCatalogo.nivelPortal === null) return negado();
    return ok({ contaPortalId: conta.id, contaId: conta.contaId, nivel: contaCatalogo.nivelPortal });
  }
}

export interface EntradaConvidarContaPortal {
  contaId: Id;
  email: string;
  requestId: string;
}

/**
 * O CEO convida a empresa: cria a conta CONVIDADA e registra o evento. O convite no Clerk do portal
 * sai pelo outbox, depois do commit.
 */
export class ConvidarContaPortal {
  constructor(private readonly deps: DependenciasContasPortal) {}

  async executar(ator: Usuario, entrada: EntradaConvidarContaPortal): Promise<Resultado<ContaPortal>> {
    const { uow, contasPortal, contas, auditoria, outbox, relogio } = this.deps;
    const permitido = exigir(ator, "portal.gerenciar");
    if (!permitido.ok) return permitido;
    const nova = criarContaPortal({ contaId: entrada.contaId, email: entrada.email }, relogio);
    if (!nova.ok) return nova;

    return uow.executar(async (tx) => {
      const conta = await contas.buscar(entrada.contaId, tx);
      if (!conta) return falha("NAO_ENCONTRADO", "Conta não encontrada.");
      if (conta.tipo !== "PARCEIRO") return falha("VALIDACAO", "Só conta de parceiro tem portal.", { campo: "contaId" });
      if (conta.nivelPortal === null) {
        return conflito("CONTA_SEM_NIVEL_PORTAL", "Defina o nível do portal desta conta antes de convidar.");
      }
      const jaExiste = () => conflito("CONTA_PORTAL_JA_EXISTE", "Já existe acesso ao portal para esta empresa ou este e-mail.");
      if (await contasPortal.buscarPorContaId(entrada.contaId, tx)) return jaExiste();
      if (await contasPortal.buscarPorEmail(nova.valor.email, tx)) return jaExiste();
      try {
        await contasPortal.salvar(tx, nova.valor);
      } catch (erro) {
        // Convite concorrente: o índice único decide, e o perdedor recebe o mesmo CONFLITO.
        if (erro instanceof ConflitoDeUnicidade) return jaExiste();
        throw erro;
      }
      await auditoria.registrar(tx, {
        atorId: ator.id,
        acao: ACOES_AUDITORIA.contaPortalConvidada,
        alvoTipo: "ContaPortal",
        alvoId: nova.valor.id,
        requestId: entrada.requestId,
      });
      const dados: DadosContaPortalConvidada = { contaPortalId: nova.valor.id };
      await outbox.registrar(tx, criarEvento(CONTA_PORTAL_CONVIDADA, dados, relogio));
      return ok(nova.valor);
    });
  }
}

export interface AdminContaPortal {
  ator: Usuario;
  requestId: string;
}

/** Bloqueia a conta (o CEO). Repetir é idempotente: não grava nem emite evento de novo. */
export class BloquearContaPortal {
  constructor(private readonly deps: DependenciasContasPortal) {}

  async executar(contaId: Id, admin: AdminContaPortal): Promise<Resultado<ContaPortal>> {
    const { uow, contasPortal, auditoria, outbox, relogio } = this.deps;
    const permitido = exigir(admin.ator, "portal.gerenciar");
    if (!permitido.ok) return permitido;

    return uow.executar(async (tx) => {
      const atual = await contasPortal.buscarPorContaId(contaId, tx);
      if (!atual) return falha("NAO_ENCONTRADO", "Conta de portal não encontrada.");
      if (atual.estado === "BLOQUEADA") return ok(atual);
      const bloqueada = bloquearContaPortal(atual, relogio);
      await contasPortal.salvar(tx, bloqueada);
      await auditoria.registrar(tx, {
        atorId: admin.ator.id,
        acao: ACOES_AUDITORIA.contaPortalBloqueada,
        alvoTipo: "ContaPortal",
        alvoId: bloqueada.id,
        requestId: admin.requestId,
      });
      const dados: DadosContaPortalBloqueada = { contaPortalId: bloqueada.id };
      await outbox.registrar(tx, criarEvento(CONTA_PORTAL_BLOQUEADA, dados, relogio));
      return ok(bloqueada);
    });
  }
}

/** Libera a conta bloqueada (o CEO). Fora de BLOQUEADA não muda nada. Sem vínculo, reenvia o convite. */
export class LiberarContaPortal {
  constructor(private readonly deps: DependenciasContasPortal) {}

  async executar(contaId: Id, admin: AdminContaPortal): Promise<Resultado<ContaPortal>> {
    const { uow, contasPortal, auditoria, outbox, relogio } = this.deps;
    const permitido = exigir(admin.ator, "portal.gerenciar");
    if (!permitido.ok) return permitido;

    return uow.executar(async (tx) => {
      const atual = await contasPortal.buscarPorContaId(contaId, tx);
      if (!atual) return falha("NAO_ENCONTRADO", "Conta de portal não encontrada.");
      if (atual.estado !== "BLOQUEADA") return ok(atual);
      const liberada = liberarContaPortal(atual, relogio);
      await contasPortal.salvar(tx, liberada);
      await auditoria.registrar(tx, {
        atorId: admin.ator.id,
        acao: ACOES_AUDITORIA.contaPortalLiberada,
        alvoTipo: "ContaPortal",
        alvoId: liberada.id,
        requestId: admin.requestId,
      });
      // Sem vínculo (volta a CONVIDADA), o convite não foi entregue ao provedor: sai de novo pelo outbox.
      if (liberada.estado === "CONVIDADA") {
        const dados: DadosContaPortalConvidada = { contaPortalId: liberada.id };
        await outbox.registrar(tx, criarEvento(CONTA_PORTAL_CONVIDADA, dados, relogio));
      }
      return ok(liberada);
    });
  }
}

/** Visão do CEO: sem e-mail inteiro, só o mascarado. */
export interface ItemContaPortal {
  contaId: Id;
  estado: EstadoContaPortal;
  emailMascarado: string;
}

export class ListarContasPortal {
  constructor(private readonly deps: DependenciasContasPortal) {}

  async executar(ator: Usuario): Promise<Resultado<ItemContaPortal[]>> {
    const permitido = exigir(ator, "portal.gerenciar");
    if (!permitido.ok) return permitido;
    const contas = await this.deps.contasPortal.listar();
    return ok(contas.map((c) => ({ contaId: c.contaId, estado: c.estado, emailMascarado: mascararEmail(c.email) })));
  }
}
