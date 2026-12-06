import { ok, type Id, type Resultado, type Transacao } from "@mosaico-crm/kernel";
import { ACOES_AUDITORIA_CATALOGO as ACOES } from "../dominio/auditoria.js";
import {
  CHAVE_INVALIDA,
  FORMATO_VALOR_CHAVE,
  alterarChave,
  ativarChave,
  chavePodeSerRemovida,
  criarChave,
  desativarChave,
  gerarValorChave,
  resolver,
  type ChaveFormulario,
  type ChaveResolvida,
  type ErroChave,
} from "../dominio/chave.js";
import type { EstadoChave } from "../dominio/tipos.js";
import { auditar, naoEncontrado, removerTratando, salvarTratando, type EntradaRemover } from "./comum.js";
import type { AtorCatalogo, DependenciasCatalogo, Pagina, Paginacao } from "./portas.js";

export interface EntradaCriarChave {
  ofertaId: Id;
  rotulo: string;
  campanhaId?: Id | null;
  nichoId?: Id | null;
  filaId?: Id | null;
  requestId: string;
}

export interface EntradaAlterarChave {
  id: Id;
  rotulo?: string;
  filaId?: Id | null;
  requestId: string;
}

export interface EntradaAtivarChave {
  chaveId: Id;
  requestId: string;
}

const ROTULO_REPETIDO = "Esta oferta já tem uma chave com este rótulo.";

/**
 * Grava uma chave nova. Se o valor sorteado colidir (probabilidade desprezível com 192 bits),
 * a unicidade do banco recusa e o pedido volta como CONFLITO; o cliente pode repetir.
 */
export async function gravarChaveNova(
  deps: DependenciasCatalogo,
  tx: Transacao,
  chave: ChaveFormulario,
): Promise<Resultado<void>> {
  return salvarTratando(() => deps.repo.salvarChave(tx, chave), "CHAVE_ROTULO_REPETIDO", ROTULO_REPETIDO);
}

/** Chaves de formulário: criar, alterar (rótulo e fila), desativar e remover. Só o CEO. */
export class GerenciarChaves {
  constructor(private readonly deps: DependenciasCatalogo) {}

  async listar(
    ator: AtorCatalogo,
    opcoes: Paginacao & { ofertaId?: Id; estado?: EstadoChave },
  ): Promise<Resultado<Pagina<ChaveFormulario>>> {
    const permitido = this.deps.autorizacao.exigirConfigurar(ator);
    if (!permitido.ok) return permitido;
    return ok(await this.deps.repo.listarChaves(opcoes));
  }

  async criar(ator: AtorCatalogo, entrada: EntradaCriarChave): Promise<Resultado<ChaveFormulario>> {
    const { deps } = this;
    const permitido = deps.autorizacao.exigirConfigurar(ator);
    if (!permitido.ok) return permitido;
    return deps.uow.executar(async (tx) => {
      const oferta = await deps.repo.buscarOferta(entrada.ofertaId, tx);
      if (!oferta) return naoEncontrado("Oferta não encontrada.");
      let campanha = null;
      if (entrada.campanhaId) {
        campanha = await deps.repo.buscarCampanha(entrada.campanhaId, tx);
        if (!campanha) return naoEncontrado("Campanha não encontrada.");
      }
      let nicho = null;
      if (entrada.nichoId) {
        nicho = await deps.repo.buscarNicho(entrada.nichoId, tx);
        if (!nicho) return naoEncontrado("Nicho não encontrado.");
      }
      const chave = criarChave(
        {
          oferta,
          campanha,
          nicho,
          rotulo: entrada.rotulo,
          filaId: entrada.filaId,
          valor: (deps.gerarValorChave ?? gerarValorChave)(),
        },
        deps.relogio,
      );
      if (!chave.ok) return chave;
      const salvo = await gravarChaveNova(deps, tx, chave.valor);
      if (!salvo.ok) return salvo;
      await auditar(deps, tx, ator, ACOES.chaveCriada, { tipo: "chave_formulario", id: chave.valor.id }, entrada.requestId, {
        ofertaId: oferta.id,
        jornada: chave.valor.jornada,
      });
      return ok(chave.valor);
    });
  }

