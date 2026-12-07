import type { Id, Relogio } from "@mosaico-crm/kernel";
import { novoAvisoPortal, type CanalAvisoParceiro } from "../dominio/aviso-portal.js";
import type { NivelAviso } from "../dominio/corte-por-nivel.js";
import { montarAvisoParceiro, type ChaveModeloAviso } from "../dominio/modelo-mensagem.js";
import { codigoDoErro } from "./portas.js";
import { ErroDeEmail } from "./portas-parceiro.js";
import type {
  ContasPortalAtivas,
  EnvioDeEmail,
  RegistroAvisosParceiro,
  RepositorioAvisosPortal,
  RepositorioEnvios,
  RepositorioModelos,
} from "./portas-parceiro.js";

/** Evento do outbox que gera o aviso: só ids e a chave do modelo. */
export interface EventoAvisoParceiro {
  eventoId: Id;
  contaId: Id;
  chave: ChaveModeloAviso;
  leadId: Id;
}

export interface DependenciasAvisosAoParceiro {
  avisosPortal: RepositorioAvisosPortal;
  modelos: RepositorioModelos;
  envios: RepositorioEnvios;
  email: EnvioDeEmail;
  contas: ContasPortalAtivas;
  relogio: Relogio;
  /** Base do portal para os links. Sem ela o e-mail não sai (o aviso no portal segue). */
  urlPortal?: string;
  registro?: RegistroAvisosParceiro;
}

/**
 * Avisos ao parceiro (plano 006, Tarefa D). Só conta de portal ATIVA recebe. Cada canal é
 * idempotente: o aviso no portal é único por (evento, conta de portal), e o e-mail também. Uma
 * falha de e-mail lança, e o outbox repete o evento; o que já foi enviado não sai de novo.
 */
export class AvisosAoParceiro {
  constructor(private readonly deps: DependenciasAvisosAoParceiro) {}

  async enviar(evento: EventoAvisoParceiro, canais: readonly CanalAvisoParceiro[]): Promise<void> {
    const conta = await this.deps.contas.daConta(evento.contaId);
    if (!conta) return;
    if (canais.includes("PORTAL")) {
      const aviso = novoAvisoPortal(
        { contaPortalId: conta.contaPortalId, tipo: evento.chave, leadId: evento.leadId, eventoId: evento.eventoId },
        this.deps.relogio,
      );
      await this.deps.avisosPortal.gravar([aviso]);
    }
    if (canais.includes("EMAIL")) await this.enviarEmail(evento, conta.contaPortalId, conta.email, conta.nivel);
  }

  private async enviarEmail(
    evento: EventoAvisoParceiro,
    contaPortalId: Id,
    para: string,
    nivel: NivelAviso,
  ): Promise<void> {
    const { eventoId } = evento;
    const { envios, registro } = this.deps;
    if (!this.deps.urlPortal) {
      registro?.warn({ eventoId, contaPortalId, codigo: "SEM_URL_DO_PORTAL" }, "e-mail ao parceiro não enviado");
      return;
    }
    const estado = await envios.estado(eventoId, contaPortalId);
    if (estado === "ENVIADO" || estado === "RECUSADO") return;

    const modelo = await this.deps.modelos.ultimo(evento.chave, "EMAIL", null);
    if (!modelo) throw new Error("MODELO_AUSENTE");
    const montado = montarAvisoParceiro(modelo, nivel, { leadId: evento.leadId, urlPortal: this.deps.urlPortal });
    const agora = this.deps.relogio.agora();
    await envios.registrarPendente(eventoId, contaPortalId, modelo.id, agora);
    try {
      await this.deps.email.enviar({
        para,
        assunto: montado.assunto,
        texto: montado.texto,
        html: montado.html,
        idempotencia: `${eventoId}:${contaPortalId}`,
        modelo: { chave: modelo.chave, versao: modelo.versao, revisadoPelaMarcaEm: modelo.revisadoPelaMarcaEm },
        ids: { eventoId, contaPortalId },
      });
    } catch (erro) {
      if (ehRecusaDeModelo(erro)) {
        // Recusa definitiva: registra o estado e segue, sem relançar (o outbox não repete).
        registro?.warn({ eventoId, contaPortalId, codigo: erro.codigo }, "envio recusado: modelo não liberado para envio real");
        await envios.marcarRecusado(eventoId, contaPortalId, this.deps.relogio.agora());
        return;
      }
      registro?.warn({ eventoId, contaPortalId, codigo: codigoDoErro(erro) }, "falha ao enviar e-mail ao parceiro");
      throw erro;
    }
    await envios.marcarEnviado(eventoId, contaPortalId, this.deps.relogio.agora());
  }
}

/** Recusa definitiva do modelo (sem revisão ou com pendência): o envio vira RECUSADO. */
function ehRecusaDeModelo(erro: unknown): erro is ErroDeEmail {
  return erro instanceof ErroDeEmail && erro.codigo === "MODELO_NAO_REVISADO";
}
