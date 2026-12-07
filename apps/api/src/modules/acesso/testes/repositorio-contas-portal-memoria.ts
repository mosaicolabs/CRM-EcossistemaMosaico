import type { Id, Transacao } from "@mosaico-crm/kernel";
import { aoDesfazer } from "@mosaico-crm/kernel/testes";
import { ConflitoDeUnicidade, type RepositorioContasPortal } from "../casos-de-uso/portas.js";
import type { ContaPortal } from "../dominio/conta-portal.js";

function copiar(c: ContaPortal): ContaPortal {
  return { ...c };
}

/** Repositório das contas de portal em memória, com as mesmas unicidades do PostgreSQL. */
export class RepositorioContasPortalEmMemoria implements RepositorioContasPortal {
  private readonly porId = new Map<Id, ContaPortal>();

  async buscarPorId(id: Id): Promise<ContaPortal | null> {
    const c = this.porId.get(id);
    return c ? copiar(c) : null;
  }

  async buscarPorContaId(contaId: Id): Promise<ContaPortal | null> {
    for (const c of this.porId.values()) if (c.contaId === contaId) return copiar(c);
    return null;
  }

  async buscarPorIdExterno(idExterno: string): Promise<ContaPortal | null> {
    for (const c of this.porId.values()) if (c.idExterno !== null && c.idExterno === idExterno) return copiar(c);
    return null;
  }

  async buscarPorEmail(email: string): Promise<ContaPortal | null> {
    const alvo = email.trim().toLowerCase();
    for (const c of this.porId.values()) if (c.email === alvo) return copiar(c);
    return null;
  }

  async listar(): Promise<ContaPortal[]> {
    return [...this.porId.values()]
      .sort((a, b) => a.criadoEm.getTime() - b.criadoEm.getTime() || a.id.localeCompare(b.id))
      .map(copiar);
  }

  async salvar(tx: Transacao, conta: ContaPortal): Promise<void> {
    for (const outra of this.porId.values()) {
      if (outra.id === conta.id) continue;
      if (outra.contaId === conta.contaId || outra.email === conta.email) throw new ConflitoDeUnicidade();
      if (conta.idExterno !== null && outra.idExterno === conta.idExterno) throw new ConflitoDeUnicidade();
    }
    const anterior = this.porId.get(conta.id);
    this.porId.set(conta.id, copiar(conta));
    aoDesfazer(tx, () => {
      if (anterior) this.porId.set(conta.id, anterior);
      else this.porId.delete(conta.id);
    });
  }

  async vincular(tx: Transacao, conta: ContaPortal): Promise<boolean> {
    const atual = this.porId.get(conta.id);
    if (!atual || atual.estado !== "CONVIDADA" || atual.idExterno !== null) return false;
    await this.salvar(tx, conta);
    return true;
  }
}
