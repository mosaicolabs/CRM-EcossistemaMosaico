import type { Id } from "@mosaico-crm/kernel";
import type { NivelAviso } from "./corte-por-nivel.js";

/** Chaves dos modelos de aviso por e-mail (versão 1 com `[PENDENTE]`, aguardando a copy da marca). */
export const CHAVES_MODELO_AVISO = ["LEAD_NOVO", "LEAD_ENTREGUE"] as const;
export type ChaveModeloAviso = (typeof CHAVES_MODELO_AVISO)[number];

/** Marcador do link no corpo do modelo. A única variável: o resto da mensagem é texto fixo. */
export const MARCADOR_LINK = "{{link}}";

/**
 * Modelo versionado (D16). `revisadoPelaMarcaEm` nulo: o adaptador Resend não envia, e o falso
 * envia normalmente. Nenhum campo pessoal do lead entra no modelo.
 */
export interface ModeloMensagem {
  id: Id;
  chave: ChaveModeloAviso;
  versao: number;
  canal: "EMAIL";
  /** Nulo vale para todos os níveis. */
  nivel: NivelAviso | null;
  assunto: string;
  corpo: string;
  revisadoPelaMarcaEm: Date | null;
  criadoEm: Date;
}

export interface AvisoMontado {
  assunto: string;
  texto: string;
  html: string;
  link: string;
}

const escapar = (valor: string): string =>
  valor.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/**
 * Link do aviso. Lead entregue (`LEAD_ENTREGUE`) nos níveis 2 e 3 leva à ficha: `/leads/<id>`,
 * sem query. Qualquer outro caso leva ao início do portal.
 */
export function linkDoAviso(chave: ChaveModeloAviso, nivel: NivelAviso, leadId: Id, urlPortal: string): string {
  const base = urlPortal.replace(/\/+$/, "");
  if (chave === "LEAD_ENTREGUE" && nivel !== "1_AGREGADO") return `${base}/leads/${leadId}`;
  return `${base}/`;
}

/**
 * Monta o e-mail: troca `{{link}}` pelo link e gera a versão em HTML escapada. Não recebe nome,
 * contato nem resposta do lead: só o id (para o link) e a URL do portal.
 */
export function montarAvisoParceiro(
  modelo: Pick<ModeloMensagem, "chave" | "assunto" | "corpo">,
  nivel: NivelAviso,
  dados: { leadId: Id; urlPortal: string },
): AvisoMontado {
  const link = linkDoAviso(modelo.chave, nivel, dados.leadId, dados.urlPortal);
  const texto = modelo.corpo.split(MARCADOR_LINK).join(link);
  const html = modelo.corpo
    .split("\n\n")
    .map((paragrafo) => {
      const linha = escapar(paragrafo).split(escapar(MARCADOR_LINK)).join(`<a href="${escapar(link)}">${escapar(link)}</a>`);
      return `<p>${linha}</p>`;
    })
    .join("");
  return { assunto: modelo.assunto, texto, html, link };
}
