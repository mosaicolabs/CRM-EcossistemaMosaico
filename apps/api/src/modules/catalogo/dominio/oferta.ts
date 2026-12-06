import { falha, novoId, ok, type Id, type Relogio, type Resultado } from "@mosaico-crm/kernel";
import type { Conta } from "./conta.js";
import { ehAquisicao, ehJornada, validarNome, type Aquisicao, type Jornada } from "./tipos.js";

/** O que a conta vende. A jornada da oferta define a jornada das chaves dela. */
export interface Oferta {
  id: Id;
  contaId: Id;
  nome: string;
  jornada: Jornada;
  /** Só ofertas `EMPRESA` (os serviços Mosaico) têm aquisição; nas outras fica `null`. */
  aquisicao: Aquisicao | null;
  criadoEm: Date;
  atualizadoEm: Date;
}

/** A conta interna atende afiliados e empresas; a conta de parceiro, compradores dele. */
const JORNADAS_POR_TIPO: Record<Conta["tipo"], readonly Jornada[]> = {
  INTERNA: ["AFILIADO", "EMPRESA"],
  PARCEIRO: ["COMPRADOR_PARCEIRO"],
};

function validarAquisicao(jornada: Jornada, aquisicao: Aquisicao | null | undefined): Resultado<Aquisicao | null> {
  if (aquisicao === undefined || aquisicao === null) return ok(null);
  if (!ehAquisicao(aquisicao) || jornada !== "EMPRESA") {
    return falha("VALIDACAO", "Aquisição só vale para serviços (jornada EMPRESA).", { campo: "aquisicao" });
  }
  return ok(aquisicao);
}

export function criarOferta(
  conta: Conta,
  dados: { nome: string; jornada: Jornada; aquisicao?: Aquisicao | null; /** Só o seed fixa o id. */ id?: Id },
  relogio: Relogio,
): Resultado<Oferta> {
  const nome = validarNome(dados.nome);
  if (!nome.ok) return nome;
  if (!ehJornada(dados.jornada) || !JORNADAS_POR_TIPO[conta.tipo].includes(dados.jornada)) {
    return falha("VALIDACAO", "Jornada incompatível com o tipo da conta.", { campo: "jornada" });
  }
  const aquisicao = validarAquisicao(dados.jornada, dados.aquisicao);
  if (!aquisicao.ok) return aquisicao;
  const agora = relogio.agora();
  return ok({
    id: dados.id ?? novoId(),
    contaId: conta.id,
    nome: nome.valor,
    jornada: dados.jornada,
    aquisicao: aquisicao.valor,
    criadoEm: agora,
    atualizadoEm: agora,
  });
}

/** Conta e jornada não mudam: as chaves já criadas copiaram as duas. */
export function alterarOferta(
  oferta: Oferta,
  dados: { nome?: string; aquisicao?: Aquisicao | null },
  relogio: Relogio,
): Resultado<Oferta> {
  let nome = oferta.nome;
  if (dados.nome !== undefined) {
    const r = validarNome(dados.nome);
    if (!r.ok) return r;
    nome = r.valor;
  }
  let aquisicao = oferta.aquisicao;
  if (dados.aquisicao !== undefined) {
    const r = validarAquisicao(oferta.jornada, dados.aquisicao);
    if (!r.ok) return r;
    aquisicao = r.valor;
  }
  return ok({ ...oferta, nome, aquisicao, atualizadoEm: relogio.agora() });
}
