import type { Id } from "@mosaico-crm/kernel";
import type { LandingLida, LeitorLandingsPortal } from "../casos-de-uso/portal.js";

/** Leitor falso das landings do portal: devolve o que o teste preparou, por conta. */
export class LeitorLandingsPortalEmMemoria implements LeitorLandingsPortal {
  private readonly porConta = new Map<Id, LandingLida[]>();

  adicionar(contaId: Id, landing: LandingLida): void {
    this.porConta.set(contaId, [...(this.porConta.get(contaId) ?? []), landing]);
  }

  async landings(contaId: Id): Promise<LandingLida[]> {
    return [...(this.porConta.get(contaId) ?? [])];
  }
}
