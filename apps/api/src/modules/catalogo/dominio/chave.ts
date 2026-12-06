import { conflito, type ErroDeDominio, falha, type Id, novoId, ok, type Relogio, type Resultado } from "@mosaico-crm/kernel";
import type { Campanha, Nicho } from "./campanha-nicho.js";
import type { Oferta } from "./oferta.js";
import type { EstadoChave, Jornada } from "./tipos.js";

/**
 * Identifica a origem de um envio. Define jornada, conta, oferta, campanha?, nicho? e fila.
 * O `valor` é o que vai no formulário: aleatório, opaco, gerado aqui, nunca registrado em log
 * nem na auditoria. Jornada e conta são copiadas da oferta na criação e não mudam.
 */
export interface ChaveFormulario {
  id: Id;
  valor: string;
  /** Texto interno para o CEO reconhecer a chave (ex.: "Site Mosaico · Renda Mosaico"). */
  rotulo: string;
  jornada: Jornada;
  contaId: Id;
  ofertaId: Id;
  campanhaId: Id | null;
  nichoId: Id | null;
  /** Fila do módulo `atendimento`. `null` enquanto ninguém a escolheu (a chave fica INATIVA). */
  filaId: Id | null;
  estado: EstadoChave;
  /** Primeira ativação. Chave que já foi ativada pode ter recebido leads: não é removida. */
  ativadaEm: Date | null;
  criadoEm: Date;
  atualizadoEm: Date;
}

/** O que a captação recebe ao resolver uma chave ATIVA. */
export interface ChaveResolvida {
  chaveId: Id;
  jornada: Jornada;
  contaId: Id;
  ofertaId: Id;
  campanhaId: Id | null;
  nichoId: Id | null;
  filaId: Id;
}

export type ErroChave = ErroDeDominio & { codigo: "CHAVE_INVALIDA" | "CHAVE_INATIVA" };

/** `cf_` + 24 bytes aleatórios em base64url (32 caracteres). */
export const FORMATO_VALOR_CHAVE = /^cf_[A-Za-z0-9_-]{32}$/;
const BYTES_DO_VALOR = 24;
const LIMITE_ROTULO = 120;

/** Valor novo de chave, de fonte criptográfica (`crypto.getRandomValues`), sem relação com o id. */
export function gerarValorChave(): string {
  const bytes = new Uint8Array(BYTES_DO_VALOR);
  globalThis.crypto.getRandomValues(bytes);
  let binario = "";
  for (const b of bytes) binario += String.fromCharCode(b);
  const base64url = btoa(binario).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `cf_${base64url}`;
}

function validarRotulo(rotulo: string): Resultado<string> {
  const limpo = rotulo.trim();
  if (limpo.length === 0 || limpo.length > LIMITE_ROTULO) {
    return falha("VALIDACAO", "Rótulo inválido.", { campo: "rotulo" });
  }
  return ok(limpo);
}

export function criarChave(
  dados: {
    oferta: Oferta;
    campanha?: Campanha | null;
    nicho?: Nicho | null;
    rotulo: string;
    filaId?: Id | null;
    valor: string;
    /** Só o seed fixa o id. */
    id?: Id;
  },
  relogio: Relogio,
): Resultado<ChaveFormulario> {
  const { oferta, campanha, nicho } = dados;
  const rotulo = validarRotulo(dados.rotulo);
  if (!rotulo.ok) return rotulo;
  if (!FORMATO_VALOR_CHAVE.test(dados.valor)) return falha("INTERNO", "Valor de chave fora do formato.");
  if (campanha && campanha.ofertaId !== oferta.id) {
    return falha("VALIDACAO", "A campanha não é desta oferta.", { campo: "campanhaId" });
  }
  if (nicho && (!campanha || nicho.campanhaId !== campanha.id)) {
    return falha("VALIDACAO", "O nicho precisa ser da campanha informada.", { campo: "nichoId" });
  }
  const agora = relogio.agora();
  return ok({
    id: dados.id ?? novoId(),
    valor: dados.valor,
    rotulo: rotulo.valor,
    // A jornada vem SEMPRE da oferta; quem cria a chave não escolhe.
    jornada: oferta.jornada,
    contaId: oferta.contaId,
    ofertaId: oferta.id,
    campanhaId: campanha?.id ?? null,
    nichoId: nicho?.id ?? null,
    filaId: dados.filaId ?? null,
    estado: "INATIVA",
    ativadaEm: null,
    criadoEm: agora,
    atualizadoEm: agora,
  });
}

