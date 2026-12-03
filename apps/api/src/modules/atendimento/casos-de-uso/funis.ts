import { falha, ok, type Id, type Resultado, type Transacao } from "@mosaico-crm/kernel";
import { escolherFunil, type Funil } from "../dominio/funil.js";
import { agruparPorCategoriaBase, type MetricaDaJornada } from "../dominio/metricas.js";
import type { Jornada } from "../dominio/tipos.js";
import type { DependenciasAtendimento } from "./portas.js";

/** Alvo da escolha de funil: a conta e, se houver, a campanha da chave/lead. */
export interface AlvoDoFunil {
  contaId: Id;
  campanhaId?: Id | null;
}

/**
 * Consultas de funis para outros casos de uso (captação, painel). Sem checagem de ator: quem chama
 * já decidiu que pode (ex.: a captação dentro da unidade de trabalho dela).
 */
export class Funis<U extends { id: Id }> {
  constructor(private readonly deps: DependenciasAtendimento<U>) {}

  /** Funil do lead, pela precedência campanha > conta > padrão. */
  async funilDe(alvo: AlvoDoFunil, tx?: Transacao): Promise<Resultado<Funil>> {
    const { funis } = this.deps;
    const [campanha, conta, padrao] = await Promise.all([
      alvo.campanhaId ? funis.buscarFunilDaCampanha(alvo.campanhaId, tx) : Promise.resolve(null),
      funis.buscarFunilDaConta(alvo.contaId, tx),
      funis.buscarFunilPadrao(tx),
    ]);
    const funil = escolherFunil(alvo, { campanha, conta, padrao });
    if (!funil) return falha("INDISPONIVEL", "Funil padrão ainda não configurado.");
    return ok(funil);
  }

  /**
   * Leads por categoria base, separados por jornada (nunca somados entre jornadas). Filtro
   * opcional de conta e jornada. Reaproveitado pelo painel (Tarefa K).
   */
  async metricasPorCategoria(filtro: { contaId?: Id; jornada?: Jornada } = {}, tx?: Transacao): Promise<MetricaDaJornada[]> {
    return agruparPorCategoriaBase(await this.deps.funis.contarLeadsPorJornadaECategoria(filtro, tx));
  }
}
