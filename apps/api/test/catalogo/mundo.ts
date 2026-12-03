import { novoId, ok, RelogioFixo, type Id } from "@mosaico-crm/kernel";
import { OutboxEmMemoria, UnidadeDeTrabalhoEmMemoria } from "@mosaico-crm/kernel/testes";
import type { EstadoUsuario, Perfil, Usuario } from "../../src/modules/acesso/index.js";
import { AuditoriaEmMemoria } from "../../src/modules/acesso/testes/index.js";
import {
  AtivarChave,
  AutorizacaoCatalogoPorAcesso,
  GerenciarCampanhas,
  GerenciarChaves,
  GerenciarContas,
  GerenciarLandings,
  GerenciarNichos,
  GerenciarOfertas,
  ResolverChave,
  SemearCatalogo,
  type DependenciasCatalogo,
} from "../../src/modules/catalogo/index.js";
import {
  RepositorioCatalogoEmMemoria,
  VerificadorDeFilaEmMemoria,
} from "../../src/modules/catalogo/testes/index.js";

export const INICIO = new Date("2026-12-03T12:00:00.000Z");
export const REQUEST_ID = "req-catalogo-1";

/** Usuário interno montado à mão (o catálogo só o recebe como ator). */
export function usuario(perfil: Perfil, estado: EstadoUsuario = "ATIVO", contas: Id[] = []): Usuario {
  const id = novoId();
  return {
    id,
    idExterno: `user_${id.slice(0, 8)}`,
    email: `${id.slice(0, 8)}@exemplo.test`,
    nome: "Nome de Teste",
    perfil,
    estado,
    contasNaCarteira: contas,
    criadoEm: INICIO,
    atualizadoEm: INICIO,
  };
}

/** Monta o módulo `catalogo` inteiro com adaptadores em memória. */
export function criarMundoCatalogo() {
  const relogio = new RelogioFixo(INICIO);
  const outbox = new OutboxEmMemoria();
  const uow = new UnidadeDeTrabalhoEmMemoria(outbox);
  const repo = new RepositorioCatalogoEmMemoria();
  const auditoria = new AuditoriaEmMemoria(relogio);
  const verificadorDeFila = new VerificadorDeFilaEmMemoria();
  const deps: DependenciasCatalogo = {
    uow,
    repo,
    auditoria,
    autorizacao: new AutorizacaoCatalogoPorAcesso(),
    verificadorDeFila,
    relogio,
  };
  const ceo = usuario("CEO");

  const contas = new GerenciarContas(deps);
  const ofertas = new GerenciarOfertas(deps);
  const chaves = new GerenciarChaves(deps);

  /** Atalho: conta INTERNA + oferta na jornada pedida + chave INATIVA. */
  async function prepararChave(jornada: "AFILIADO" | "EMPRESA" = "EMPRESA") {
    const conta = await contas.criar(ceo, { tipo: "INTERNA", nome: `Interna ${novoId().slice(0, 6)}`, requestId: REQUEST_ID });
    if (!conta.ok) throw new Error(conta.erro.mensagem);
    const oferta = await ofertas.criar(ceo, {
      contaId: conta.valor.id,
      nome: "Oferta de teste",
      jornada,
      requestId: REQUEST_ID,
    });
    if (!oferta.ok) throw new Error(oferta.erro.mensagem);
    const chave = await chaves.criar(ceo, {
      ofertaId: oferta.valor.id,
      rotulo: "Chave de teste",
      requestId: REQUEST_ID,
    });
    if (!chave.ok) throw new Error(chave.erro.mensagem);
    return { conta: conta.valor, oferta: oferta.valor, chave: chave.valor };
  }

  /** Grava algo direto no repositório, numa transação de teste. */
  async function gravar(fn: Parameters<typeof uow.executar>[0]) {
    return uow.executar(async (tx) => {
      await fn(tx);
      return ok(null);
    });
  }

  return {
    relogio,
    outbox,
    uow,
    repo,
    auditoria,
    verificadorDeFila,
    deps,
    ceo,
    contas,
    ofertas,
    campanhas: new GerenciarCampanhas(deps),
    nichos: new GerenciarNichos(deps),
    landings: new GerenciarLandings(deps),
    chaves,
    ativarChave: new AtivarChave(deps),
    resolverChave: new ResolverChave(deps),
    semear: new SemearCatalogo(deps),
    prepararChave,
    gravar,
  };
}
