import type { Id } from "@mosaico-crm/kernel";
import { estadoPorCategoria, type EstadoLead } from "../dominio/lead.js";
import { leadVisivel } from "../dominio/visibilidade.js";
import { visibilidadeDe } from "./permissao-lead.js";
import type { DependenciasAtendimento } from "./portas.js";

/** Situação mínima de um lead para quem decide avisos: só estado e responsável (ids e enum). */
export interface SituacaoDoLead {
  estado: EstadoLead;
  responsavelId: Id | null;
}

/**
 * Leitura para os avisos internos (T1.8), sem ator HTTP: quem, de uma lista de usuários, enxerga
 * o lead pela MESMA regra de visibilidade da fila e da ficha (`visibilidadeDe` + `leadVisivel`),
 * relendo perfil, estado e carteira no banco. Usuário inativo, sumido ou fora do escopo fica de
 * fora (falha fechada). Não audita: não devolve dado do lead, só ids.
 */
export class AlcanceDeLeads<U extends { id: Id }> {
  constructor(private readonly deps: Pick<DependenciasAtendimento<U>, "funis" | "repo" | "autorizacao" | "usuarios">) {}

  async situacao(leadId: Id): Promise<SituacaoDoLead | null> {
    const lead = await this.deps.funis.buscarLead(leadId);
    if (!lead) return null;
    const etapa = await this.deps.funis.buscarEtapa(lead.etapaId);
    if (!etapa) return null;
    return { estado: estadoPorCategoria(etapa.categoriaBase), responsavelId: lead.responsavelId };
  }

  /** Gestores ativos do lead (CEO e o gestor da jornada ou da conta). Lead inexistente: vazio. */
  async gestoresDoLead(leadId: Id): Promise<Id[]> {
    const lead = await this.deps.funis.buscarLead(leadId);
    if (!lead) return [];
    return this.deps.usuarios.gestoresDoLead(lead.jornada, lead.contaId);
  }

  async quemEnxerga(leadId: Id, usuarioIds: readonly Id[]): Promise<Id[]> {
    const lead = await this.deps.funis.buscarLead(leadId);
    if (!lead) return [];
    const visiveis: Id[] = [];
    for (const usuarioId of new Set(usuarioIds)) {
      const usuario = await this.deps.usuarios.buscar(usuarioId);
      if (!usuario) continue;
      const vis = await visibilidadeDe(this.deps, usuario);
      if (vis.ok && leadVisivel(vis.valor, lead)) visiveis.push(usuarioId);
    }
    return visiveis;
  }
}
