/** Ações gravadas na auditoria. Metadados só com ids, números e enums; nunca dado pessoal. */
export const ACOES_AUDITORIA_ATENDIMENTO = {
  filaCriada: "atendimento.fila_criada",
  filaAlterada: "atendimento.fila_alterada",
  horarioFilaDefinido: "atendimento.fila_horario_definido",
  prazoFilaDefinido: "atendimento.fila_prazo_definido",
  filaAtivada: "atendimento.fila_ativada",
  filaDesativada: "atendimento.fila_desativada",
  membroAdicionado: "atendimento.carteira_membro_adicionado",
  membroRemovido: "atendimento.carteira_membro_removido",
  horarioTrabalhoDefinido: "atendimento.horario_trabalho_definido",
  disponibilidadeAlterada: "atendimento.disponibilidade_alterada",
} as const;
