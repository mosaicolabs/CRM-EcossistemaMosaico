import type { Id, Transacao } from "@mosaico-crm/kernel";
import { exigir, type RepositorioUsuarios, type Usuario } from "../../acesso/index.js";
import type { DiretorioDeUsuarios } from "../casos-de-uso/portas.js";

const PAGINA = 50;

/**
 * Usuários internos vindos do módulo `acesso` (pelo repositório exportado no index dele; nada de
 * ler as tabelas do `acesso` aqui). O estado e o perfil são relidos a cada consulta: desativar
 * alguém tira a pessoa do rodízio na hora.
 */
export class DiretorioUsuariosPorAcesso implements DiretorioDeUsuarios<Usuario> {
  constructor(private readonly usuarios: Pick<RepositorioUsuarios, "buscarPorId" | "listar">) {}

  buscar(id: Id, tx?: Transacao): Promise<Usuario | null> {
    return this.usuarios.buscarPorId(id, tx);
  }

  /** `exigir(usuario, "leads.trabalhar", {contaId})` para cada conta; sem contas, sem escopo. */
  podeAtender(usuario: Usuario, contas: readonly Id[]): boolean {
    if (contas.length === 0) return exigir(usuario, "leads.trabalhar").ok;
    return contas.every((contaId) => exigir(usuario, "leads.trabalhar", { contaId }).ok);
  }

  ehCeoAtivo(usuario: Usuario): boolean {
    return usuario.perfil === "CEO" && usuario.estado === "ATIVO";
  }

  async primeiroCeoAtivo(): Promise<Usuario | null> {
    for (let deslocamento = 0; ; deslocamento += PAGINA) {
      const { itens, total } = await this.usuarios.listar({ limite: PAGINA, deslocamento });
      const ceo = itens.find((u) => this.ehCeoAtivo(u));
      if (ceo) return ceo;
      if (itens.length === 0 || deslocamento + PAGINA >= total) return null;
    }
  }
}
