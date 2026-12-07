import {
  AQUISICOES_API,
  CATEGORIAS_BASE_API,
  CODIGOS_FRENTE_API,
  JORNADAS_API,
  NIVEIS_PORTAL_API,
  PERFIS_API,
  TIPOS_CONTA_API,
} from "@mosaico-crm/contracts";
import type { OpcaoSelecao } from "../../componentes/campos";

/** Rótulos em português dos valores fixos dos contratos. */
export const ROTULOS = {
  tipoConta: { INTERNA: "Interna (Mosaico)", PARCEIRO: "Parceiro" },
  nivelPortal: { "1_AGREGADO": "Nível 1: números agregados", "2_LISTA": "Nível 2: lista", "3_STATUS": "Nível 3: status" },
  jornada: { AFILIADO: "Afiliado (Renda Mosaico)", EMPRESA: "Empresa (serviços)", COMPRADOR_PARCEIRO: "Comprador de parceiro" },
  aquisicao: { ATIVA: "Ativa", PASSIVA: "Passiva" },
  categoriaBase: { NOVO: "Novo", EM_ANDAMENTO: "Em andamento", GANHO: "Ganho", PERDIDO: "Perdido" },
  perfil: { CEO: "CEO", GESTOR_PARCEIRO: "Gestor de parceiro", GESTOR_AFILIADOS: "Gestor de afiliados", ATENDENTE: "Atendente" },
  /** Frente da Renda Mosaico: nome tipográfico, sem logo de parceiro (ECOSSISTEMA §2). */
  codigoFrente: { radio: "Rádio 88 FM", canella: "Canella & Santos", avenos: "AVENOS", free: "Free Automóveis", bravite: "Bravite Tech" },
} as const;

function opcoes<K extends string>(valores: readonly K[], rotulos: Record<K, string>): OpcaoSelecao[] {
  return valores.map((valor) => ({ valor, rotulo: rotulos[valor] }));
}

export const OPCOES = {
  tipoConta: opcoes(TIPOS_CONTA_API, ROTULOS.tipoConta),
  nivelPortal: opcoes(NIVEIS_PORTAL_API, ROTULOS.nivelPortal),
  jornada: opcoes(JORNADAS_API, ROTULOS.jornada),
  aquisicao: opcoes(AQUISICOES_API, ROTULOS.aquisicao),
  categoriaBase: opcoes(CATEGORIAS_BASE_API, ROTULOS.categoriaBase),
  perfil: opcoes(PERFIS_API, ROTULOS.perfil),
  codigoFrente: opcoes(CODIGOS_FRENTE_API, ROTULOS.codigoFrente),
};

/** Rótulo de um valor fixo; `null` vira traço (sem dado não é zero nem "nenhum"). */
export function rotulo<K extends string>(mapa: Record<K, string>, valor: K | null): string {
  return valor === null ? "—" : mapa[valor];
}
