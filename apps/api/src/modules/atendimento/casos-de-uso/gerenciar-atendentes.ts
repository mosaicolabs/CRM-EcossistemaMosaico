import { falha, ok, type Id, type Resultado } from "@mosaico-crm/kernel";
import {
  alterarDisponibilidade,
  atendenteNovo,
  definirHorarioTrabalho,
  type Atendente,
} from "../dominio/atendente.js";
import { ACOES_AUDITORIA_ATENDIMENTO as ACOES } from "../dominio/auditoria.js";
import type { IntervaloSemanal } from "../dominio/horario.js";
import { auditar } from "./comum.js";
import type { AtorAtendimento, DependenciasAtendimento } from "./portas.js";

export interface EntradaDefinirHorarioTrabalho {
  usuarioId: Id;
  intervalos: IntervaloSemanal[];
  requestId: string;
}
export interface EntradaAlterarDisponibilidade {
  disponivel: boolean;
  requestId: string;
}

/**
 * Configuração dos atendentes. O CEO define o horário de trabalho de cada um; cada atendente liga
 * ou desliga só o PRÓPRIO interruptor (o alvo é sempre o ator, nunca um id vindo da requisição).
 */
export class GerenciarAtendentes<U extends { id: Id }> {
  constructor(private readonly deps: DependenciasAtendimento<U>) {}

  async consultar(ator: AtorAtendimento, entrada: { usuarioId: Id }): Promise<Resultado<Atendente>> {
    const permitido = this.deps.autorizacao.exigirConfigurar(ator);
    if (!permitido.ok) return permitido;
    if (!(await this.deps.usuarios.buscar(entrada.usuarioId))) {
      return falha("NAO_ENCONTRADO", "Usuário não encontrado.");
    }
    return ok((await this.deps.repo.buscarAtendente(entrada.usuarioId)) ?? atendenteNovo(entrada.usuarioId, this.deps.relogio));
  }

  async definirHorarioTrabalho(
    ator: AtorAtendimento,
    entrada: EntradaDefinirHorarioTrabalho,
  ): Promise<Resultado<Atendente>> {
    const { deps } = this;
    const permitido = deps.autorizacao.exigirConfigurar(ator);
    if (!permitido.ok) return permitido;
    return deps.uow.executar(async (tx) => {
      if (!(await deps.usuarios.buscar(entrada.usuarioId, tx))) {
        return falha("NAO_ENCONTRADO", "Usuário não encontrado.");
      }
      const atual = (await deps.repo.buscarAtendente(entrada.usuarioId, tx)) ?? atendenteNovo(entrada.usuarioId, deps.relogio);
      const novo = definirHorarioTrabalho(atual, entrada.intervalos, deps.relogio);
      if (!novo.ok) return novo;
      await deps.repo.salvarAtendente(tx, novo.valor);
      await auditar(
        deps.auditoria,
        tx,
        ator,
        ACOES.horarioTrabalhoDefinido,
        { tipo: "usuario", id: entrada.usuarioId },
        entrada.requestId,
        { intervalos: String(novo.valor.horarioTrabalho?.length ?? 0) },
      );
      return ok(novo.valor);
    });
  }

  async consultarProprio(ator: AtorAtendimento): Promise<Resultado<Atendente>> {
    const permitido = this.deps.autorizacao.exigirAtender(ator);
    if (!permitido.ok) return permitido;
    return ok((await this.deps.repo.buscarAtendente(ator.id)) ?? atendenteNovo(ator.id, this.deps.relogio));
  }

  async alterarDisponibilidade(
    ator: AtorAtendimento,
    entrada: EntradaAlterarDisponibilidade,
  ): Promise<Resultado<Atendente>> {
    const { deps } = this;
    const permitido = deps.autorizacao.exigirAtender(ator);
    if (!permitido.ok) return permitido;
    if (typeof entrada.disponivel !== "boolean") {
      return falha("VALIDACAO", "Disponibilidade inválida.", { campo: "disponivel" });
    }
    return deps.uow.executar(async (tx) => {
      const atual = (await deps.repo.buscarAtendente(ator.id, tx)) ?? atendenteNovo(ator.id, deps.relogio);
      const novo = alterarDisponibilidade(atual, entrada.disponivel, deps.relogio);
      await deps.repo.salvarAtendente(tx, novo);
      await auditar(deps.auditoria, tx, ator, ACOES.disponibilidadeAlterada, { tipo: "usuario", id: ator.id }, entrada.requestId, {
        disponivel: String(novo.disponivel),
      });
      return ok(novo);
    });
  }
}
