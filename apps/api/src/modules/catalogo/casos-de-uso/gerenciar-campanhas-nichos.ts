import { ok, type Id, type Resultado } from "@mosaico-crm/kernel";
import { ACOES_AUDITORIA_CATALOGO as ACOES } from "../dominio/auditoria.js";
import { criarCampanha, criarNicho, renomear, type Campanha, type Nicho } from "../dominio/campanha-nicho.js";
import { auditar, naoEncontrado, removerTratando, salvarTratando, type EntradaRemover } from "./comum.js";
import type { AtorCatalogo, DependenciasCatalogo, Pagina, Paginacao } from "./portas.js";

export interface EntradaCriarCampanha {
  ofertaId: Id;
  nome: string;
  requestId: string;
}

export interface EntradaCriarNicho {
  campanhaId: Id;
  nome: string;
  requestId: string;
}

export interface EntradaRenomear {
  id: Id;
  nome: string;
  requestId: string;
}

export class GerenciarCampanhas {
  constructor(private readonly deps: DependenciasCatalogo) {}

  async listar(ator: AtorCatalogo, opcoes: Paginacao & { ofertaId?: Id }): Promise<Resultado<Pagina<Campanha>>> {
    const permitido = this.deps.autorizacao.exigirConfigurar(ator);
    if (!permitido.ok) return permitido;
    return ok(await this.deps.repo.listarCampanhas(opcoes));
  }

  async criar(ator: AtorCatalogo, entrada: EntradaCriarCampanha): Promise<Resultado<Campanha>> {
    const { deps } = this;
    const permitido = deps.autorizacao.exigirConfigurar(ator);
    if (!permitido.ok) return permitido;
    return deps.uow.executar(async (tx) => {
      const oferta = await deps.repo.buscarOferta(entrada.ofertaId, tx);
      if (!oferta) return naoEncontrado("Oferta não encontrada.");
      const campanha = criarCampanha(oferta, entrada, deps.relogio);
      if (!campanha.ok) return campanha;
      const salvo = await salvarTratando(
        () => deps.repo.salvarCampanha(tx, campanha.valor),
        "CAMPANHA_NOME_REPETIDO",
        "Esta oferta já tem uma campanha com este nome.",
      );
      if (!salvo.ok) return salvo;
      await auditar(deps, tx, ator, ACOES.campanhaCriada, { tipo: "campanha", id: campanha.valor.id }, entrada.requestId, {
        ofertaId: oferta.id,
      });
      return ok(campanha.valor);
    });
  }

  async alterar(ator: AtorCatalogo, entrada: EntradaRenomear): Promise<Resultado<Campanha>> {
    const { deps } = this;
    const permitido = deps.autorizacao.exigirConfigurar(ator);
    if (!permitido.ok) return permitido;
    return deps.uow.executar(async (tx) => {
      const atual = await deps.repo.buscarCampanha(entrada.id, tx);
      if (!atual) return naoEncontrado("Campanha não encontrada.");
      const nova = renomear(atual, entrada.nome, deps.relogio);
      if (!nova.ok) return nova;
      const salvo = await salvarTratando(
        () => deps.repo.salvarCampanha(tx, nova.valor),
        "CAMPANHA_NOME_REPETIDO",
        "Esta oferta já tem uma campanha com este nome.",
      );
      if (!salvo.ok) return salvo;
      await auditar(deps, tx, ator, ACOES.campanhaAlterada, { tipo: "campanha", id: atual.id }, entrada.requestId);
      return ok(nova.valor);
    });
  }

