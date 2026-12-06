import { falha, novoId, ok, type Id, type Relogio, type Resultado } from "@mosaico-crm/kernel";
import type { Campanha, Nicho } from "./campanha-nicho.js";
import type { ChaveFormulario } from "./chave.js";
import type { Conta } from "./conta.js";
import { validarNome } from "./tipos.js";

/**
 * Página de uma conta. Nesta fase só existe no catálogo (não é publicada): `subdominio` e a
 * chave do formulário. A configuração de medição (`configMedicao`) chega na Fase 5.
 */
export interface Landing {
  id: Id;
  contaId: Id;
  campanhaId: Id | null;
  nichoId: Id | null;
  chaveId: Id | null;
  nome: string;
  /** Só o rótulo (ex.: "canella-dentistas"); o domínio base é PENDENTE até a Fase 5. */
  subdominio: string | null;
  criadoEm: Date;
  atualizadoEm: Date;
}

/** Rótulo DNS: minúsculas, dígitos e hífen, sem hífen nas pontas, até 63 caracteres. */
const FORMATO_SUBDOMINIO = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

export interface VinculosLanding {
  campanha?: Campanha | null;
  nicho?: Nicho | null;
  chave?: ChaveFormulario | null;
}

function validarSubdominio(valor: string | null | undefined): Resultado<string | null> {
  if (valor === undefined || valor === null) return ok(null);
  if (!FORMATO_SUBDOMINIO.test(valor)) return falha("VALIDACAO", "Subdomínio inválido.", { campo: "subdominio" });
  return ok(valor);
}

function validarVinculos(contaId: Id, v: VinculosLanding): Resultado<void> {
  if (v.campanha && v.campanha.contaId !== contaId) {
    return falha("VALIDACAO", "A campanha não é desta conta.", { campo: "campanhaId" });
  }
  if (v.nicho && (!v.campanha || v.nicho.campanhaId !== v.campanha.id)) {
    return falha("VALIDACAO", "O nicho precisa ser da campanha informada.", { campo: "nichoId" });
  }
  if (v.chave && v.chave.contaId !== contaId) {
    return falha("VALIDACAO", "A chave não é desta conta.", { campo: "chaveId" });
  }
  return ok(undefined);
}

export function criarLanding(
  conta: Conta,
  dados: { nome: string; subdominio?: string | null } & VinculosLanding,
  relogio: Relogio,
): Resultado<Landing> {
  const nome = validarNome(dados.nome);
  if (!nome.ok) return nome;
  const subdominio = validarSubdominio(dados.subdominio);
  if (!subdominio.ok) return subdominio;
  const vinculos = validarVinculos(conta.id, dados);
  if (!vinculos.ok) return vinculos;
  const agora = relogio.agora();
  return ok({
    id: novoId(),
    contaId: conta.id,
    campanhaId: dados.campanha?.id ?? null,
    nichoId: dados.nicho?.id ?? null,
    chaveId: dados.chave?.id ?? null,
    nome: nome.valor,
    subdominio: subdominio.valor,
    criadoEm: agora,
    atualizadoEm: agora,
  });
}

/** `chave: null` desvincula; `undefined` mantém. Conta, campanha e nicho não mudam. */
export function alterarLanding(
  landing: Landing,
  dados: { nome?: string; subdominio?: string | null; chave?: ChaveFormulario | null },
  relogio: Relogio,
): Resultado<Landing> {
  let nome = landing.nome;
  if (dados.nome !== undefined) {
    const r = validarNome(dados.nome);
    if (!r.ok) return r;
    nome = r.valor;
  }
  let subdominio = landing.subdominio;
  if (dados.subdominio !== undefined) {
    const r = validarSubdominio(dados.subdominio);
    if (!r.ok) return r;
    subdominio = r.valor;
  }
  let chaveId = landing.chaveId;
  if (dados.chave !== undefined) {
    const r = validarVinculos(landing.contaId, { chave: dados.chave });
    if (!r.ok) return r;
    chaveId = dados.chave?.id ?? null;
  }
  return ok({ ...landing, nome, subdominio, chaveId, atualizadoEm: relogio.agora() });
}
