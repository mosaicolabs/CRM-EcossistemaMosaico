import type { Id } from "@mosaico-crm/kernel";
import type { AvisoPortal } from "../dominio/aviso-portal.js";
import type { NivelAviso } from "../dominio/corte-por-nivel.js";
import type { ChaveModeloAviso, ModeloMensagem } from "../dominio/modelo-mensagem.js";

export interface PaginaDeAvisosPortal {
  itens: AvisoPortal[];
  total: number;
  naoLidos: number;
}

/** Avisos no portal (schema `notificacoes`, tabela `aviso_portal`). Toda leitura é da conta de portal. */
export interface RepositorioAvisosPortal {
  /** Grava os avisos; o par (evento, conta de portal) é único, então repetir a entrega não duplica. */
  gravar(avisos: readonly AvisoPortal[]): Promise<void>;
  listar(
    contaPortalId: Id,
    opcoes: { limite: number; deslocamento: number; soNaoLidos: boolean },
  ): Promise<PaginaDeAvisosPortal>;
  /** Marca como lido SÓ se o aviso é da conta; `null` se não é dela ou não existe. */
  marcarLido(contaPortalId: Id, avisoId: Id, instante: Date): Promise<AvisoPortal | null>;
}

/** Modelos de e-mail versionados (`notificacoes.modelo_mensagem`). */
export interface RepositorioModelos {
  /** A versão de maior número da chave, no canal e no nível informados (`null`: todos os níveis). */
  ultimo(chave: ChaveModeloAviso, canal: "EMAIL", nivel: NivelAviso | null): Promise<ModeloMensagem | null>;
  inserir(modelo: ModeloMensagem): Promise<void>;
}

/** PENDENTE: em tentativa. ENVIADO: entregue ao provedor. RECUSADO: estado final, sem reenvio. */
export type EstadoEnvio = "PENDENTE" | "ENVIADO" | "RECUSADO";

/** Envios de e-mail (`notificacoes.envio_email`): o par (evento, conta de portal) é a chave de idempotência. */
export interface RepositorioEnvios {
  estado(eventoId: Id, contaPortalId: Id): Promise<EstadoEnvio | null>;
  /** Registra o envio como PENDENTE. Se já existe, não muda nada. */
  registrarPendente(eventoId: Id, contaPortalId: Id, modeloId: Id, instante: Date): Promise<void>;
  marcarEnviado(eventoId: Id, contaPortalId: Id, instante: Date): Promise<void>;
  /** Modelo sem revisão da marca ou com pendência: estado final, o outbox não relança. */
  marcarRecusado(eventoId: Id, contaPortalId: Id, instante: Date): Promise<void>;
}

/**
 * Porta de e-mail (D15). `enviar` lança em falha; o outbox tenta de novo. Os adaptadores recebem
 * o destinatário e o corpo, mas NUNCA os levam a log: só `ids` e a chave do modelo saem do adaptador.
 */
export interface MensagemEmail {
  para: string;
  assunto: string;
  texto: string;
  html: string;
  /** Chave de idempotência do provedor (`Idempotency-Key`): evento e conta de portal. */
  idempotencia: string;
  modelo: { chave: ChaveModeloAviso; versao: number; revisadoPelaMarcaEm: Date | null };
  ids: { eventoId: Id; contaPortalId: Id };
}

/** Códigos estáveis do envio. A mensagem do erro é só o código: nunca destinatário, assunto ou corpo. */
export type CodigoErroEmail = "MODELO_NAO_REVISADO" | "ENVIO_RECUSADO" | "TEMPO_ESGOTADO" | "FALHA_DE_REDE";

export class ErroDeEmail extends Error {
  constructor(
    readonly codigo: CodigoErroEmail,
    readonly status?: number,
  ) {
    super(codigo);
    this.name = "ErroDeEmail";
  }
}

export interface EnvioDeEmail {
  enviar(mensagem: MensagemEmail): Promise<void>;
}

/** Conta de portal ATIVA, com o nível atual do catálogo. Nenhum dado pessoal além do e-mail de entrega. */
export interface ContaPortalAtiva {
  contaPortalId: Id;
  email: string;
  nivel: NivelAviso;
}

/** Quem recebe avisos: só contas de portal ATIVAS de contas PARCEIRO com nível definido. */
export interface ContasPortalAtivas {
  daConta(contaId: Id): Promise<ContaPortalAtiva | null>;
}

/** Log sem dado pessoal: só ids, códigos e chaves. Compatível com o pino. */
export interface RegistroAvisosParceiro {
  info(dados: Record<string, unknown>, mensagem: string): void;
  warn(dados: Record<string, unknown>, mensagem: string): void;
}