  async remover(ator: AtorCatalogo, entrada: EntradaRemover): Promise<Resultado<void>> {
    const { deps } = this;
    const permitido = deps.autorizacao.exigirConfigurar(ator);
    if (!permitido.ok) return permitido;
    return deps.uow.executar(async (tx) => {
      const atual = await deps.repo.buscarCampanha(entrada.id, tx);
      if (!atual) return naoEncontrado("Campanha não encontrada.");
      const removido = await removerTratando(
        () => deps.repo.removerCampanha(tx, atual.id),
        "CAMPANHA_EM_USO",
        "A campanha tem nichos, chaves ou landings; remova-os antes.",
      );
      if (!removido.ok) return removido;
      await auditar(deps, tx, ator, ACOES.campanhaRemovida, { tipo: "campanha", id: atual.id }, entrada.requestId);
      return ok(undefined);
    });
  }
}

export class GerenciarNichos {
  constructor(private readonly deps: DependenciasCatalogo) {}

  async listar(ator: AtorCatalogo, opcoes: Paginacao & { campanhaId?: Id }): Promise<Resultado<Pagina<Nicho>>> {
    const permitido = this.deps.autorizacao.exigirConfigurar(ator);
    if (!permitido.ok) return permitido;
    return ok(await this.deps.repo.listarNichos(opcoes));
  }

  async criar(ator: AtorCatalogo, entrada: EntradaCriarNicho): Promise<Resultado<Nicho>> {
    const { deps } = this;
    const permitido = deps.autorizacao.exigirConfigurar(ator);
    if (!permitido.ok) return permitido;
    return deps.uow.executar(async (tx) => {
      const campanha = await deps.repo.buscarCampanha(entrada.campanhaId, tx);
      if (!campanha) return naoEncontrado("Campanha não encontrada.");
      const nicho = criarNicho(campanha, entrada, deps.relogio);
      if (!nicho.ok) return nicho;
      const salvo = await salvarTratando(
        () => deps.repo.salvarNicho(tx, nicho.valor),
        "NICHO_NOME_REPETIDO",
        "Esta campanha já tem um nicho com este nome.",
      );
      if (!salvo.ok) return salvo;
      await auditar(deps, tx, ator, ACOES.nichoCriado, { tipo: "nicho", id: nicho.valor.id }, entrada.requestId, {
        campanhaId: campanha.id,
      });
      return ok(nicho.valor);
    });
  }

  async alterar(ator: AtorCatalogo, entrada: EntradaRenomear): Promise<Resultado<Nicho>> {
    const { deps } = this;
    const permitido = deps.autorizacao.exigirConfigurar(ator);
    if (!permitido.ok) return permitido;
    return deps.uow.executar(async (tx) => {
      const atual = await deps.repo.buscarNicho(entrada.id, tx);
      if (!atual) return naoEncontrado("Nicho não encontrado.");
      const novo = renomear(atual, entrada.nome, deps.relogio);
      if (!novo.ok) return novo;
      const salvo = await salvarTratando(
        () => deps.repo.salvarNicho(tx, novo.valor),
        "NICHO_NOME_REPETIDO",
        "Esta campanha já tem um nicho com este nome.",
      );
      if (!salvo.ok) return salvo;
      await auditar(deps, tx, ator, ACOES.nichoAlterado, { tipo: "nicho", id: atual.id }, entrada.requestId);
      return ok(novo.valor);
    });
  }

  async remover(ator: AtorCatalogo, entrada: EntradaRemover): Promise<Resultado<void>> {
    const { deps } = this;
    const permitido = deps.autorizacao.exigirConfigurar(ator);
    if (!permitido.ok) return permitido;
    return deps.uow.executar(async (tx) => {
      const atual = await deps.repo.buscarNicho(entrada.id, tx);
      if (!atual) return naoEncontrado("Nicho não encontrado.");
      const removido = await removerTratando(
        () => deps.repo.removerNicho(tx, atual.id),
        "NICHO_EM_USO",
        "O nicho tem chaves ou landings; remova-as antes.",
      );
      if (!removido.ok) return removido;
      await auditar(deps, tx, ator, ACOES.nichoRemovido, { tipo: "nicho", id: atual.id }, entrada.requestId);
      return ok(undefined);
    });
  }
}
