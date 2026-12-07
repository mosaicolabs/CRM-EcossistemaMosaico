import type { LeitorEmpresas, LinhaEmpresaLida } from "../casos-de-uso/portas.js";
import type { EscopoEmpresas } from "../dominio/escopo.js";
import type { Id } from "@mosaico-crm/kernel";

/** Leitor falso de empresas: devolve o que o teste preparou e guarda as consultas (escopo). */
export class LeitorEmpresasEmMemoria implements LeitorEmpresas {
  linhas: LinhaEmpresaLida[] = [];
  readonly consultas: EscopoEmpresas[] = [];

  async listar(c: { escopo: EscopoEmpresas }): Promise<LinhaEmpresaLida[]> {
    this.consultas.push(c.escopo);
    return this.linhas.filter((l) => dentro(c.escopo, l.contaId));
  }

  async obter(c: { escopo: EscopoEmpresas; contaId: Id }): Promise<LinhaEmpresaLida | null> {
    this.consultas.push(c.escopo);
    return this.linhas.find((l) => l.contaId === c.contaId && dentro(c.escopo, l.contaId)) ?? null;
  }
}

const dentro = (escopo: EscopoEmpresas, contaId: Id): boolean => escopo.tipo !== "CONTAS" || escopo.contaIds.includes(contaId);
