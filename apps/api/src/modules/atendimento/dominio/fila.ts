import { conflito, ehId, falha, type Id, novoId, ok, type Relogio, type Resultado } from "@mosaico-crm/kernel";
import { validarGrade, type IntervaloSemanal } from "./horario.js";
import { ehJornada, type EstadoFila, type Jornada } from "./tipos.js";

/**
 * Fila de atendimento: agrupa leads por jornada e contas do catálogo. A carteira (membros) define
 * quem entra no rodízio. Horário de atendimento e prazo de primeiro contato NÃO têm valor de
 * fábrica (D4): a fila só ativa com os dois configurados.
 *
 * A `FilaReserva` (`reserva = true`) é única, do CEO, sem jornada nem contas: recebe o lead quando
 * ninguém da fila está disponível (spec §10.1).
 */
export interface Fila {
  id: Id;
  nome: string;
  reserva: boolean;
  /** `null` só na reserva. */
  jornada: Jornada | null;
  /** Contas do catálogo (ids, sem chave estrangeira entre módulos). Vazia só na reserva. */
  contas: Id[];
  /** Horário de atendimento (grade semanal, fuso de São Paulo). `null` = não configurado. */
  horario: IntervaloSemanal[] | null;
  /** Prazo de primeiro contato, em minutos úteis. `null` = não configurado. */
  prazoPrimeiroContatoMin: number | null;
  estado: EstadoFila;
  /**
   * Redistribuição automática quando o prazo da tarefa estoura (T1.5): o lead passa ao próximo
   * disponível da carteira. Desligada por padrão; a reserva nunca liga.
   */
  autoRedistribuir: boolean;
  criadoEm: Date;
  atualizadoEm: Date;
}

const LIMITE_NOME = 120;
export const LIMITE_CONTAS_POR_FILA = 20;
/** Uma semana de minutos úteis: acima disso o "primeiro contato" deixa de ser prazo. */
export const PRAZO_MAXIMO_MIN = 7 * 24 * 60;

function validarNome(nome: string): Resultado<string> {
  const limpo = typeof nome === "string" ? nome.trim() : "";
  if (limpo.length === 0 || limpo.length > LIMITE_NOME) {
    return falha("VALIDACAO", "Nome inválido.", { campo: "nome" });
  }
  return ok(limpo);
}

function validarContas(contas: readonly Id[]): Resultado<Id[]> {
  const unicas = [...new Set(contas)];
  if (unicas.length === 0 || unicas.length > LIMITE_CONTAS_POR_FILA || !unicas.every((c) => ehId(c))) {
    return falha("VALIDACAO", "Contas inválidas.", { campo: "contas" });
  }
  return ok(unicas);
}

export function criarFila(
  dados: { nome: string; jornada: Jornada; contas: readonly Id[] },
  relogio: Relogio,
): Resultado<Fila> {
  const nome = validarNome(dados.nome);
  if (!nome.ok) return nome;
  if (!ehJornada(dados.jornada)) return falha("VALIDACAO", "Jornada inválida.", { campo: "jornada" });
  const contas = validarContas(dados.contas);
  if (!contas.ok) return contas;
  const agora = relogio.agora();
  return ok({
    id: novoId(),
    nome: nome.valor,
    reserva: false,
    jornada: dados.jornada,
    contas: contas.valor,
    horario: null,
    prazoPrimeiroContatoMin: null,
    estado: "INATIVA",
    autoRedistribuir: false,
    criadoEm: agora,
    atualizadoEm: agora,
  });
}

/** Só o seed cria a reserva (id fixo). Sem horário nem prazo: o CEO configura (D4). */
export function criarFilaReserva(dados: { id: Id; nome: string }, relogio: Relogio): Fila {
  const agora = relogio.agora();
  return {
    id: dados.id,
    nome: dados.nome,
    reserva: true,
    jornada: null,
    contas: [],
    horario: null,
    prazoPrimeiroContatoMin: null,
    estado: "INATIVA",
    autoRedistribuir: false,
    criadoEm: agora,
    atualizadoEm: agora,
  };
}

export function alterarFila(
  fila: Fila,
  dados: { nome?: string; contas?: readonly Id[] },
  relogio: Relogio,
): Resultado<Fila> {
  let nome = fila.nome;
  if (dados.nome !== undefined) {
    const n = validarNome(dados.nome);
    if (!n.ok) return n;
    nome = n.valor;
  }
  let contas = fila.contas;
  if (dados.contas !== undefined) {
    if (fila.reserva) return falha("VALIDACAO", "A fila reserva não tem contas.", { campo: "contas" });
    const c = validarContas(dados.contas);
    if (!c.ok) return c;
    const mudou = c.valor.length !== fila.contas.length || c.valor.some((x) => !fila.contas.includes(x));
    // Trocar contas de uma fila ativa desviaria chaves já ligadas a ela sem nova checagem.
    if (mudou && fila.estado === "ATIVA") return conflito("FILA_ATIVA_TROCAR_CONTAS", "Desative a fila antes de trocar as contas.");
    contas = c.valor;
  }
  return ok({ ...fila, nome, contas, atualizadoEm: relogio.agora() });
}

