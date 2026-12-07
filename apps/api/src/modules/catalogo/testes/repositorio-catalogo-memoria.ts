import type { Id, Transacao } from "@mosaico-crm/kernel";
import { aoDesfazer } from "@mosaico-crm/kernel/testes";
import {
  ConflitoDeDependencia,
  ConflitoDeUnicidade,
  type Pagina,
  type Paginacao,
  type RepositorioCatalogo,
} from "../casos-de-uso/portas.js";
import type { Campanha, Nicho } from "../dominio/campanha-nicho.js";
import type { ChaveFormulario } from "../dominio/chave.js";
import type { Conta } from "../dominio/conta.js";
import type { Landing } from "../dominio/landing.js";
import type { Oferta } from "../dominio/oferta.js";

interface Item {
  id: Id;
  criadoEm: Date;
}

/** Tabela em memória com desfazer na transação, unicidade e ordem estável (criação, id). */
class Tabela<T extends Item> {
  readonly linhas = new Map<Id, T>();

  constructor(private readonly colide: (a: T, b: T) => boolean) {}

  buscar(id: Id): T | null {
    const l = this.linhas.get(id);
    return l ? { ...l } : null;
  }

  achar(filtro: (l: T) => boolean): T | null {
    for (const l of this.linhas.values()) if (filtro(l)) return { ...l };
    return null;
  }

  listar(filtro: (l: T) => boolean, p: Paginacao): Pagina<T> {
    const todos = [...this.linhas.values()]
      .filter(filtro)
      .sort((a, b) => a.criadoEm.getTime() - b.criadoEm.getTime() || a.id.localeCompare(b.id));
    return { itens: todos.slice(p.deslocamento, p.deslocamento + p.limite).map((l) => ({ ...l })), total: todos.length };
  }

  salvar(tx: Transacao, item: T): void {
    for (const outro of this.linhas.values()) {
      if (outro.id !== item.id && this.colide(outro, item)) throw new ConflitoDeUnicidade();
    }
    const anterior = this.linhas.get(item.id);
    this.linhas.set(item.id, { ...item });
    aoDesfazer(tx, () => {
      if (anterior) this.linhas.set(item.id, anterior);
      else this.linhas.delete(item.id);
    });
  }

  remover(tx: Transacao, id: Id, temDependentes: boolean): void {
    if (temDependentes) throw new ConflitoDeDependencia();
    const anterior = this.linhas.get(id);
    if (!anterior) return;
    this.linhas.delete(id);
    aoDesfazer(tx, () => {
      this.linhas.set(id, anterior);
    });
  }

  algum(filtro: (l: T) => boolean): boolean {
    for (const l of this.linhas.values()) if (filtro(l)) return true;
    return false;
  }
}

/** Repositório do catálogo em memória, com as mesmas regras de unicidade e dependência do banco. */
export class RepositorioCatalogoEmMemoria implements RepositorioCatalogo {
  private readonly contas = new Tabela<Conta>(
    (a, b) => a.nome === b.nome || (a.codigoFrente !== null && a.codigoFrente === b.codigoFrente),
  );
  private readonly ofertas = new Tabela<Oferta>((a, b) => a.contaId === b.contaId && a.nome === b.nome);
  private readonly campanhas = new Tabela<Campanha>((a, b) => a.ofertaId === b.ofertaId && a.nome === b.nome);
  private readonly nichos = new Tabela<Nicho>((a, b) => a.campanhaId === b.campanhaId && a.nome === b.nome);
  private readonly landings = new Tabela<Landing>(
    (a, b) => (a.contaId === b.contaId && a.nome === b.nome) || (a.subdominio !== null && a.subdominio === b.subdominio),
  );
  private readonly chaves = new Tabela<ChaveFormulario>(
    (a, b) => a.valor === b.valor || (a.ofertaId === b.ofertaId && a.rotulo === b.rotulo),
  );

  async buscarConta(id: Id): Promise<Conta | null> {
    return this.contas.buscar(id);
  }
  async buscarContasPorIds(ids: readonly Id[]): Promise<Conta[]> {
    const achadas: Conta[] = [];
    for (const id of new Set(ids)) {
      const c = this.contas.buscar(id);
      if (c) achadas.push(c);
    }
    return achadas;
  }
  async buscarContaPorNome(nome: string): Promise<Conta | null> {
    return this.contas.achar((c) => c.nome === nome);
  }
  async buscarContaPorCodigoFrente(codigo: string): Promise<Conta | null> {
    return this.contas.achar((c) => c.codigoFrente === codigo);
  }
  async listarContas(o: Paginacao & { tipo?: Conta["tipo"] }): Promise<Pagina<Conta>> {
    return this.contas.listar((c) => o.tipo === undefined || c.tipo === o.tipo, o);
  }
  async salvarConta(tx: Transacao, conta: Conta): Promise<void> {
    this.contas.salvar(tx, conta);
  }
  async removerConta(tx: Transacao, id: Id): Promise<void> {
    const depende = (l: { contaId: Id }) => l.contaId === id;
    this.contas.remover(
      tx,
      id,
      this.ofertas.algum(depende) || this.campanhas.algum(depende) || this.chaves.algum(depende) || this.landings.algum(depende),
    );
  }

