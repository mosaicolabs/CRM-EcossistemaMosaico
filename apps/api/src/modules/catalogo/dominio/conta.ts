import { falha, novoId, ok, type Id, type Relogio, type Resultado } from "@mosaico-crm/kernel";
import {
  ehCodigoFrente,
  ehNivelPortal,
  ehTipoConta,
  validarNome,
  type CodigoFrente,
  type NivelPortal,
  type TipoConta,
} from "./tipos.js";

/**
 * Dono comercial no catálogo. Além do nome, nada é inventado: `nivelPortal` fica `null`
 * (PENDENTE) até o CEO escolher, e a conta INTERNA nunca tem portal.
 */
export interface Conta {
  id: Id;
  tipo: TipoConta;
  nome: string;
  nivelPortal: NivelPortal | null;
  /** Frente da Renda Mosaico (só conta PARCEIRO). `null` até o CEO ligar. */
  codigoFrente: CodigoFrente | null;
  criadoEm: Date;
  atualizadoEm: Date;
}

/** Frente: opcional, só para conta de parceiro, e de uma lista fechada (plano 004, D9). */
function validarFrente(tipo: TipoConta, frente: CodigoFrente | null | undefined): Resultado<CodigoFrente | null> {
  if (frente === undefined || frente === null) return ok(null);
  if (!ehCodigoFrente(frente)) return falha("VALIDACAO", "Código de frente inválido.", { campo: "codigoFrente" });
  if (tipo === "INTERNA") return falha("VALIDACAO", "A conta interna não tem frente.", { campo: "codigoFrente" });
  return ok(frente);
}

function validarNivel(tipo: TipoConta, nivel: NivelPortal | null | undefined): Resultado<NivelPortal | null> {
  if (nivel === undefined || nivel === null) return ok(null);
  if (!ehNivelPortal(nivel)) return falha("VALIDACAO", "Nível de portal inválido.", { campo: "nivelPortal" });
  if (tipo === "INTERNA") {
    return falha("VALIDACAO", "A conta interna não tem portal.", { campo: "nivelPortal" });
  }
  return ok(nivel);
}

export function criarConta(
  dados: {
    tipo: TipoConta;
    nome: string;
    nivelPortal?: NivelPortal | null;
    codigoFrente?: CodigoFrente | null;
    /** Só o seed fixa o id. */
    id?: Id;
  },
  relogio: Relogio,
): Resultado<Conta> {
  if (!ehTipoConta(dados.tipo)) return falha("VALIDACAO", "Tipo de conta inválido.", { campo: "tipo" });
  const nome = validarNome(dados.nome);
  if (!nome.ok) return nome;
  const nivel = validarNivel(dados.tipo, dados.nivelPortal);
  if (!nivel.ok) return nivel;
  const frente = validarFrente(dados.tipo, dados.codigoFrente);
  if (!frente.ok) return frente;
  const agora = relogio.agora();
  return ok({
    id: dados.id ?? novoId(),
    tipo: dados.tipo,
    nome: nome.valor,
    nivelPortal: nivel.valor,
    codigoFrente: frente.valor,
    criadoEm: agora,
    atualizadoEm: agora,
  });
}

/** O tipo não muda depois de criado: ofertas e chaves dependem dele. */
export function alterarConta(
  conta: Conta,
  dados: { nome?: string; nivelPortal?: NivelPortal | null; codigoFrente?: CodigoFrente | null },
  relogio: Relogio,
): Resultado<Conta> {
  let nome = conta.nome;
  if (dados.nome !== undefined) {
    const r = validarNome(dados.nome);
    if (!r.ok) return r;
    nome = r.valor;
  }
  let nivelPortal = conta.nivelPortal;
  if (dados.nivelPortal !== undefined) {
    const r = validarNivel(conta.tipo, dados.nivelPortal);
    if (!r.ok) return r;
    nivelPortal = r.valor;
  }
  let codigoFrente = conta.codigoFrente;
  if (dados.codigoFrente !== undefined) {
    const r = validarFrente(conta.tipo, dados.codigoFrente);
    if (!r.ok) return r;
    codigoFrente = r.valor;
  }
  return ok({ ...conta, nome, nivelPortal, codigoFrente, atualizadoEm: relogio.agora() });
}

export function contaTemPortal(conta: Conta): boolean {
  return conta.tipo === "PARCEIRO" && conta.nivelPortal !== null;
}
