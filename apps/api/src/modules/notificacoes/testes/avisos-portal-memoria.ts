import type { Id } from "@mosaico-crm/kernel";
import type { AvisoPortal } from "../dominio/aviso-portal.js";
import type { NivelAviso } from "../dominio/corte-por-nivel.js";
import type { ChaveModeloAviso, ModeloMensagem } from "../dominio/modelo-mensagem.js";
import type {
  ContaPortalAtiva,
  ContasPortalAtivas,
  EstadoEnvio,
  PaginaDeAvisosPortal,
  RegistroAvisosParceiro,
  RepositorioAvisosPortal,
  RepositorioEnvios,
  RepositorioModelos,
} from "../casos-de-uso/portas-parceiro.js";

/** Avisos no portal em memória, com a mesma unicidade (evento, conta de portal) do banco. */
export class RepositorioAvisosPortalEmMemoria implements RepositorioAvisosPortal {
  readonly avisos: AvisoPortal[] = [];

  async gravar(novos: readonly AvisoPortal[]): Promise<void> {
    for (const a of novos) {
      if (!this.avisos.some((x) => x.eventoId === a.eventoId && x.contaPortalId === a.contaPortalId)) this.avisos.push({ ...a });
    }
  }

  async listar(contaPortalId: Id, o: { limite: number; deslocamento: number; soNaoLidos: boolean }): Promise<PaginaDeAvisosPortal> {
    const meus = this.avisos.filter((a) => a.contaPortalId === contaPortalId);
    const filtrados = meus
      .filter((a) => !o.soNaoLidos || a.lidoEm === null)
      .sort((a, b) => b.criadoEm.getTime() - a.criadoEm.getTime() || (a.id < b.id ? 1 : -1));
    return {
      itens: filtrados.slice(o.deslocamento, o.deslocamento + o.limite).map((a) => ({ ...a })),
      total: filtrados.length,
      naoLidos: meus.filter((a) => a.lidoEm === null).length,
    };
  }

  async marcarLido(contaPortalId: Id, avisoId: Id, instante: Date): Promise<AvisoPortal | null> {
    const a = this.avisos.find((x) => x.id === avisoId && x.contaPortalId === contaPortalId);
    if (!a) return null;
    if (a.lidoEm === null) a.lidoEm = instante;
    return { ...a };
  }
}

/** Modelos em memória: a versão de maior número vale, como no banco. */
export class RepositorioModelosEmMemoria implements RepositorioModelos {
  readonly modelos: ModeloMensagem[] = [];

  async ultimo(chave: ChaveModeloAviso, canal: "EMAIL", nivel: NivelAviso | null): Promise<ModeloMensagem | null> {
    const doTipo = this.modelos.filter((m) => m.chave === chave && m.canal === canal && m.nivel === nivel);
    if (doTipo.length === 0) return null;
    return { ...doTipo.reduce((a, b) => (b.versao > a.versao ? b : a)) };
  }

  async inserir(modelo: ModeloMensagem): Promise<void> {
    this.modelos.push({ ...modelo });
  }
}

interface EnvioMemoria {
  eventoId: Id;
  contaPortalId: Id;
  modeloId: Id;
  estado: EstadoEnvio;
}

/** Envios em memória, com a chave (evento, conta de portal) do banco. */
export class RepositorioEnviosEmMemoria implements RepositorioEnvios {
  private readonly lista: EnvioMemoria[] = [];

  async estado(eventoId: Id, contaPortalId: Id): Promise<EstadoEnvio | null> {
    return this.lista.find((e) => e.eventoId === eventoId && e.contaPortalId === contaPortalId)?.estado ?? null;
  }

  async registrarPendente(eventoId: Id, contaPortalId: Id, modeloId: Id): Promise<void> {
    if (this.lista.some((e) => e.eventoId === eventoId && e.contaPortalId === contaPortalId)) return;
    this.lista.push({ eventoId, contaPortalId, modeloId, estado: "PENDENTE" });
  }

  async marcarEnviado(eventoId: Id, contaPortalId: Id): Promise<void> {
    const e = this.lista.find((x) => x.eventoId === eventoId && x.contaPortalId === contaPortalId);
    if (e && e.estado === "PENDENTE") e.estado = "ENVIADO";
  }

  async marcarRecusado(eventoId: Id, contaPortalId: Id): Promise<void> {
    const e = this.lista.find((x) => x.eventoId === eventoId && x.contaPortalId === contaPortalId);
    if (e && e.estado === "PENDENTE") e.estado = "RECUSADO";
  }

  todos(): readonly EnvioMemoria[] {
    return this.lista;
  }
}

/** Contas de portal ATIVAS por conta do catálogo (o que o `ContasPortalAtivasPorAcesso` devolve). */
export class ContasPortalAtivasEmMemoria implements ContasPortalAtivas {
  private readonly contas = new Map<Id, ContaPortalAtiva>();

  cadastrar(contaId: Id, conta: ContaPortalAtiva): void {
    this.contas.set(contaId, conta);
  }

  async daConta(contaId: Id): Promise<ContaPortalAtiva | null> {
    return this.contas.get(contaId) ?? null;
  }
}

/** Registro do log em memória, para conferir que nada sensível saiu. */
export class RegistroEmMemoria implements RegistroAvisosParceiro {
  readonly registros: { nivel: "info" | "warn"; dados: Record<string, unknown>; mensagem: string }[] = [];

  info(dados: Record<string, unknown>, mensagem: string): void {
    this.registros.push({ nivel: "info", dados, mensagem });
  }

  warn(dados: Record<string, unknown>, mensagem: string): void {
    this.registros.push({ nivel: "warn", dados, mensagem });
  }
}
