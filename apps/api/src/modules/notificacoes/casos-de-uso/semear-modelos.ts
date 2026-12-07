import { novoId, type Relogio } from "@mosaico-crm/kernel";
import { CHAVES_MODELO_AVISO, MARCADOR_LINK, type ChaveModeloAviso } from "../dominio/modelo-mensagem.js";
import type { RepositorioModelos } from "./portas-parceiro.js";

/**
 * Versão 1 dos modelos de e-mail ao parceiro. Só estrutura: saudação, frase do evento e link. A
 * copy é `[PENDENTE]` até a marca aprovar (D16); `revisadoPelaMarcaEm` fica nulo.
 */
const VERSAO_1: Record<ChaveModeloAviso, { assunto: string; corpo: string }> = {
  LEAD_NOVO: {
    assunto: "[PENDENTE: assunto do aviso de lead novo]",
    corpo: `[PENDENTE: saudação]\n\n[PENDENTE: frase do evento de lead novo]\n\n${MARCADOR_LINK}`,
  },
  LEAD_ENTREGUE: {
    assunto: "[PENDENTE: assunto do aviso de lead entregue]",
    corpo: `[PENDENTE: saudação]\n\n[PENDENTE: frase do evento de lead entregue]\n\n${MARCADOR_LINK}`,
  },
};

/** Cria a versão 1 de cada modelo que ainda não existe. Rodar de novo não cria versão nova. */
export class SemearModelos {
  constructor(private readonly deps: { modelos: RepositorioModelos; relogio: Relogio }) {}

  async executar(): Promise<{ criados: number }> {
    let criados = 0;
    for (const chave of CHAVES_MODELO_AVISO) {
      if (await this.deps.modelos.ultimo(chave, "EMAIL", null)) continue;
      const { assunto, corpo } = VERSAO_1[chave];
      await this.deps.modelos.inserir({
        id: novoId(),
        chave,
        versao: 1,
        canal: "EMAIL",
        nivel: null,
        assunto,
        corpo,
        revisadoPelaMarcaEm: null,
        criadoEm: this.deps.relogio.agora(),
      });
      criados++;
    }
    return { criados };
  }
}