  async buscarOferta(id: Id): Promise<Oferta | null> {
    return this.ofertas.buscar(id);
  }
  async buscarOfertasPorIds(ids: readonly Id[]): Promise<Oferta[]> {
    const achadas: Oferta[] = [];
    for (const id of new Set(ids)) {
      const o = this.ofertas.buscar(id);
      if (o) achadas.push(o);
    }
    return achadas;
  }
  async buscarOfertaPorNome(contaId: Id, nome: string): Promise<Oferta | null> {
    return this.ofertas.achar((o) => o.contaId === contaId && o.nome === nome);
  }
  async listarOfertas(o: Paginacao & { contaId?: Id }): Promise<Pagina<Oferta>> {
    return this.ofertas.listar((x) => o.contaId === undefined || x.contaId === o.contaId, o);
  }
  async salvarOferta(tx: Transacao, oferta: Oferta): Promise<void> {
    this.ofertas.salvar(tx, oferta);
  }
  async removerOferta(tx: Transacao, id: Id): Promise<void> {
    const depende = (l: { ofertaId: Id }) => l.ofertaId === id;
    this.ofertas.remover(tx, id, this.campanhas.algum(depende) || this.chaves.algum(depende));
  }

  async buscarCampanha(id: Id): Promise<Campanha | null> {
    return this.campanhas.buscar(id);
  }
  async listarCampanhas(o: Paginacao & { ofertaId?: Id }): Promise<Pagina<Campanha>> {
    return this.campanhas.listar((x) => o.ofertaId === undefined || x.ofertaId === o.ofertaId, o);
  }
  async salvarCampanha(tx: Transacao, campanha: Campanha): Promise<void> {
    this.campanhas.salvar(tx, campanha);
  }
  async removerCampanha(tx: Transacao, id: Id): Promise<void> {
    const depende = (l: { campanhaId: Id | null }) => l.campanhaId === id;
    this.campanhas.remover(
      tx,
      id,
      this.nichos.algum(depende) || this.chaves.algum(depende) || this.landings.algum(depende),
    );
  }

  async buscarNicho(id: Id): Promise<Nicho | null> {
    return this.nichos.buscar(id);
  }
  async listarNichos(o: Paginacao & { campanhaId?: Id }): Promise<Pagina<Nicho>> {
    return this.nichos.listar((x) => o.campanhaId === undefined || x.campanhaId === o.campanhaId, o);
  }
  async salvarNicho(tx: Transacao, nicho: Nicho): Promise<void> {
    this.nichos.salvar(tx, nicho);
  }
  async removerNicho(tx: Transacao, id: Id): Promise<void> {
    const depende = (l: { nichoId: Id | null }) => l.nichoId === id;
    this.nichos.remover(tx, id, this.chaves.algum(depende) || this.landings.algum(depende));
  }

  async buscarLanding(id: Id): Promise<Landing | null> {
    return this.landings.buscar(id);
  }
  async listarLandings(o: Paginacao & { contaId?: Id }): Promise<Pagina<Landing>> {
    return this.landings.listar((x) => o.contaId === undefined || x.contaId === o.contaId, o);
  }
  async salvarLanding(tx: Transacao, landing: Landing): Promise<void> {
    this.landings.salvar(tx, landing);
  }
  async removerLanding(tx: Transacao, id: Id): Promise<void> {
    this.landings.remover(tx, id, false);
  }

  async buscarChave(id: Id): Promise<ChaveFormulario | null> {
    return this.chaves.buscar(id);
  }
  async buscarChavePorValor(valor: string): Promise<ChaveFormulario | null> {
    return this.chaves.achar((c) => c.valor === valor);
  }
  async listarChaves(
    o: Paginacao & { ofertaId?: Id; estado?: ChaveFormulario["estado"] },
  ): Promise<Pagina<ChaveFormulario>> {
    return this.chaves.listar(
      (x) => (o.ofertaId === undefined || x.ofertaId === o.ofertaId) && (o.estado === undefined || x.estado === o.estado),
      o,
    );
  }
  async chavesAtivasDaFila(filaId: Id): Promise<Array<{ jornada: ChaveFormulario["jornada"]; contaId: Id }>> {
    return this.chaves
      .listar((x) => x.filaId === filaId && x.estado === "ATIVA", { limite: Number.MAX_SAFE_INTEGER, deslocamento: 0 })
      .itens.map((c) => ({ jornada: c.jornada, contaId: c.contaId }));
  }
  async salvarChave(tx: Transacao, chave: ChaveFormulario): Promise<void> {
    this.chaves.salvar(tx, chave);
  }
  async removerChave(tx: Transacao, id: Id): Promise<void> {
    this.chaves.remover(tx, id, this.landings.algum((l) => l.chaveId === id));
  }

  async travarSeed(): Promise<void> {
    // Em memória as unidades de trabalho de teste não concorrem.
  }

  private readonly seeds = new Set<number>();

  async seedAplicado(versao: number): Promise<boolean> {
    return this.seeds.has(versao);
  }

  async registrarSeed(tx: Transacao, versao: number): Promise<void> {
    if (this.seeds.has(versao)) throw new ConflitoDeUnicidade();
    this.seeds.add(versao);
    aoDesfazer(tx, () => {
      this.seeds.delete(versao);
    });
  }
}
