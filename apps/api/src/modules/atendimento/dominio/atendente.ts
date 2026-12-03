import { ok, type Id, type Relogio, type Resultado } from "@mosaico-crm/kernel";
import { dentroDaGrade, validarGrade, type Fuso, type IntervaloSemanal } from "./horario.js";

/**
 * Configuração de atendimento de um usuário interno (o usuário em si é do módulo `acesso`).
 * "Disponível" = interruptor manual ligado E dentro do horário de trabalho dele (spec §10.2).
 * Sem valor de fábrica: interruptor desligado e horário não configurado (D4).
 */
export interface Atendente {
  usuarioId: Id;
  disponivel: boolean;
  /** Horário de trabalho (grade semanal, fuso de São Paulo). `null` = não configurado. */
  horarioTrabalho: IntervaloSemanal[] | null;
  atualizadoEm: Date;
}

/** Estado de quem nunca foi configurado. */
export function atendenteNovo(usuarioId: Id, relogio: Relogio): Atendente {
  return { usuarioId, disponivel: false, horarioTrabalho: null, atualizadoEm: relogio.agora() };
}

export function alterarDisponibilidade(a: Atendente, disponivel: boolean, relogio: Relogio): Atendente {
  return { ...a, disponivel, atualizadoEm: relogio.agora() };
}

export function definirHorarioTrabalho(
  a: Atendente,
  intervalos: readonly IntervaloSemanal[],
  relogio: Relogio,
): Resultado<Atendente> {
  const grade = validarGrade(intervalos);
  if (!grade.ok) return grade;
  return ok({ ...a, horarioTrabalho: grade.valor, atualizadoEm: relogio.agora() });
}

/** Pode ficar disponível em algum momento (tem horário de trabalho configurado). */
export function temHorarioDeTrabalho(a: Atendente): boolean {
  return a.horarioTrabalho !== null && a.horarioTrabalho.length > 0;
}

export function estaDisponivel(a: Atendente, instante: Date, fuso: Fuso): boolean {
  return a.disponivel && a.horarioTrabalho !== null && dentroDaGrade(a.horarioTrabalho, instante, fuso);
}
