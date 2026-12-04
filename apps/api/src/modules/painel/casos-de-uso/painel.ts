import type { AgrupamentoFunilApi, RespostaPainelEquipe, RespostaPainelFunil } from "@mosaico-crm/contracts";
import { ok, type Resultado } from "@mosaico-crm/kernel";
import { jornadasVisiveis, resolverEscopo, type AtorPainel, type FiltrosPainel } from "../dominio/escopo.js";
import { comConversao, contagensZeradas } from "../dominio/numeros.js";
import { resolverPeriodos } from "../dominio/periodo.js";
import type { DependenciasPainel } from "./portas.js";

export type PedidoPainel = FiltrosPainel & { inicio: string; fim: string };

/**
 * Painel inicial (T1.9): funil e equipe. Só leitura, sem regra de negócio própria além do
 * escopo de quem pede (D7). Toda linha sai rotulada pela jornada; nada soma jornadas.
 */
export class Painel {
  constructor(private readonly deps: DependenciasPainel) {}

  async funil(ator: AtorPainel, pedido: PedidoPainel & { agrupamento: AgrupamentoFunilApi }): Promise<Resultado<RespostaPainelFunil>> {
    const { inicio, fim, agrupamento, ...filtrosPedidos } = pedido;
    const periodos = resolverPeriodos(inicio, fim);
    if (!periodos.ok) return periodos;
    const alcance = resolverEscopo(ator, filtrosPedidos);
    if (!alcance.ok) return alcance;
    const { escopo, filtros } = alcance.valor;

    const lidas = await this.deps.leitor.funil({ escopo, filtros, periodos: periodos.valor, agrupamento });
    const jornadas = jornadasVisiveis(escopo, filtros);
    const linhas = lidas
      .filter((l) => jornadas.includes(l.jornada))
      .map((l) => ({
        jornada: l.jornada,
        chave: agrupamento === "jornada" ? null : { id: l.chaveId, nome: l.chaveNome },
        atual: comConversao(l.atual),
        anterior: comConversao(l.anterior),
      }));
    if (agrupamento === "jornada") {
      // Uma linha por jornada visível, mesmo zerada, sempre na mesma ordem.
      const porJornada = new Map(linhas.map((l) => [l.jornada, l]));
      const completas = jornadas.map(
        (jornada) =>
          porJornada.get(jornada) ?? { jornada, chave: null, atual: comConversao(contagensZeradas()), anterior: comConversao(contagensZeradas()) },
      );
      return ok({ escopo: escopo.tipo, periodo: periodos.valor.atual, anterior: periodos.valor.anterior, agrupamento, linhas: completas });
    }
    return ok({ escopo: escopo.tipo, periodo: periodos.valor.atual, anterior: periodos.valor.anterior, agrupamento, linhas });
  }

  async equipe(ator: AtorPainel, pedido: PedidoPainel): Promise<Resultado<RespostaPainelEquipe>> {
    const { inicio, fim, ...filtrosPedidos } = pedido;
    const periodos = resolverPeriodos(inicio, fim);
    if (!periodos.ok) return periodos;
    const alcance = resolverEscopo(ator, filtrosPedidos);
    if (!alcance.ok) return alcance;
    const { escopo, filtros } = alcance.valor;
    const agora = this.deps.relogio.agora();

    const lidas = await this.deps.leitor.equipe({ escopo, filtros, periodos: periodos.valor, agora });
    const jornadas = jornadasVisiveis(escopo, filtros);
    const porJornada = new Map(lidas.porJornada.map((l) => [l.jornada, l]));
    return ok({
      escopo: escopo.tipo,
      periodo: periodos.valor.atual,
      referencia: agora.toISOString(),
      porJornada: jornadas.map((jornada) => {
        const l = porJornada.get(jornada);
        return {
          jornada,
          tempoPrimeiroContato: {
            medianaMinutosUteis: l?.medianaMinutosUteis ?? null,
            medidos: l?.medidos ?? 0,
            aguardando: l?.aguardando ?? 0,
            semHorario: l?.semHorario ?? 0,
          },
          leadsParados: l?.leadsParados ?? 0,
          tarefasAtrasadas: l?.tarefasAtrasadas ?? 0,
        };
      }),
      porAtendente: lidas.porAtendente.filter((l) => jornadas.includes(l.jornada)),
    });
  }
}
