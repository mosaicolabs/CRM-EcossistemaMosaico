import { novoId, ok, type Id, type Resultado, type Transacao } from "@mosaico-crm/kernel";
import { alterarCriterio, criarCriterio, type Criterio, type DadosCriterio } from "../dominio/criterio.js";
import { auditar, naoEncontrado } from "./comum.js";
import type { AtorAfiliados, DependenciasAfiliados } from "./portas.js";

export interface EntradaSalvarCriterio extends Partial<DadosCriterio> {
  /** Sem id: cria (nome obrigatório). Com id: altera só os campos informados. */
  id?: Id;
  requestId: string;
}

/**
 * Critérios da avaliação (D6). Listar, criar, alterar e desativar exigem `afiliados.avaliar` (CEO e
 * gestor de afiliados). Desativar é idempotente e não apaga nada.
 */
export class Criterios {
  constructor(private readonly deps: DependenciasAfiliados) {}

  async listar(ator: AtorAfiliados, opcoes: { incluirInativos: boolean }): Promise<Resultado<Criterio[]>> {
    const permitido = this.deps.autorizacao.exigirAvaliar(ator);
    if (!permitido.ok) return permitido;
    return ok(await this.deps.repo.listarCriterios(opcoes));
  }

  async salvar(ator: AtorAfiliados, entrada: EntradaSalvarCriterio): Promise<Resultado<Criterio>> {
    const { deps } = this;
    const permitido = deps.autorizacao.exigirAvaliar(ator);
    if (!permitido.ok) return permitido;
    const { id, requestId, ...dados } = entrada;
    return deps.uow.executar(async (tx) => {
      if (id === undefined) {
        // Sem ordem informada, o critério novo vai para o fim: max(ordem) + 10 (inativos contam), ou 10 se não há nenhum.
        const ordem = dados.ordem ?? (await proximaOrdem(deps, tx));
        const nova = criarCriterio({ ...dados, nome: dados.nome ?? "", ordem }, novoId(), deps.relogio);
        if (!nova.ok) return nova;
        await deps.repo.salvarCriterio(tx, nova.valor);
        await auditar(deps, tx, ator, "criterio_criado", { tipo: "criterio", id: nova.valor.id }, requestId, {
          ativo: String(nova.valor.ativo),
        });
        return ok(nova.valor);
      }
      const atual = await deps.repo.buscarCriterio(id, tx);
      if (!atual) return naoEncontrado("Critério não encontrado.");
      const nova = alterarCriterio(atual, dados, deps.relogio);
      if (!nova.ok) return nova;
      await deps.repo.salvarCriterio(tx, nova.valor);
      await auditar(deps, tx, ator, "criterio_alterado", { tipo: "criterio", id: atual.id }, requestId, {
        ativoAnterior: String(atual.ativo),
        ativoNovo: String(nova.valor.ativo),
      });
      return ok(nova.valor);
    });
  }

  async desativar(ator: AtorAfiliados, id: Id, requestId: string): Promise<Resultado<Criterio>> {
    const { deps } = this;
    const permitido = deps.autorizacao.exigirAvaliar(ator);
    if (!permitido.ok) return permitido;
    return deps.uow.executar(async (tx) => {
      const atual = await deps.repo.buscarCriterio(id, tx);
      if (!atual) return naoEncontrado("Critério não encontrado.");
      if (!atual.ativo) return ok(atual);
      const desligado: Criterio = { ...atual, ativo: false, atualizadoEm: deps.relogio.agora() };
      await deps.repo.salvarCriterio(tx, desligado);
      await auditar(deps, tx, ator, "criterio_desativado", { tipo: "criterio", id: atual.id }, requestId);
      return ok(desligado);
    });
  }
}

/** Próxima ordem para um critério criado sem ordem: depois do maior (ligado ou não), de 10 em 10. */
async function proximaOrdem(deps: DependenciasAfiliados, tx: Transacao): Promise<number> {
  const todos = await deps.repo.listarCriterios({ incluirInativos: true }, tx);
  if (todos.length === 0) return 10;
  return Math.max(...todos.map((c) => c.ordem)) + 10;
}
