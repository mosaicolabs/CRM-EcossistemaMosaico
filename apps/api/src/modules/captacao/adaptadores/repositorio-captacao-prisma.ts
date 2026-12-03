import type { Prisma } from "@mosaico-crm/database";
import type { Id, Transacao } from "@mosaico-crm/kernel";
import { obterTx } from "../../../infra/banco/unidade-de-trabalho-prisma.js";
import type { RepositorioCaptacao } from "../casos-de-uso/portas.js";
import type { Atribuicao, Recibo, RegistroIdempotencia } from "../dominio/recibo.js";

/** Recibos, idempotência e atribuição no schema `captacao`. Só escreve dentro da transação. */
export class RepositorioCaptacaoPrisma implements RepositorioCaptacao {
  async travarIdempotencia(tx: Transacao, chave: Id): Promise<void> {
    const texto = `captacao.idempotencia:${chave}`;
    await obterTx(tx).$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${texto}, 0))`;
  }

  async buscarIdempotencia(chave: Id, tx: Transacao): Promise<RegistroIdempotencia | null> {
    const l = await obterTx(tx).idempotencia.findUnique({
      where: { chave },
      include: { recibo: { select: { protocolo: true } } },
    });
    if (!l) return null;
    return {
      chave: l.chave as Id,
      hash: l.hash,
      reciboId: l.reciboId as Id,
      protocolo: l.recibo.protocolo,
      criadoEm: l.criadoEm,
    };
  }

  async salvarRecibo(tx: Transacao, r: Recibo): Promise<void> {
    await obterTx(tx).recibo.create({
      data: {
        id: r.id,
        protocolo: r.protocolo,
        leadId: r.leadId,
        novoLead: r.novoLead,
        chaveId: r.chaveId,
        jornada: r.jornada,
        contaId: r.contaId,
        ofertaId: r.ofertaId,
        aceiteVersao: r.aceiteVersao,
        dados: r.dados as Prisma.InputJsonValue,
        requestId: r.requestId.slice(0, 80),
        recebidoEm: r.recebidoEm,
      },
    });
  }

  async salvarAtribuicao(tx: Transacao, reciboId: Id, leadId: Id, a: Atribuicao): Promise<void> {
    await obterTx(tx).atribuicao.create({
      data: {
        reciboId,
        leadId,
        origem: a.origem,
        utmSource: a.utm.source,
        utmMedium: a.utm.medium,
        utmCampaign: a.utm.campaign,
        utmContent: a.utm.content,
        utmTerm: a.utm.term,
        fbclid: a.fbclid,
        gclid: a.gclid,
        landingId: a.landingId,
      },
    });
  }

  async salvarIdempotencia(tx: Transacao, r: RegistroIdempotencia): Promise<void> {
    await obterTx(tx).idempotencia.create({
      data: { chave: r.chave, hash: r.hash, reciboId: r.reciboId, criadoEm: r.criadoEm },
    });
  }
}
