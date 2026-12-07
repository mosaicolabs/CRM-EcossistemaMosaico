import {
  novoId,
  ok,
  RelogioFixo,
  type Id,
} from "@mosaico-crm/kernel";
import { OutboxEmMemoria, UnidadeDeTrabalhoEmMemoria } from "@mosaico-crm/kernel/testes";
import {
  AlterarContasDoGestor,
  AlterarPerfil,
  ConvidarUsuario,
  CriarPrimeiroCeo,
  DesativarUsuario,
  ObterUsuarioAtual,
  criarManipuladoresAcesso,
  type EstadoUsuario,
  type Perfil,
  type Usuario,
} from "../../src/modules/acesso/index.js";
import {
  AuditoriaEmMemoria,
  IdentidadeDeTeste,
  RepositorioUsuariosEmMemoria,
} from "../../src/modules/acesso/testes/index.js";

export const INICIO = new Date("2026-12-02T12:00:00.000Z");

/** Monta o módulo `acesso` inteiro com adaptadores em memória. */
export function criarMundo() {
  const relogio = new RelogioFixo(INICIO);
  const outbox = new OutboxEmMemoria();
  const uow = new UnidadeDeTrabalhoEmMemoria(outbox);
  const usuarios = new RepositorioUsuariosEmMemoria();
  const auditoria = new AuditoriaEmMemoria(relogio);
  const identidade = new IdentidadeDeTeste();
  const deps = { uow, usuarios, auditoria, outbox, relogio };
  /** Contas de PARCEIRO que o verificador de contas (o catálogo, na composição real) conhece. */
  const contasExistentes = new Set<Id>();
  /** Contas INTERNAS (a da Mosaico): existem, mas não entram na carteira de gestor de parceiro. */
  const contasInternas = new Set<Id>();
  const verificadorDeContas = {
    conferirCarteira: async (ids: readonly Id[]) => {
      if (!ids.every((id) => contasExistentes.has(id) || contasInternas.has(id))) return "INEXISTENTE" as const;
      return ids.every((id) => contasExistentes.has(id)) ? ("OK" as const) : ("NAO_PARCEIRA" as const);
    },
  };
  const depsComContas = { ...deps, contas: verificadorDeContas };

  async function semear(parcial: {
    perfil: Perfil;
    estado?: EstadoUsuario;
    email?: string;
    idExterno?: string | null;
    contas?: Id[];
    nome?: string;
  }): Promise<Usuario> {
    const estado = parcial.estado ?? "ATIVO";
    const id = novoId();
    const usuario: Usuario = {
      id,
      idExterno: parcial.idExterno === undefined ? `user_${id.slice(0, 8)}` : parcial.idExterno,
      email: parcial.email ?? `${id.slice(0, 8)}@exemplo.test`,
      nome: parcial.nome ?? "Nome de Teste",
      perfil: parcial.perfil,
      estado,
      contasNaCarteira: parcial.contas ?? [],
      criadoEm: INICIO,
      atualizadoEm: INICIO,
    };
    await uow.executar(async (tx) => {
      await usuarios.salvar(tx, usuario);
      return ok(null);
    });
    return usuario;
  }

  return {
    relogio,
    outbox,
    uow,
    usuarios,
    auditoria,
    identidade,
    semear,
    obterUsuarioAtual: new ObterUsuarioAtual(deps),
    convidarUsuario: new ConvidarUsuario(depsComContas),
    alterarPerfil: new AlterarPerfil(depsComContas),
    alterarContas: new AlterarContasDoGestor(depsComContas),
    contasExistentes,
    contasInternas,
    desativarUsuario: new DesativarUsuario(deps),
    criarPrimeiroCeo: new CriarPrimeiroCeo(deps),
    manipuladores: criarManipuladoresAcesso({ usuarios, identidade }),
  };
}

export const REQUEST_ID = "req-teste-1";