export function definirHorarioFila(
  fila: Fila,
  intervalos: readonly IntervaloSemanal[],
  relogio: Relogio,
): Resultado<Fila> {
  const grade = validarGrade(intervalos);
  if (!grade.ok) return grade;
  return ok({ ...fila, horario: grade.valor, atualizadoEm: relogio.agora() });
}

export function definirPrazoFila(fila: Fila, minutos: number, relogio: Relogio): Resultado<Fila> {
  if (!Number.isInteger(minutos) || minutos < 1 || minutos > PRAZO_MAXIMO_MIN) {
    return falha("VALIDACAO", "Prazo inválido.", { campo: "minutos" });
  }
  return ok({ ...fila, prazoPrimeiroContatoMin: minutos, atualizadoEm: relogio.agora() });
}

/** Liga ou desliga a redistribuição automática por prazo estourado (desligada por padrão). */
export function definirAutoRedistribuicao(fila: Fila, ligada: boolean, relogio: Relogio): Resultado<Fila> {
  if (fila.reserva && ligada) {
    return falha("VALIDACAO", "A fila reserva não tem redistribuição automática.", { campo: "ligada" });
  }
  return ok({ ...fila, autoRedistribuir: ligada, atualizadoEm: relogio.agora() });
}

/** A fila não ativa sem horário de atendimento e sem prazo de primeiro contato (D4). */
export function ativarFila(fila: Fila, relogio: Relogio): Resultado<Fila> {
  if (fila.estado === "ATIVA") return conflito("FILA_JA_ATIVA", "A fila já está ativa.");
  if (fila.horario === null || fila.horario.length === 0) {
    return conflito("FILA_SEM_HORARIO", "Configure o horário de atendimento antes de ativar a fila.", { campo: "horario" });
  }
  if (fila.prazoPrimeiroContatoMin === null) {
    return conflito("FILA_SEM_PRAZO", "Configure o prazo de primeiro contato antes de ativar a fila.", {
      campo: "prazoPrimeiroContatoMin",
    });
  }
  return ok({ ...fila, estado: "ATIVA", atualizadoEm: relogio.agora() });
}

export function desativarFila(fila: Fila, relogio: Relogio): Resultado<Fila> {
  if (fila.reserva) return conflito("FILA_RESERVA_NAO_DESATIVA", "A fila reserva não pode ser desativada.");
  if (fila.estado === "INATIVA") return conflito("FILA_JA_INATIVA", "A fila já está inativa.");
  return ok({ ...fila, estado: "INATIVA", atualizadoEm: relogio.agora() });
}

/** A fila está operando: ATIVA, com horário e prazo. */
export function filaOperando(fila: Fila): fila is Fila & { horario: IntervaloSemanal[]; prazoPrimeiroContatoMin: number } {
  return fila.estado === "ATIVA" && fila.horario !== null && fila.horario.length > 0 && fila.prazoPrimeiroContatoMin !== null;
}

/** A fila atende a jornada e a conta da chave de formulário? (A reserva não atende chave nenhuma.) */
export function filaAtendeDestino(fila: Fila, destino: { jornada: string; contaId: Id }): boolean {
  return !fila.reserva && fila.jornada === destino.jornada && fila.contas.includes(destino.contaId);
}

/**
 * A fila alterada ainda atende todas as chaves ATIVAS que apontam para ela? Se não, a mudança é
 * recusada (`CONFLITO`, campo `contas`): o lead da conta retirada iria para a carteira de outra
 * conta (vazamento entre parceiros). Vale em qualquer estado da fila: desativar, trocar e reativar
 * não pode contornar a regra.
 */
export function conferirChavesAtivas(
  fila: Fila,
  chavesAtivas: readonly { jornada: string; contaId: Id }[],
): Resultado<void> {
  if (chavesAtivas.every((c) => filaAtendeDestino(fila, c))) return ok(undefined);
  return conflito(
    "FILA_PERDERIA_CHAVE_ATIVA",
    "Há chave de formulário ativa de uma conta que sairia desta fila. Desative a chave ou troque a fila dela antes.",
    { campo: "contas" },
  );
}
