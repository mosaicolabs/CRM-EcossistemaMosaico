import { ok, type Id, type Resultado } from "@mosaico-crm/kernel";
import {
  EXEMPLO_FICTICIO_ETAPAS_PADRAO,
  EXEMPLO_FICTICIO_HORARIO,
  EXEMPLO_FICTICIO_PRAZO_MIN,
  FILA_RESERVA_ID,
  FUNIL_PADRAO_ID,
  NOME_FILA_RESERVA,
  NOME_FUNIL_PADRAO,
  VERSAO_SEED_ATENDIMENTO,
} from "../dominio/atendimento-inicial.js";
import { ACOES_AUDITORIA_ATENDIMENTO as ACOES } from "../dominio/auditoria.js";
import { ativarFila, criarFilaReserva, definirHorarioFila, definirPrazoFila } from "../dominio/fila.js";
import { criarFunilPadrao } from "../dominio/funil.js";
import { auditar, salvarTratando } from "./comum.js";
import type { DependenciasAtendimento } from "./portas.js";

export interface EntradaSemearAtendimento {
  requestId: string;
  /**
   * Usa os valores EXEMPLO FICTÍCIO (8h–18h seg–sex, 30 min) no horário e no prazo da reserva e a
   * ativa. Só `development`/`test` (D4); em produção a reserva nasce sem horário, sem prazo e inativa.
   */
  exemploFicticio: boolean;
}

export interface ResultadoSemearAtendimento {
  versao: number;
  jaAplicado: boolean;
  /** Ainda não há CEO ativo: nada foi feito e a marca não foi gravada (roda de novo na próxima subida). */
  aguardandoCeo: boolean;
  /** Filas reserva criadas (0 ou 1). */
  criados: number;
  /** O funil padrão (etapas EXEMPLO FICTÍCIO) foi criado nesta execução. */
  funilPadraoCriado: boolean;
}

/**
 * Seed do atendimento:
 * - o funil `PADRAO` (id fixo) com etapas EXEMPLO FICTÍCIO, criado só se ainda não existe (o
 *   padrão não pode ser excluído; etapas que o CEO excluiu ou renomeou nunca voltam);
 * - a `FilaReserva` única (id fixo), com o CEO ativo mais antigo na carteira.
 * Aplicado UMA vez por versão (marca `atendimento.seed_aplicado`), sob trava; não depende do
 * catálogo. Nunca cria pessoas nem configura atendentes.
 */
export class SemearAtendimento<U extends { id: Id }> {
  constructor(private readonly deps: DependenciasAtendimento<U>) {}

  async executar(entrada: EntradaSemearAtendimento): Promise<Resultado<ResultadoSemearAtendimento>> {
    const { deps } = this;
    const versao = VERSAO_SEED_ATENDIMENTO;
    const ceo = await deps.usuarios.primeiroCeoAtivo();

    return deps.uow.executar<ResultadoSemearAtendimento>(async (tx) => {
      await deps.repo.travarSeed(tx);
      if (await deps.repo.seedAplicado(versao, tx)) {
        return ok({ versao, jaAplicado: true, aguardandoCeo: false, criados: 0, funilPadraoCriado: false });
      }
      let funilPadraoCriado = false;
      if (!(await deps.funis.buscarFunilPadrao(tx))) {
        const funil = criarFunilPadrao(
          { id: FUNIL_PADRAO_ID, nome: NOME_FUNIL_PADRAO, etapas: EXEMPLO_FICTICIO_ETAPAS_PADRAO },
          deps.relogio,
        );
        if (!funil.ok) return funil;
        await deps.funis.criarFunil(tx, funil.valor);
        await auditar(deps.auditoria, tx, "sistema", ACOES.funilCriado, { tipo: "funil", id: funil.valor.id }, entrada.requestId, {
          escopo: "PADRAO",
          exemploFicticio: "true",
          etapas: String(funil.valor.etapas.length),
        });
        funilPadraoCriado = true;
      }
      let criados = 0;
      if (!(await deps.repo.buscarFilaReserva(tx))) {
        // Sem CEO: o funil (se criado) fica gravado; a marca não, para a reserva sair na próxima.
        if (!ceo) return ok({ versao, jaAplicado: false, aguardandoCeo: true, criados: 0, funilPadraoCriado });
        let reserva = criarFilaReserva({ id: FILA_RESERVA_ID, nome: NOME_FILA_RESERVA }, deps.relogio);
        if (entrada.exemploFicticio) {
          const comHorario = definirHorarioFila(reserva, EXEMPLO_FICTICIO_HORARIO, deps.relogio);
          if (!comHorario.ok) return comHorario;
          const comPrazo = definirPrazoFila(comHorario.valor, EXEMPLO_FICTICIO_PRAZO_MIN, deps.relogio);
          if (!comPrazo.ok) return comPrazo;
          const ativa = ativarFila(comPrazo.valor, deps.relogio);
          if (!ativa.ok) return ativa;
          reserva = ativa.valor;
        }
        const salvo = await salvarTratando(
          () => deps.repo.salvarFila(tx, reserva),
          "FILA_RESERVA_NOME_EM_USO",
          `O nome "${NOME_FILA_RESERVA}" já está em uso por outra fila; renomeie-a e suba de novo.`,
        );
        if (!salvo.ok) return salvo;
        await deps.repo.adicionarMembro(tx, reserva.id, ceo.id, deps.relogio.agora());
        await auditar(deps.auditoria, tx, "sistema", ACOES.filaCriada, { tipo: "fila", id: reserva.id }, entrada.requestId, {
          reserva: "true",
          exemploFicticio: String(entrada.exemploFicticio),
          ceoId: ceo.id,
        });
        criados += 1;
      }
      await deps.repo.registrarSeed(tx, versao, deps.relogio.agora());
      return ok({ versao, jaAplicado: false, aguardandoCeo: false, criados, funilPadraoCriado });
    });
  }
}
