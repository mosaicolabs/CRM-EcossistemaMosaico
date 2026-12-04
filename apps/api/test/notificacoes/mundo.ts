import { novoId, type EventoDeDominio, type Id } from "@mosaico-crm/kernel";
import type { Perfil, Usuario } from "../../src/modules/acesso/index.js";
import { AlcanceDeLeads, novoLead, type Jornada } from "../../src/modules/atendimento/index.js";
import {
  AlcancePorAtendimento,
  AvisosDeEventos,
  Notificacoes,
  criarManipuladoresNotificacoes,
} from "../../src/modules/notificacoes/index.js";
import { RepositorioAvisosEmMemoria, TempoRealEmMemoria } from "../../src/modules/notificacoes/testes/index.js";
import { criarMundoAtendimento, REQUEST_ID, SEG_A_SEX_8_18 } from "../atendimento/mundo.js";

/** Atendimento em memória + notificações em memória, com o "worker" simulado em `entregar()`. */
export async function criarMundoNotificacoes() {
  const m = criarMundoAtendimento();
  const ceo = await m.acesso.semear({ perfil: "CEO" });
  const semeado = await m.semear.executar({ requestId: REQUEST_ID, exemploFicticio: true });
  if (!semeado.ok) throw new Error(semeado.erro.mensagem);

  const avisosRepo = new RepositorioAvisosEmMemoria();
  const tempoReal = new TempoRealEmMemoria();
  const logs: unknown[] = [];
  const alcance = new AlcancePorAtendimento(new AlcanceDeLeads(m.deps));
  const notificacoes = new Notificacoes({
    avisos: avisosRepo,
    alcance,
    tempoReal,
    relogio: m.relogio,
    registro: { warn: (dados) => logs.push(dados) },
  });
  const manipuladores = criarManipuladoresNotificacoes(new AvisosDeEventos({ notificacoes, alcance }));
  let entregues = 0;

  /** Roda os eventos novos do outbox pelos manipuladores do `notificacoes` (como o worker). */
  async function entregar(): Promise<void> {
    const novos = m.outbox.eventos.slice(entregues);
    entregues = m.outbox.eventos.length;
    for (const e of novos) await manipuladores[e.tipo]?.(e);
  }

  async function rodar(evento: EventoDeDominio): Promise<void> {
    const manipulador = manipuladores[evento.tipo];
    if (!manipulador) throw new Error(`sem manipulador para ${evento.tipo}`);
    await manipulador(evento);
  }

  async function atendentePronto(perfil: Perfil = "ATENDENTE", contas: Id[] = []): Promise<Usuario> {
    const u = await m.acesso.semear({ perfil, contas });
    const h = await m.atendentes.definirHorarioTrabalho(ceo, { usuarioId: u.id, intervalos: SEG_A_SEX_8_18, requestId: REQUEST_ID });
    if (!h.ok) throw new Error(h.erro.mensagem);
    const d = await m.atendentes.alterarDisponibilidade(u, { disponivel: true, requestId: REQUEST_ID });
    if (!d.ok) throw new Error(d.erro.mensagem);
    return u;
  }

  /** Um lead chega pela fila e é distribuído (transação confirmada, eventos no outbox). */
  async function chegaLead(filaId: Id, contaId: Id, instante: Date, jornada: Jornada = "EMPRESA") {
    const funil = await m.funis.funilDe({ contaId });
    if (!funil.ok) throw new Error(funil.erro.mensagem);
    const lead = novoLead({ jornada, contaId, ofertaId: novoId(), filaId }, funil.valor, m.relogio);
    if (!lead.ok) throw new Error(lead.erro.mensagem);
    const r = await m.uow.executar((tx) => m.distribuicao.atribuir(tx, lead.valor, instante, { requestId: REQUEST_ID }));
    if (!r.ok) throw new Error(r.erro.mensagem);
    return { leadId: lead.valor.id, ...r.valor };
  }

  const avisosDe = (usuarioId: Id) => avisosRepo.avisos.filter((a) => a.usuarioId === usuarioId);

  return { m, ceo, avisosRepo, tempoReal, logs, notificacoes, manipuladores, entregar, rodar, atendentePronto, chegaLead, avisosDe };
}
