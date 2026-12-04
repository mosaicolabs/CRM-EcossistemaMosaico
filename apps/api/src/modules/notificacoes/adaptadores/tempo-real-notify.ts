import type { PrismaClient } from "@mosaico-crm/database";
import type { Id } from "@mosaico-crm/kernel";
import type { TempoReal } from "../casos-de-uso/portas.js";
import { CANAL_TEMPO_REAL, codificarSinal, type MensagemTempoReal } from "../dominio/tempo-real.js";

/**
 * `TempoReal` do worker (R4): `pg_notify` no canal `crm_tempo_real`, que a API escuta e entrega
 * aos WebSockets do usuário. A carga é só `{usuarioId, tipo, id}`. Parametrizado (sem SQL montado).
 */
export class TempoRealPorNotify implements TempoReal {
  constructor(private readonly prisma: Pick<PrismaClient, "$executeRaw">) {}

  async publicar(usuarioId: Id, mensagem: MensagemTempoReal): Promise<void> {
    const carga = codificarSinal({ usuarioId, tipo: mensagem.tipo, id: mensagem.id });
    await this.prisma.$executeRaw`SELECT pg_notify(${CANAL_TEMPO_REAL}, ${carga})`;
  }
}
