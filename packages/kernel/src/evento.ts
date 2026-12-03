import { novoId, type Id } from "./id.js";
import type { Relogio } from "./relogio.js";

export interface EventoDeDominio<D = unknown> {
  id: Id;
  tipo: string;
  versao: number;
  ocorridoEm: Date;
  dados: D;
}

export function criarEvento<D>(
  tipo: string,
  dados: D,
  relogio: Relogio,
  versao = 1,
): EventoDeDominio<D> {
  return { id: novoId(), tipo, versao, ocorridoEm: relogio.agora(), dados };
}
