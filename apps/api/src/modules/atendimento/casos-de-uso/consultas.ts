import { conflito, falha, type Id, ok, type Resultado, type Transacao } from "@mosaico-crm/kernel";
import { estaDisponivel, temHorarioDeTrabalho } from "../dominio/atendente.js";
import { filaAtendeDestino, filaOperando, type Fila } from "../dominio/fila.js";
import { proximoInstanteUtilNaGrade, somarPrazoUtilNaGrade } from "../dominio/horario.js";
import { filaNaoEncontrada } from "./comum.js";
import type { DependenciasAtendimento } from "./portas.js";

/** Jornada e conta da chave de formulário que quer usar a fila. */
export interface DestinoDaFila {
  jornada: string;
  contaId: Id;
}

/**
 * Consultas das filas para outros módulos (catálogo, captação, distribuição). Sem autorização de
 * usuário: quem chama é o próprio servidor. Aceitam `tx` para ler na transação de quem chama.
 */
export class Filas<U extends { id: Id }> {
  constructor(private readonly deps: DependenciasAtendimento<U>) {}

  async buscar(filaId: Id, tx?: Transacao): Promise<Fila | null> {
    return this.deps.repo.buscarFila(filaId, tx);
  }

  async reserva(tx?: Transacao): Promise<Fila | null> {
    return this.deps.repo.buscarFilaReserva(tx);
  }

  /**
   * `Filas.atendentesDisponiveis(filaId, instante) -> Usuario[]`: membros da carteira, na ordem da
   * carteira, que agora estão ATIVOS no `acesso`, podem atender as contas da fila, estão com o
   * interruptor ligado e dentro do próprio horário de trabalho. Fila inexistente ou fora de
   * operação (inativa, sem horário ou sem prazo) não oferece ninguém.
   */
  async atendentesDisponiveis(filaId: Id, instante: Date, tx?: Transacao): Promise<U[]> {
    const { deps } = this;
    const fila = await deps.repo.buscarFila(filaId, tx);
    if (!fila || !filaOperando(fila)) return [];
    const disponiveis: U[] = [];
    for (const membro of await deps.repo.listarMembros(fila.id, tx)) {
      const usuario = await deps.usuarios.buscar(membro.usuarioId, tx);
      if (!usuario || !this.podeAtenderFila(usuario, fila)) continue;
      const atendente = await deps.repo.buscarAtendente(membro.usuarioId, tx);
      if (atendente && estaDisponivel(atendente, instante, deps.fuso)) disponiveis.push(usuario);
    }
    return disponiveis;
  }

  /**
   * `Filas.temResponsavelAtivo(filaId)`: a fila está operando (ATIVA, com horário e prazo, D4), atende
   * o destino informado (jornada igual e conta entre as da fila) e tem na carteira ao menos um
   * usuário ATIVO que pode atender as contas dela e tem horário de trabalho configurado. O
   * interruptor do momento não entra: ele decide o rodízio, não se a fila opera. Com `tx`, trava
   * a linha da fila até o fim da transação de quem chama.
   */
  async temResponsavelAtivo(filaId: Id, destino?: DestinoDaFila, tx?: Transacao): Promise<boolean> {
    const { deps } = this;
    // Na transação de quem ativa a chave, trava a fila: a troca de contas e a remoção de membros
    // (que também travam) esperam esta ativação terminar, e vice-versa. Assim a conferência das
    // chaves ativas em `GerenciarFilas.alterar` não perde uma chave ativada em paralelo.
    if (tx) await deps.repo.travarFila(tx, filaId);
    const fila = await deps.repo.buscarFila(filaId, tx);
    if (!fila || !filaOperando(fila)) return false;
    if (destino && !filaAtendeDestino(fila, destino)) return false;
    for (const membro of await deps.repo.listarMembros(fila.id, tx)) {
      const usuario = await deps.usuarios.buscar(membro.usuarioId, tx);
      if (!usuario || !this.podeAtenderFila(usuario, fila)) continue;
      const atendente = await deps.repo.buscarAtendente(membro.usuarioId, tx);
      if (atendente && temHorarioDeTrabalho(atendente)) return true;
    }
    return false;
  }

  private podeAtenderFila(usuario: U, fila: Fila): boolean {
    return fila.reserva ? this.deps.usuarios.ehCeoAtivo(usuario) : this.deps.usuarios.podeAtender(usuario, fila.contas);
  }
}

/** Horário de atendimento da fila (fuso America/Sao_Paulo, instantes em UTC). */
export class Horario<U extends { id: Id }> {
  constructor(private readonly deps: DependenciasAtendimento<U>) {}

  /** `Horario.proximoInstanteUtil(filaId, instante)`: o próprio instante, se útil; senão o próximo. */
  async proximoInstanteUtil(filaId: Id, instante: Date, tx?: Transacao): Promise<Resultado<Date>> {
    const grade = await this.grade(filaId, tx);
    if (!grade.ok) return grade;
    const r = proximoInstanteUtilNaGrade(grade.valor, instante, this.deps.fuso);
    return r ? ok(r) : semHorario();
  }

  /** `Horario.somarPrazoUtil(filaId, inicio, duracao) -> vencimento` (duração em minutos úteis). */
  async somarPrazoUtil(filaId: Id, inicio: Date, duracaoMin: number, tx?: Transacao): Promise<Resultado<Date>> {
    if (!Number.isFinite(duracaoMin) || duracaoMin < 0) {
      return falha("VALIDACAO", "Duração inválida.", { campo: "duracao" });
    }
    const grade = await this.grade(filaId, tx);
    if (!grade.ok) return grade;
    const r = somarPrazoUtilNaGrade(grade.valor, inicio, duracaoMin, this.deps.fuso);
    return r ? ok(r) : semHorario();
  }

  private async grade(filaId: Id, tx?: Transacao) {
    const fila = await this.deps.repo.buscarFila(filaId, tx);
    if (!fila) return filaNaoEncontrada();
    if (fila.horario === null || fila.horario.length === 0) return semHorario();
    return ok(fila.horario);
  }
}

const semHorario = () =>
  conflito("FILA_SEM_HORARIO", "A fila não tem horário de atendimento configurado.", { campo: "horario" });