export function alterarChave(
  chave: ChaveFormulario,
  dados: { rotulo?: string; filaId?: Id | null },
  relogio: Relogio,
): Resultado<ChaveFormulario> {
  let rotulo = chave.rotulo;
  if (dados.rotulo !== undefined) {
    const r = validarRotulo(dados.rotulo);
    if (!r.ok) return r;
    rotulo = r.valor;
  }
  let filaId = chave.filaId;
  if (dados.filaId !== undefined && dados.filaId !== chave.filaId) {
    // Trocar a fila de uma chave ativa mandaria leads para uma fila sem a checagem de responsável.
    if (chave.estado === "ATIVA") return conflito("CHAVE_ATIVA_TROCAR_FILA", "Desative a chave antes de trocar a fila.");
    filaId = dados.filaId;
  }
  return ok({ ...chave, rotulo, filaId, atualizadoEm: relogio.agora() });
}

/**
 * Ativa a chave. `filaTemResponsavelAtivo` vem da porta `VerificadorDeFila` (módulo `atendimento`).
 * Sem fila, ou com fila sem responsável ativo, o erro é `FILA_SEM_RESPONSAVEL`.
 */
export function ativarChave(
  chave: ChaveFormulario,
  filaTemResponsavelAtivo: boolean,
  relogio: Relogio,
): Resultado<ChaveFormulario> {
  if (chave.estado === "ATIVA") return conflito("CHAVE_JA_ATIVA", "A chave já está ativa.");
  if (chave.filaId === null || !filaTemResponsavelAtivo) {
    return falha(
      "FILA_SEM_RESPONSAVEL",
      "A chave só pode ser ativada com uma fila que tenha responsável ativo.",
    );
  }
  const agora = relogio.agora();
  return ok({ ...chave, estado: "ATIVA", ativadaEm: chave.ativadaEm ?? agora, atualizadoEm: agora });
}

export function desativarChave(chave: ChaveFormulario, relogio: Relogio): Resultado<ChaveFormulario> {
  if (chave.estado === "INATIVA") return conflito("CHAVE_JA_INATIVA", "A chave já está inativa.");
  return ok({ ...chave, estado: "INATIVA", atualizadoEm: relogio.agora() });
}

/** Chave que nunca foi ativada não recebeu leads: pode sair do catálogo. */
export function chavePodeSerRemovida(chave: ChaveFormulario): Resultado<void> {
  if (chave.estado === "ATIVA" || chave.ativadaEm !== null) {
    return conflito("CHAVE_NO_HISTORICO", "Chave que já foi ativada fica no histórico; desative-a em vez de remover.");
  }
  return ok(undefined);
}

export function resolver(chave: ChaveFormulario): Resultado<ChaveResolvida, ErroChave> {
  if (chave.estado !== "ATIVA" || chave.filaId === null) {
    return { ok: false, erro: { codigo: "CHAVE_INATIVA", mensagem: "Chave de formulário inativa." } };
  }
  return ok({
    chaveId: chave.id,
    jornada: chave.jornada,
    contaId: chave.contaId,
    ofertaId: chave.ofertaId,
    campanhaId: chave.campanhaId,
    nichoId: chave.nichoId,
    filaId: chave.filaId,
  });
}

export const CHAVE_INVALIDA: { ok: false; erro: ErroChave } = {
  ok: false,
  erro: { codigo: "CHAVE_INVALIDA", mensagem: "Chave de formulário inválida." },
};
