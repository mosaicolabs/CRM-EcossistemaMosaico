import { novoId, ok, type Id, type Relogio, type Resultado } from "@mosaico-crm/kernel";
import type { Oferta } from "./oferta.js";
import { validarNome } from "./tipos.js";

/** Campanha do catálogo, sempre de uma oferta. Os vínculos com o Meta chegam na Fase 6. */
export interface Campanha {
  id: Id;
  contaId: Id;
  ofertaId: Id;
  nome: string;
  criadoEm: Date;
  atualizadoEm: Date;
}

/** Público da campanha (ex.: "Dentistas"). */
export interface Nicho {
  id: Id;
  campanhaId: Id;
  nome: string;
  criadoEm: Date;
  atualizadoEm: Date;
}

export function criarCampanha(oferta: Oferta, dados: { nome: string }, relogio: Relogio): Resultado<Campanha> {
  const nome = validarNome(dados.nome);
  if (!nome.ok) return nome;
  const agora = relogio.agora();
  return ok({
    id: novoId(),
    contaId: oferta.contaId,
    ofertaId: oferta.id,
    nome: nome.valor,
    criadoEm: agora,
    atualizadoEm: agora,
  });
}

export function criarNicho(campanha: Campanha, dados: { nome: string }, relogio: Relogio): Resultado<Nicho> {
  const nome = validarNome(dados.nome);
  if (!nome.ok) return nome;
  const agora = relogio.agora();
  return ok({ id: novoId(), campanhaId: campanha.id, nome: nome.valor, criadoEm: agora, atualizadoEm: agora });
}

export function renomear<T extends { nome: string; atualizadoEm: Date }>(
  item: T,
  nome: string,
  relogio: Relogio,
): Resultado<T> {
  const r = validarNome(nome);
  if (!r.ok) return r;
  return ok({ ...item, nome: r.valor, atualizadoEm: relogio.agora() });
}
