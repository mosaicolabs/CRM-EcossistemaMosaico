import { conflito, ehId, falha, type Id, novoId, ok, type Relogio, type Resultado } from "@mosaico-crm/kernel";
import { ehPerfil, type EstadoUsuario, type Perfil } from "./perfil.js";

export interface Usuario {
  id: Id;
  /** Id da identidade no provedor (Clerk). `null` enquanto CONVIDADO. */
  idExterno: string | null;
  /** Sempre em minúsculas e sem espaços nas pontas. */
  email: string;
  nome: string;
  perfil: Perfil;
  estado: EstadoUsuario;
  /** Carteira de contas. Só o GESTOR_PARCEIRO usa; os demais perfis têm lista vazia. */
  contasNaCarteira: Id[];
  criadoEm: Date;
  atualizadoEm: Date;
}

export interface DadosNovoUsuario {
  email: string;
  nome: string;
  perfil: Perfil;
  contas?: readonly Id[];
}

const FORMATO_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LIMITE_EMAIL = 254;
const LIMITE_NOME = 120;

export function normalizarEmail(email: string): string {
  return email.trim().toLowerCase();
}

function validarEmail(email: string): Resultado<string> {
  const normalizado = normalizarEmail(email);
  if (normalizado.length > LIMITE_EMAIL || !FORMATO_EMAIL.test(normalizado)) {
    return falha("VALIDACAO", "E-mail inválido.", { campo: "email" });
  }
  return ok(normalizado);
}

function validarContas(perfil: Perfil, contas: readonly Id[] | undefined): Resultado<Id[]> {
  if (perfil !== "GESTOR_PARCEIRO") return ok([]);
  const lista = contas ?? [];
  if (!lista.every((c) => ehId(c))) {
    return falha("VALIDACAO", "Conta inválida na carteira.", { campo: "contas" });
  }
  return ok([...new Set(lista)]);
}

/** Cria um usuário no estado CONVIDADO, ainda sem identidade vinculada. */
export function criarConvidado(dados: DadosNovoUsuario, relogio: Relogio): Resultado<Usuario> {
  const email = validarEmail(dados.email);
  if (!email.ok) return email;
  const nome = dados.nome.trim();
  if (nome.length === 0 || nome.length > LIMITE_NOME) {
    return falha("VALIDACAO", "Nome inválido.", { campo: "nome" });
  }
  if (!ehPerfil(dados.perfil)) return falha("VALIDACAO", "Perfil inválido.", { campo: "perfil" });
  const contas = validarContas(dados.perfil, dados.contas);
  if (!contas.ok) return contas;
  const agora = relogio.agora();
  return ok({
    id: novoId(),
    idExterno: null,
    email: email.valor,
    nome,
    perfil: dados.perfil,
    estado: "CONVIDADO",
    contasNaCarteira: contas.valor,
    criadoEm: agora,
    atualizadoEm: agora,
  });
}

/** Vincula a identidade do provedor ao convidado e o ativa. */
export function vincularIdentidade(
  usuario: Usuario,
  idExterno: string,
  relogio: Relogio,
): Resultado<Usuario> {
  if (usuario.estado !== "CONVIDADO") {
    return conflito("USUARIO_NAO_CONVIDADO", "Só um usuário convidado pode ser vinculado.");
  }
  return ok({ ...usuario, idExterno, estado: "ATIVO", atualizadoEm: relogio.agora() });
}

export function trocarPerfil(
  usuario: Usuario,
  perfil: Perfil,
  contas: readonly Id[] | undefined,
  relogio: Relogio,
): Resultado<Usuario> {
  if (!ehPerfil(perfil)) return falha("VALIDACAO", "Perfil inválido.", { campo: "perfil" });
  if (usuario.estado === "INATIVO") {
    return conflito("USUARIO_INATIVO_PERFIL", "Usuário inativo não pode mudar de perfil.");
  }
  const carteira = validarContas(perfil, contas);
  if (!carteira.ok) return carteira;
  return ok({ ...usuario, perfil, contasNaCarteira: carteira.valor, atualizadoEm: relogio.agora() });
}

/** Troca só a carteira de contas. Só o GESTOR_PARCEIRO tem carteira; usuário inativo não muda. */
export function definirCarteira(usuario: Usuario, contas: readonly Id[], relogio: Relogio): Resultado<Usuario> {
  if (usuario.perfil !== "GESTOR_PARCEIRO") {
    return conflito("CARTEIRA_SO_GESTOR_PARCEIRO", "Só o gestor de parceiro tem carteira de contas.");
  }
  if (usuario.estado === "INATIVO") return conflito("USUARIO_INATIVO_CARTEIRA", "Usuário inativo não pode mudar de carteira.");
  const carteira = validarContas(usuario.perfil, contas);
  if (!carteira.ok) return carteira;
  return ok({ ...usuario, contasNaCarteira: carteira.valor, atualizadoEm: relogio.agora() });
}

export function desativarUsuario(usuario: Usuario, relogio: Relogio): Resultado<Usuario> {
  if (usuario.estado === "INATIVO") return conflito("USUARIO_JA_INATIVO", "Usuário já está inativo.");
  return ok({ ...usuario, estado: "INATIVO", atualizadoEm: relogio.agora() });
}

/** Um CEO ativo é o que sustenta a administração do sistema. */
export function ehCeoAtivo(usuario: Usuario): boolean {
  return usuario.perfil === "CEO" && usuario.estado === "ATIVO";
}