  async alterar(ator: AtorCatalogo, entrada: EntradaAlterarChave): Promise<Resultado<ChaveFormulario>> {
    const { deps } = this;
    const permitido = deps.autorizacao.exigirConfigurar(ator);
    if (!permitido.ok) return permitido;
    return deps.uow.executar(async (tx) => {
      const atual = await deps.repo.buscarChave(entrada.id, tx);
      if (!atual) return naoEncontrado("Chave não encontrada.");
      const nova = alterarChave(atual, entrada, deps.relogio);
      if (!nova.ok) return nova;
      const salvo = await salvarTratando(() => deps.repo.salvarChave(tx, nova.valor), "CHAVE_ROTULO_REPETIDO", ROTULO_REPETIDO);
      if (!salvo.ok) return salvo;
      await auditar(deps, tx, ator, ACOES.chaveAlterada, { tipo: "chave_formulario", id: atual.id }, entrada.requestId, {
        filaAnterior: atual.filaId ?? "nenhuma",
        filaNova: nova.valor.filaId ?? "nenhuma",
      });
      return ok(nova.valor);
    });
  }

  async desativar(ator: AtorCatalogo, entrada: EntradaRemover): Promise<Resultado<ChaveFormulario>> {
    const { deps } = this;
    const permitido = deps.autorizacao.exigirConfigurar(ator);
    if (!permitido.ok) return permitido;
    return deps.uow.executar(async (tx) => {
      const atual = await deps.repo.buscarChave(entrada.id, tx);
      if (!atual) return naoEncontrado("Chave não encontrada.");
      const inativa = desativarChave(atual, deps.relogio);
      if (!inativa.ok) return inativa;
      await deps.repo.salvarChave(tx, inativa.valor);
      await auditar(deps, tx, ator, ACOES.chaveDesativada, { tipo: "chave_formulario", id: atual.id }, entrada.requestId);
      return ok(inativa.valor);
    });
  }

  async remover(ator: AtorCatalogo, entrada: EntradaRemover): Promise<Resultado<void>> {
    const { deps } = this;
    const permitido = deps.autorizacao.exigirConfigurar(ator);
    if (!permitido.ok) return permitido;
    return deps.uow.executar(async (tx) => {
      const atual = await deps.repo.buscarChave(entrada.id, tx);
      if (!atual) return naoEncontrado("Chave não encontrada.");
      const pode = chavePodeSerRemovida(atual);
      if (!pode.ok) return pode;
      const removido = await removerTratando(
        () => deps.repo.removerChave(tx, atual.id),
        "CHAVE_VINCULADA_LANDING",
        "A chave está vinculada a uma landing; desvincule antes.",
      );
      if (!removido.ok) return removido;
      await auditar(deps, tx, ator, ACOES.chaveRemovida, { tipo: "chave_formulario", id: atual.id }, entrada.requestId);
      return ok(undefined);
    });
  }
}

/**
 * `Catalogo.ativarChave(ator, chaveId)`: só com fila que tenha responsável ativo e atenda a jornada
 * e a conta da chave, conferido pela porta `VerificadorDeFila` (módulo `atendimento`) dentro da
 * mesma transação.
 */
export class AtivarChave {
  constructor(private readonly deps: DependenciasCatalogo) {}

  async executar(ator: AtorCatalogo, entrada: EntradaAtivarChave): Promise<Resultado<ChaveFormulario>> {
    const { deps } = this;
    const permitido = deps.autorizacao.exigirConfigurar(ator);
    if (!permitido.ok) return permitido;
    return deps.uow.executar(async (tx) => {
      const atual = await deps.repo.buscarChave(entrada.chaveId, tx);
      if (!atual) return naoEncontrado("Chave não encontrada.");
      const temResponsavel =
        atual.estado === "INATIVA" && atual.filaId !== null
          ? await deps.verificadorDeFila.temResponsavelAtivo(
              atual.filaId,
              { jornada: atual.jornada, contaId: atual.contaId },
              tx,
            )
          : false;
      const ativa = ativarChave(atual, temResponsavel, deps.relogio);
      if (!ativa.ok) return ativa;
      await deps.repo.salvarChave(tx, ativa.valor);
      await auditar(deps, tx, ator, ACOES.chaveAtivada, { tipo: "chave_formulario", id: atual.id }, entrada.requestId, {
        filaId: atual.filaId ?? "nenhuma",
      });
      return ok(ativa.valor);
    });
  }
}

/**
 * `Catalogo.resolverChave(chave)`: usado pela captação (porta pública). Sem autorização de
 * usuário (quem chama é o formulário); sem log do valor. Valor fora do formato nem chega ao banco.
 * Aceita `tx` para a captação resolver dentro da própria unidade de trabalho.
 */
export class ResolverChave {
  constructor(private readonly deps: Pick<DependenciasCatalogo, "repo">) {}

  async executar(valor: string, tx?: Transacao): Promise<Resultado<ChaveResolvida, ErroChave>> {
    if (typeof valor !== "string" || !FORMATO_VALOR_CHAVE.test(valor)) return CHAVE_INVALIDA;
    const chave = await this.deps.repo.buscarChavePorValor(valor, tx);
    if (!chave) return CHAVE_INVALIDA;
    return resolver(chave);
  }
}
