import type { Id, Transacao } from "@mosaico-crm/kernel";
import { aoDesfazer } from "@mosaico-crm/kernel/testes";
import { ConflitoDeUnicidade, type RepositorioUsuarios } from "../casos-de-uso/portas.js";
import { normalizarEmail, type Usuario } from "../dominio/usuario.js";

function copiar(u: Usuario): Usuario {
  return { ...u, contasNaCarteira: [...u.contasNaCarteira] };
}

export class RepositorioUsuariosEmMemoria implements RepositorioUsuarios {
  private readonly porId = new Map<Id, Usuario>();

  async buscarPorId(id: Id): Promise<Usuario | null> {
    const u = this.porId.get(id);
    return u ? copiar(u) : null;
  }

  async buscarPorIds(ids: readonly Id[]): Promise<Usuario[]> {
    const achados: Usuario[] = [];
    for (const id of new Set(ids)) {
      const u = this.porId.get(id);
      if (u) achados.push(copiar(u));
    }
    return achados;
  }

  async buscarPorIdExterno(idExterno: string): Promise<Usuario | null> {
    for (const u of this.porId.values()) if (u.idExterno === idExterno) return copiar(u);
    return null;
  }

  async buscarPorEmail(email: string): Promise<Usuario | null> {
    const alvo = normalizarEmail(email);
    for (const u of this.porId.values()) if (u.email === alvo) return copiar(u);
    return null;
  }

  async contar(): Promise<number> {
    return this.porId.size;
  }

  async contarCeosAtivos(): Promise<number> {
    let n = 0;
    for (const u of this.porId.values()) if (u.perfil === "CEO" && u.estado === "ATIVO") n += 1;
    return n;
  }

  async listar(opcoes: {
    limite: number;
    deslocamento: number;
  }): Promise<{ itens: Usuario[]; total: number }> {
    const todos = [...this.porId.values()].sort(
      (a, b) => a.criadoEm.getTime() - b.criadoEm.getTime() || a.id.localeCompare(b.id),
    );
    return {
      itens: todos.slice(opcoes.deslocamento, opcoes.deslocamento + opcoes.limite).map(copiar),
      total: todos.length,
    };
  }

  async salvar(tx: Transacao, usuario: Usuario): Promise<void> {
    for (const outro of this.porId.values()) {
      if (outro.id === usuario.id) continue;
      if (outro.email === usuario.email) throw new ConflitoDeUnicidade();
      if (usuario.idExterno !== null && outro.idExterno === usuario.idExterno) {
        throw new ConflitoDeUnicidade();
      }
    }
    const anterior = this.porId.get(usuario.id);
    this.porId.set(usuario.id, copiar(usuario));
    aoDesfazer(tx, () => {
      if (anterior) this.porId.set(usuario.id, anterior);
      else this.porId.delete(usuario.id);
    });
  }

  async vincular(tx: Transacao, usuario: Usuario): Promise<boolean> {
    const atual = this.porId.get(usuario.id);
    if (!atual || atual.estado !== "CONVIDADO" || atual.idExterno !== null) return false;
    await this.salvar(tx, usuario);
    return true;
  }

  async travarAdministracao(): Promise<void> {
    // Em memória as unidades de trabalho de teste não concorrem.
  }
}
