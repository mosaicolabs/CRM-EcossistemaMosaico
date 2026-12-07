import { novoId, ok, type Resultado } from "@mosaico-crm/kernel";
import { validarRegraNota, type PesosRegraNota, type RegraNota } from "../dominio/nota.js";
import { auditar } from "./comum.js";
import type { AtorAfiliados, DependenciasAfiliados } from "./portas.js";

/**
 * Regra da nota (D7): versões imutáveis. Publicar uma versão nova desativa a anterior na mesma
 * transação, e só uma regra fica ativa. Ler e publicar exigem `afiliados.avaliar` (CEO e gestor de
 * afiliados). Editar pesos é sempre publicar outra versão.
 */
export class RegrasNota {
  constructor(private readonly deps: Pick<DependenciasAfiliados, "uow" | "repo" | "auditoria" | "autorizacao" | "relogio">) {}

  /** A regra ativa, ou `null` se nenhuma foi publicada (a nota fica pendente). */
  async ativa(ator: AtorAfiliados): Promise<Resultado<RegraNota | null>> {
    const permitido = this.deps.autorizacao.exigirAvaliar(ator);
    if (!permitido.ok) return permitido;
    return ok(await this.deps.repo.buscarRegraAtiva());
  }

  /** Todas as versões, da mais nova para a mais antiga. */
  async historico(ator: AtorAfiliados): Promise<Resultado<RegraNota[]>> {
    const permitido = this.deps.autorizacao.exigirAvaliar(ator);
    if (!permitido.ok) return permitido;
    return ok(await this.deps.repo.listarRegras());
  }

  /**
   * Publica uma versão nova (a próxima número) e a deixa ativa. A anterior fica inativa e preservada.
   * A validação acontece antes de qualquer escrita: regra inválida não cria versão.
   */
  async publicarNovaVersao(
    ator: AtorAfiliados,
    pesos: PesosRegraNota,
    bonusMorno: number,
    requestId: string,
  ): Promise<Resultado<RegraNota>> {
    const { deps } = this;
    const permitido = deps.autorizacao.exigirAvaliar(ator);
    if (!permitido.ok) return permitido;
    const validada = validarRegraNota({ pesos, bonusMorno });
    if (!validada.ok) return validada;

    return deps.uow.executar(async (tx) => {
      await deps.repo.travarRegras(tx);
      const existentes = await deps.repo.listarRegras(tx);
      const anterior = existentes.find((r) => r.ativa);
      if (anterior) await deps.repo.desativarRegra(tx, anterior.id);

      const nova: RegraNota = {
        id: novoId(),
        versao: (existentes[0]?.versao ?? 0) + 1,
        ativa: true,
        pesos: validada.valor.pesos,
        bonusMorno: validada.valor.bonusMorno,
        criadaEm: deps.relogio.agora(),
        criadaPor: ator.id,
      };
      await deps.repo.inserirRegra(tx, nova);
      await auditar(deps, tx, ator, "regra_nota_publicada", { tipo: "regra_nota", id: nova.id }, requestId, {
        versao: String(nova.versao),
      });
      return ok(nova);
    });
  }
}
