import { conflito, falha, novoId, ok, type Id, type Resultado, type Transacao } from "@mosaico-crm/kernel";
import {
  LIMITE_OBSERVACAO,
  estadoMarcavel,
  type AvaliacaoDoLead,
  type EstadoAvaliacao,
  type TransicaoDaAvaliacao,
  type ValorMarcacao,
} from "../dominio/avaliacao.js";
import { naoEncontrado } from "./comum.js";
import { ConflitoDeUnicidade, type AtorAfiliados, type DependenciasAfiliados } from "./portas.js";

export interface MarcacaoResumo {
  criterioId: Id;
  criterioNome: string;
  criterioAtivo: boolean;
  valor: ValorMarcacao;
  observacao: string | null;
  atualizadoEm: Date;
}

export interface AvaliacaoResumo {
  id: Id;
  leadId: Id;
  estado: EstadoAvaliacao;
  criadoEm: Date;
  atualizadoEm: Date;
  /** Na ordem dos critérios. Marcações de critérios desativados continuam aqui, com `criterioAtivo: false`. */
  marcacoes: MarcacaoResumo[];
  historico: TransicaoDaAvaliacao[];
}

const SO_AFILIADO = "A avaliação é só para leads de afiliado.";

/**
 * Avaliação de um lead AFILIADO: abrir (idempotente), marcar critérios e obter. Lead fora do alcance
 * responde `NAO_ENCONTRADO` (pela leitura do `atendimento`); lead de outra jornada nunca ganha
 * avaliação (`AVALIACAO_SO_PARA_AFILIADO`). Escrever exige `afiliados.avaliar`.
 */
export class Avaliacao {
  constructor(private readonly deps: DependenciasAfiliados) {}

  /** Abre a avaliação do lead, se ainda não existe, com a primeira transição do histórico. */
  async abrir(ator: AtorAfiliados, leadId: Id): Promise<Resultado<AvaliacaoResumo>> {
    const { deps } = this;
    const permitido = deps.autorizacao.exigirAvaliar(ator);
    if (!permitido.ok) return permitido;
    const lido = await deps.leitor.lerLead(ator, leadId);
    if (!lido.ok) return lido;
    if (lido.valor.jornada !== "AFILIADO") return conflito("AVALIACAO_SO_PARA_AFILIADO", SO_AFILIADO);

    const existente = await deps.repo.buscarAvaliacaoPorLead(leadId);
    if (existente) return ok(await this.resumo(existente));

    try {
      const criada = await deps.uow.executar(async (tx) => {
        const agora = deps.relogio.agora();
        const avaliacao: AvaliacaoDoLead = {
          id: novoId(),
          leadId,
          estado: "EM_AVALIACAO",
          criadoEm: agora,
          atualizadoEm: agora,
        };
        await deps.repo.inserirAvaliacao(tx, avaliacao);
        await deps.repo.registrarTransicao(tx, {
          id: novoId(),
          avaliacaoId: avaliacao.id,
          de: null,
          para: "EM_AVALIACAO",
          atorId: ator.id,
          ocorridoEm: agora,
        });
        return ok(avaliacao);
      });
      if (!criada.ok) return criada;
      return ok(await this.resumo(criada.valor));
    } catch (erro) {
      // Dois pedidos ao mesmo tempo: quem perdeu a corrida lê a avaliação que o outro criou.
      if (erro instanceof ConflitoDeUnicidade) {
        const outra = await deps.repo.buscarAvaliacaoPorLead(leadId);
        if (outra) return ok(await this.resumo(outra));
      }
      throw erro;
    }
  }

  /** Marca (ou remarca) um critério. Só com a avaliação aberta e o critério ligado. */
  async marcar(
    leadId: Id,
    criterioId: Id,
    valor: ValorMarcacao,
    ator: AtorAfiliados,
    observacao?: string | null,
  ): Promise<Resultado<AvaliacaoResumo>> {
    const { deps } = this;
    const permitido = deps.autorizacao.exigirAvaliar(ator);
    if (!permitido.ok) return permitido;
    if (observacao && observacao.length > LIMITE_OBSERVACAO) {
      return falha("VALIDACAO", `A observação passa de ${LIMITE_OBSERVACAO} caracteres.`);
    }
    const lido = await deps.leitor.lerLead(ator, leadId);
    if (!lido.ok) return lido;
    if (lido.valor.jornada !== "AFILIADO") return conflito("AVALIACAO_SO_PARA_AFILIADO", SO_AFILIADO);

    return deps.uow.executar(async (tx: Transacao) => {
      const avaliacao = await deps.repo.buscarAvaliacaoPorLead(leadId, tx);
      if (!avaliacao) return naoEncontrado("Avaliação não aberta.");
      if (!estadoMarcavel(avaliacao.estado)) {
        return conflito("AVALIACAO_ENCERRADA", "A avaliação já foi encerrada.");
      }
      const criterio = await deps.repo.buscarCriterio(criterioId, tx);
      if (!criterio) return naoEncontrado("Critério não encontrado.");
      if (!criterio.ativo) return conflito("CRITERIO_INATIVO", "O critério está desativado.");

      const existente = (await deps.repo.listarMarcacoes(avaliacao.id, tx)).find((m) => m.criterioId === criterioId);
      await deps.repo.salvarMarcacao(tx, {
        id: existente?.id ?? novoId(),
        avaliacaoId: avaliacao.id,
        criterioId,
        valor,
        observacao: observacao?.trim() ? observacao.trim() : null,
        atorId: ator.id,
        atualizadoEm: deps.relogio.agora(),
      });
      return ok(await this.resumo(avaliacao, tx));
    });
  }

  /** A avaliação do lead, ou `null` se ainda não foi aberta (ou o lead não é AFILIADO). */
  async obter(ator: AtorAfiliados, leadId: Id): Promise<Resultado<AvaliacaoResumo | null>> {
    const { deps } = this;
    const permitido = deps.autorizacao.exigirAvaliar(ator);
    if (!permitido.ok) return permitido;
    const lido = await deps.leitor.lerLead(ator, leadId);
    if (!lido.ok) return lido;
    if (lido.valor.jornada !== "AFILIADO") return ok(null);
    const avaliacao = await deps.repo.buscarAvaliacaoPorLead(leadId);
    if (!avaliacao) return ok(null);
    return ok(await this.resumo(avaliacao));
  }

  private async resumo(avaliacao: AvaliacaoDoLead, tx?: Transacao): Promise<AvaliacaoResumo> {
    const { repo } = this.deps;
    const criterios = await repo.listarCriterios({ incluirInativos: true }, tx);
    const marcadas = new Map((await repo.listarMarcacoes(avaliacao.id, tx)).map((m) => [m.criterioId, m]));
    const marcacoes: MarcacaoResumo[] = criterios.flatMap((c) => {
      const m = marcadas.get(c.id);
      if (!m) return [];
      return [
        {
          criterioId: c.id,
          criterioNome: c.nome,
          criterioAtivo: c.ativo,
          valor: m.valor,
          observacao: m.observacao,
          atualizadoEm: m.atualizadoEm,
        },
      ];
    });
    return {
      id: avaliacao.id,
      leadId: avaliacao.leadId,
      estado: avaliacao.estado,
      criadoEm: avaliacao.criadoEm,
      atualizadoEm: avaliacao.atualizadoEm,
      marcacoes,
      historico: await repo.listarTransicoes(avaliacao.id, tx),
    };
  }
}
