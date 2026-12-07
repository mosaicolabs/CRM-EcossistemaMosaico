import { conflito, ok, type Id, type Resultado, type Transacao } from "@mosaico-crm/kernel";
import { ACOES_AUDITORIA_CATALOGO as ACOES } from "../dominio/auditoria.js";
import { alterarConta, criarConta, type Conta } from "../dominio/conta.js";
import type { CodigoFrente, NivelPortal, TipoConta } from "../dominio/tipos.js";
import { auditar, naoEncontrado, removerTratando, type EntradaRemover } from "./comum.js";
import { ConflitoDeUnicidade, type AtorCatalogo, type DependenciasCatalogo, type Pagina, type Paginacao } from "./portas.js";

export interface EntradaCriarConta {
  tipo: TipoConta;
  nome: string;
  nivelPortal?: NivelPortal | null;
  codigoFrente?: CodigoFrente | null;
  requestId: string;
}

export interface EntradaAlterarConta {
  id: Id;
  nome?: string;
  nivelPortal?: NivelPortal | null;
  codigoFrente?: CodigoFrente | null;
  requestId: string;
}

const NOME_REPETIDO = "Já existe uma conta com este nome.";
const FRENTE_EM_USO = "Esta frente já está ligada a outra conta.";

/**
 * Grava a conta e traduz a unicidade pelo campo violado: quem perde a corrida pela mesma frente
 * recebe CODIGO_FRENTE_EM_USO, não CONTA_NOME_REPETIDO.
 */
async function salvarConta(salvar: () => Promise<void>): Promise<Resultado<void>> {
  try {
    await salvar();
    return ok(undefined);
  } catch (erro) {
    if (erro instanceof ConflitoDeUnicidade) {
      return erro.campos.some((c) => c.includes("codigoFrente") || c.includes("codigo_frente"))
        ? conflito("CODIGO_FRENTE_EM_USO", FRENTE_EM_USO)
        : conflito("CONTA_NOME_REPETIDO", NOME_REPETIDO);
    }
    throw erro;
  }
}

/** A frente é única: confere antes de gravar (o banco também garante na corrida). */
async function frenteLivre(
  deps: DependenciasCatalogo,
  frente: string | null | undefined,
  contaId: Id,
  tx: Transacao,
): Promise<Resultado<void>> {
  if (frente === undefined || frente === null) return ok(undefined);
  const outra = await deps.repo.buscarContaPorCodigoFrente(frente, tx);
  if (outra && outra.id !== contaId) return conflito("CODIGO_FRENTE_EM_USO", FRENTE_EM_USO);
  return ok(undefined);
}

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
      const frente = await frenteLivre(deps, conta.valor.codigoFrente, conta.valor.id, tx);
      if (!frente.ok) return frente;
      const salvo = await salvarConta(() => deps.repo.salvarConta(tx, conta.valor));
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
      const frente = await frenteLivre(deps, nova.valor.codigoFrente, atual.id, tx);
      if (!frente.ok) return frente;
      const salvo = await salvarConta(() => deps.repo.salvarConta(tx, nova.valor));
      if (!salvo.ok) return salvo;
      await auditar(deps, tx, ator, ACOES.contaAlterada, { tipo: "conta", id: atual.id }, entrada.requestId, {
        nivelPortalAnterior: atual.nivelPortal ?? "nenhum",
        nivelPortalNovo: nova.valor.nivelPortal ?? "nenhum",
        frenteAnterior: atual.codigoFrente ?? "nenhuma",
        frenteNova: nova.valor.codigoFrente ?? "nenhuma",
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
