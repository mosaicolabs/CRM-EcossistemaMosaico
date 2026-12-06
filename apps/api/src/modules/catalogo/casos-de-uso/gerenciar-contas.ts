import { ok, type Id, type Resultado } from "@mosaico-crm/kernel";
import { ACOES_AUDITORIA_CATALOGO as ACOES } from "../dominio/auditoria.js";
import { alterarConta, criarConta, type Conta } from "../dominio/conta.js";
import type { NivelPortal, TipoConta } from "../dominio/tipos.js";
import { auditar, naoEncontrado, removerTratando, salvarTratando, type EntradaRemover } from "./comum.js";
import type { AtorCatalogo, DependenciasCatalogo, Pagina, Paginacao } from "./portas.js";

export interface EntradaCriarConta {
  tipo: TipoConta;
  nome: string;
  nivelPortal?: NivelPortal | null;
  requestId: string;
}

export interface EntradaAlterarConta {
  id: Id;
  nome?: string;
  nivelPortal?: NivelPortal | null;
  requestId: string;
}

const NOME_REPETIDO = "Já existe uma conta com este nome.";

/** Contas do catálogo. Só quem configura o catálogo (CEO) lê ou escreve. */
export class GerenciarContas {
  constructor(private readonly deps: DependenciasCatalogo) {}

  async listar(ator: AtorCatalogo, opcoes: Paginacao & { tipo?: TipoConta }): Promise<Resultado<Pagina<Conta>>> {
    const permitido = this.deps.autorizacao.exigirConfigurar(ator);
    if (!permitido.ok) return permitido;
    return ok(await this.deps.repo.listarContas(opcoes));
  }

  async criar(ator: AtorCatalogo, entrada: EntradaCriarConta): Promise<Resultado<Conta>> {
    const { deps } = this;
    const permitido = deps.autorizacao.exigirConfigurar(ator);
    if (!permitido.ok) return permitido;
    return deps.uow.executar(async (tx) => {
      const conta = criarConta(entrada, deps.relogio);
      if (!conta.ok) return conta;
      const salvo = await salvarTratando(() => deps.repo.salvarConta(tx, conta.valor), "CONTA_NOME_REPETIDO", NOME_REPETIDO);
      if (!salvo.ok) return salvo;
      await auditar(deps, tx, ator, ACOES.contaCriada, { tipo: "conta", id: conta.valor.id }, entrada.requestId, {
        tipo: conta.valor.tipo,
      });
      return ok(conta.valor);
    });
  }

  async alterar(ator: AtorCatalogo, entrada: EntradaAlterarConta): Promise<Resultado<Conta>> {
    const { deps } = this;
    const permitido = deps.autorizacao.exigirConfigurar(ator);
    if (!permitido.ok) return permitido;
    return deps.uow.executar(async (tx) => {
      const atual = await deps.repo.buscarConta(entrada.id, tx);
      if (!atual) return naoEncontrado("Conta não encontrada.");
      const nova = alterarConta(atual, entrada, deps.relogio);
      if (!nova.ok) return nova;
      const salvo = await salvarTratando(() => deps.repo.salvarConta(tx, nova.valor), "CONTA_NOME_REPETIDO", NOME_REPETIDO);
      if (!salvo.ok) return salvo;
      await auditar(deps, tx, ator, ACOES.contaAlterada, { tipo: "conta", id: atual.id }, entrada.requestId, {
        nivelPortalAnterior: atual.nivelPortal ?? "nenhum",
        nivelPortalNovo: nova.valor.nivelPortal ?? "nenhum",
      });
      return ok(nova.valor);
    });
  }

  async remover(ator: AtorCatalogo, entrada: EntradaRemover): Promise<Resultado<void>> {
    const { deps } = this;
    const permitido = deps.autorizacao.exigirConfigurar(ator);
    if (!permitido.ok) return permitido;
    return deps.uow.executar(async (tx) => {
      const atual = await deps.repo.buscarConta(entrada.id, tx);
      if (!atual) return naoEncontrado("Conta não encontrada.");
      const removido = await removerTratando(
        () => deps.repo.removerConta(tx, atual.id),
        "CONTA_EM_USO",
        "A conta tem ofertas, campanhas, chaves ou landings; remova-as antes.",
      );
      if (!removido.ok) return removido;
      await auditar(deps, tx, ator, ACOES.contaRemovida, { tipo: "conta", id: atual.id }, entrada.requestId);
      return ok(undefined);
    });
  }
}
