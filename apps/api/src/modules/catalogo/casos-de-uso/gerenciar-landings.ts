import { ok, type Id, type Resultado, type Transacao } from "@mosaico-crm/kernel";
import { ACOES_AUDITORIA_CATALOGO as ACOES } from "../dominio/auditoria.js";
import type { Campanha, Nicho } from "../dominio/campanha-nicho.js";
import type { ChaveFormulario } from "../dominio/chave.js";
import { alterarLanding, criarLanding, type Landing } from "../dominio/landing.js";
import { auditar, naoEncontrado, removerTratando, salvarTratando, type EntradaRemover } from "./comum.js";
import type { AtorCatalogo, DependenciasCatalogo, Pagina, Paginacao } from "./portas.js";

export interface EntradaCriarLanding {
  contaId: Id;
  nome: string;
  subdominio?: string | null;
  campanhaId?: Id | null;
  nichoId?: Id | null;
  chaveId?: Id | null;
  requestId: string;
}

export interface EntradaAlterarLanding {
  id: Id;
  nome?: string;
  subdominio?: string | null;
  chaveId?: Id | null;
  requestId: string;
}

const REPETIDA = "Já existe uma landing com este nome nesta conta ou com este subdomínio.";

type Busca<T> = { ok: true; valor: T | null } | { ok: false; erro: ReturnType<typeof naoEncontrado>["erro"] };

/** Busca um vínculo opcional: `undefined`/`null` não buscam; id inexistente é NAO_ENCONTRADO. */
async function buscarOpcional<T>(
  id: Id | null | undefined,
  buscar: (id: Id, tx: Transacao) => Promise<T | null>,
  tx: Transacao,
  mensagem: string,
): Promise<Busca<T>> {
  if (id === undefined || id === null) return { ok: true, valor: null };
  const item = await buscar(id, tx);
  return item ? { ok: true, valor: item } : naoEncontrado(mensagem);
}

export class GerenciarLandings {
  constructor(private readonly deps: DependenciasCatalogo) {}

  async listar(ator: AtorCatalogo, opcoes: Paginacao & { contaId?: Id }): Promise<Resultado<Pagina<Landing>>> {
    const permitido = this.deps.autorizacao.exigirConfigurar(ator);
    if (!permitido.ok) return permitido;
    return ok(await this.deps.repo.listarLandings(opcoes));
  }

  async criar(ator: AtorCatalogo, entrada: EntradaCriarLanding): Promise<Resultado<Landing>> {
    const { deps } = this;
    const permitido = deps.autorizacao.exigirConfigurar(ator);
    if (!permitido.ok) return permitido;
    return deps.uow.executar(async (tx) => {
      const conta = await deps.repo.buscarConta(entrada.contaId, tx);
      if (!conta) return naoEncontrado("Conta não encontrada.");
      const campanha = await buscarOpcional<Campanha>(
        entrada.campanhaId, (id, t) => deps.repo.buscarCampanha(id, t), tx, "Campanha não encontrada.");
      if (!campanha.ok) return campanha;
      const nicho = await buscarOpcional<Nicho>(
        entrada.nichoId, (id, t) => deps.repo.buscarNicho(id, t), tx, "Nicho não encontrado.");
      if (!nicho.ok) return nicho;
      const chave = await buscarOpcional<ChaveFormulario>(
        entrada.chaveId, (id, t) => deps.repo.buscarChave(id, t), tx, "Chave não encontrada.");
      if (!chave.ok) return chave;
      const landing = criarLanding(
        conta,
        {
          nome: entrada.nome,
          subdominio: entrada.subdominio,
          campanha: campanha.valor,
          nicho: nicho.valor,
          chave: chave.valor,
        },
        deps.relogio,
      );
      if (!landing.ok) return landing;
      const salvo = await salvarTratando(() => deps.repo.salvarLanding(tx, landing.valor), "LANDING_REPETIDA", REPETIDA);
      if (!salvo.ok) return salvo;
      await auditar(deps, tx, ator, ACOES.landingCriada, { tipo: "landing", id: landing.valor.id }, entrada.requestId, {
        contaId: conta.id,
      });
      return ok(landing.valor);
    });
  }

  async alterar(ator: AtorCatalogo, entrada: EntradaAlterarLanding): Promise<Resultado<Landing>> {
    const { deps } = this;
    const permitido = deps.autorizacao.exigirConfigurar(ator);
    if (!permitido.ok) return permitido;
    return deps.uow.executar(async (tx) => {
      const atual = await deps.repo.buscarLanding(entrada.id, tx);
      if (!atual) return naoEncontrado("Landing não encontrada.");
      let chave: ChaveFormulario | null | undefined;
      if (entrada.chaveId !== undefined) {
        const busca = await buscarOpcional<ChaveFormulario>(
          entrada.chaveId, (id, t) => deps.repo.buscarChave(id, t), tx, "Chave não encontrada.");
        if (!busca.ok) return busca;
        chave = busca.valor;
      }
      const nova = alterarLanding(
        atual,
        { nome: entrada.nome, subdominio: entrada.subdominio, chave },
        deps.relogio,
      );
      if (!nova.ok) return nova;
      const salvo = await salvarTratando(() => deps.repo.salvarLanding(tx, nova.valor), "LANDING_REPETIDA", REPETIDA);
      if (!salvo.ok) return salvo;
      await auditar(deps, tx, ator, ACOES.landingAlterada, { tipo: "landing", id: atual.id }, entrada.requestId);
      return ok(nova.valor);
    });
  }

  async remover(ator: AtorCatalogo, entrada: EntradaRemover): Promise<Resultado<void>> {
    const { deps } = this;
    const permitido = deps.autorizacao.exigirConfigurar(ator);
    if (!permitido.ok) return permitido;
    return deps.uow.executar(async (tx) => {
      const atual = await deps.repo.buscarLanding(entrada.id, tx);
      if (!atual) return naoEncontrado("Landing não encontrada.");
      const removido = await removerTratando(() => deps.repo.removerLanding(tx, atual.id), "LANDING_EM_USO", "A landing não pode ser removida.");
      if (!removido.ok) return removido;
      await auditar(deps, tx, ator, ACOES.landingRemovida, { tipo: "landing", id: atual.id }, entrada.requestId);
      return ok(undefined);
    });
  }
}
