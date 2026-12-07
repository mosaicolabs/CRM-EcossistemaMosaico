import { ok, type Id, type Resultado } from "@mosaico-crm/kernel";
import { ACOES_AUDITORIA_CATALOGO as ACOES } from "../dominio/auditoria.js";
import { alterarOferta, criarOferta, type Oferta } from "../dominio/oferta.js";
import type { Aquisicao, Jornada } from "../dominio/tipos.js";
import { auditar, naoEncontrado, removerTratando, salvarTratando, type EntradaRemover } from "./comum.js";
import type { AtorCatalogo, DependenciasCatalogo, Pagina, Paginacao } from "./portas.js";

export interface EntradaCriarOferta {
  contaId: Id;
  nome: string;
  jornada: Jornada;
  aquisicao?: Aquisicao | null;
  requestId: string;
}

export interface EntradaAlterarOferta {
  id: Id;
  nome?: string;
  aquisicao?: Aquisicao | null;
  requestId: string;
}

const NOME_REPETIDO = "Esta conta já tem uma oferta com este nome.";

export class GerenciarOfertas {
  constructor(private readonly deps: DependenciasCatalogo) {}

  async listar(ator: AtorCatalogo, opcoes: Paginacao & { contaId?: Id }): Promise<Resultado<Pagina<Oferta>>> {
    const permitido = this.deps.autorizacao.exigirConfigurar(ator);
    if (!permitido.ok) return permitido;
    return ok(await this.deps.repo.listarOfertas(opcoes));
  }

  async criar(ator: AtorCatalogo, entrada: EntradaCriarOferta): Promise<Resultado<Oferta>> {
    const { deps } = this;
    const permitido = deps.autorizacao.exigirConfigurar(ator);
    if (!permitido.ok) return permitido;
    return deps.uow.executar(async (tx) => {
      const conta = await deps.repo.buscarConta(entrada.contaId, tx);
      if (!conta) return naoEncontrado("Conta não encontrada.");
      const oferta = criarOferta(conta, entrada, deps.relogio);
      if (!oferta.ok) return oferta;
      const salvo = await salvarTratando(() => deps.repo.salvarOferta(tx, oferta.valor), "OFERTA_NOME_REPETIDO", NOME_REPETIDO);
      if (!salvo.ok) return salvo;
      await auditar(deps, tx, ator, ACOES.ofertaCriada, { tipo: "oferta", id: oferta.valor.id }, entrada.requestId, {
        contaId: conta.id,
        jornada: oferta.valor.jornada,
      });
      return ok(oferta.valor);
    });
  }

  async alterar(ator: AtorCatalogo, entrada: EntradaAlterarOferta): Promise<Resultado<Oferta>> {
    const { deps } = this;
    const permitido = deps.autorizacao.exigirConfigurar(ator);
    if (!permitido.ok) return permitido;
    return deps.uow.executar(async (tx) => {
      const atual = await deps.repo.buscarOferta(entrada.id, tx);
      if (!atual) return naoEncontrado("Oferta não encontrada.");
      const nova = alterarOferta(atual, entrada, deps.relogio);
      if (!nova.ok) return nova;
      const salvo = await salvarTratando(() => deps.repo.salvarOferta(tx, nova.valor), "OFERTA_NOME_REPETIDO", NOME_REPETIDO);
      if (!salvo.ok) return salvo;
      await auditar(deps, tx, ator, ACOES.ofertaAlterada, { tipo: "oferta", id: atual.id }, entrada.requestId, {
        aquisicaoAnterior: atual.aquisicao ?? "nenhuma",
        aquisicaoNova: nova.valor.aquisicao ?? "nenhuma",
      });
      return ok(nova.valor);
    });
  }

  async remover(ator: AtorCatalogo, entrada: EntradaRemover): Promise<Resultado<void>> {
    const { deps } = this;
    const permitido = deps.autorizacao.exigirConfigurar(ator);
    if (!permitido.ok) return permitido;
    return deps.uow.executar(async (tx) => {
      const atual = await deps.repo.buscarOferta(entrada.id, tx);
      if (!atual) return naoEncontrado("Oferta não encontrada.");
      const removido = await removerTratando(
        () => deps.repo.removerOferta(tx, atual.id),
        "OFERTA_EM_USO",
        "A oferta tem campanhas ou chaves; remova-as antes.",
      );
      if (!removido.ok) return removido;
      await auditar(deps, tx, ator, ACOES.ofertaRemovida, { tipo: "oferta", id: atual.id }, entrada.requestId);
      return ok(undefined);
    });
  }
}
