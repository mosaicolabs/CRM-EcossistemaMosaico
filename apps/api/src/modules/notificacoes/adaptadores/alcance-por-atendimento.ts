import type { Id } from "@mosaico-crm/kernel";
import type { AlcanceDeLeads } from "../../atendimento/index.js";
import type { AlcanceDosLeads } from "../casos-de-uso/portas.js";

/** Liga a porta `AlcanceDosLeads` ao `atendimento`, pela interface pública dele. */
export class AlcancePorAtendimento implements AlcanceDosLeads {
  constructor(private readonly alcance: Pick<AlcanceDeLeads<{ id: Id }>, "situacao" | "quemEnxerga" | "gestoresDoLead">) {}

  situacao(leadId: Id) {
    return this.alcance.situacao(leadId);
  }

  quemEnxerga(leadId: Id, usuarioIds: readonly Id[]) {
    return this.alcance.quemEnxerga(leadId, usuarioIds);
  }

  gestoresDoLead(leadId: Id) {
    return this.alcance.gestoresDoLead(leadId);
  }
}
