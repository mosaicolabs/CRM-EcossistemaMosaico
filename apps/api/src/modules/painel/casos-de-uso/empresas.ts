import type { RespostaListaEmpresas, ResumoEmpresa, ResumoEmpresaDetalhe } from "@mosaico-crm/contracts";
import { falha, ok, type Id, type Resultado } from "@mosaico-crm/kernel";
import {
  jornadasDaEmpresa,
  resolverEscopoEmpresas,
  veAfiliadosDaEmpresa,
  type AtorPainel,
  type EscopoEmpresas,
} from "../dominio/escopo.js";
import type { DependenciasEmpresas, LinhaEmpresaLida } from "./portas.js";

/**
 * Empresas do portfólio (plano 004, Tarefa H): cartões e detalhe com as contagens de cada
 * jornada. O escopo decide quais jornadas e quais campos saem (D10); empresa fora da carteira do
 * gestor de parceiro responde `NAO_ENCONTRADO`, como o resto do painel.
 */
export class Empresas {
  constructor(private readonly deps: DependenciasEmpresas) {}

  async listar(ator: AtorPainel): Promise<Resultado<RespostaListaEmpresas>> {
    const escopo = resolverEscopoEmpresas(ator);
    if (!escopo.ok) return escopo;
    const linhas = await this.deps.leitor.listar({ escopo: escopo.valor });
    const itens = linhas.map((l) => resumo(l, escopo.valor));
    return ok({ itens, total: itens.length });
  }

  async obter(ator: AtorPainel, contaId: Id): Promise<Resultado<ResumoEmpresaDetalhe>> {
    const escopo = resolverEscopoEmpresas(ator);
    if (!escopo.ok) return escopo;
    const linha = await this.deps.leitor.obter({ escopo: escopo.valor, contaId });
    if (!linha || !dentroDoEscopo(escopo.valor, linha.contaId)) return falha("NAO_ENCONTRADO", "Empresa não encontrada.");
    const base = resumo(linha, escopo.valor);
    // M4 (06/12/2026): o gestor de afiliados não vê a operação do parceiro (campanhas, chaves, portal).
    if (escopo.valor.tipo === "AFILIADOS") return ok(base);
    return ok({
      ...base,
      nivelPortal: linha.nivelPortal as ResumoEmpresaDetalhe["nivelPortal"],
      campanhas: linha.campanhas,
      chavesAtivas: linha.chavesAtivas,
    });
  }
}

const dentroDoEscopo = (escopo: EscopoEmpresas, contaId: Id): boolean =>
  escopo.tipo !== "CONTAS" || escopo.contaIds.includes(contaId);

/** Só as jornadas do escopo entram nas contagens; afiliados só para CEO e gestor de afiliados. */
function resumo(l: LinhaEmpresaLida, escopo: EscopoEmpresas): ResumoEmpresa {
  const abertosPorJornada: ResumoEmpresa["abertosPorJornada"] = {};
  for (const jornada of jornadasDaEmpresa(escopo)) abertosPorJornada[jornada] = l.abertos[jornada] ?? 0;
  return {
    contaId: l.contaId,
    nome: l.nome,
    tipo: l.tipo,
    codigoFrente: l.codigoFrente as ResumoEmpresa["codigoFrente"],
    ofertas: l.ofertas,
    abertosPorJornada,
    ...(veAfiliadosDaEmpresa(escopo) ? { afiliadosInteressados: l.afiliadosInteressados } : {}),
  };
}
