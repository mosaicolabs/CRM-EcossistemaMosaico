import { z } from "zod";

/**
 * Contrato da porta pública de leads: `POST /api/publico/v1/leads` (T1.4, D10). Consumido pelo
 * site (plan-007 do Site-Mosaico) e pelas landings. Corpos estritos: campo extra é recusado.
 *
 * Erros nunca ecoam o valor enviado: só o nome do campo (`detalhes.campo`).
 */

/** Token aceito pelo adaptador anti-robô DE TESTE (só `development`/`test`; a API de produção não sobe com ele). */
export const TOKEN_ANTIROBO_DE_TESTE = "teste-local-ok";
/** Versão de aceite usada enquanto o texto jurídico não é aprovado (D13). Recusada em produção. */
export const VERSAO_ACEITE_PENDENTE = "PENDENTE";
/** Tamanho máximo do corpo da porta pública. */
export const LIMITE_CORPO_PUBLICO = "16kb";

// --- AFILIADO: espelho do `intakeSchema` do Site-Mosaico (apps/web/src/features/intake/schema.ts) ---

export const UFS = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA",
  "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
] as const;
export const SEGMENTOS_AFILIADO = [
  "comercio", "industria", "liberais", "saude", "automotivo", "imobiliario", "alimentacao",
  "terceiro-setor", "publico", "outro",
] as const;
export const FRENTES_AFILIADO = ["sem-preferencia", "radio", "canella", "avenos", "free", "bravite"] as const;
export const PRODUTOS_INTERESSE = ["radio", "avenos", "free", "canella", "bravite"] as const;
export const PAGAMENTOS_AFILIADO = ["mei", "rpa", "indefinido"] as const;
export const VENDAS_AFILIADO = ["atual", "passado", "nao"] as const;
export const ORIGENS_AFILIADO = ["indicacao", "instagram", "linkedin", "evento", "outro"] as const;

/** Só os dígitos de um telefone digitado. */
export const soDigitos = (valor: string) => valor.replace(/\D/g, "");
/**
 * Dígitos do telefone sem o zero de tronco do DDD: "(021) 99999-9999" conta como "21 99999-9999".
 * A mesma regra normaliza o telefone no atendimento (D6), para não duplicar o lead.
 */
const digitosDoTelefone = (valor: string) => soDigitos(valor).replace(/^0+/, "");

const email = z.string().trim().max(160).pipe(z.email());
const texto = (min: number, max: number) => z.string().trim().min(min).max(max);

export const dadosAfiliado = z.strictObject({
  nome: texto(3, 120).refine((v) => v.split(/\s+/).length >= 2, { message: "nome e sobrenome" }),
  whatsapp: z.string().max(30).refine((v) => [10, 11].includes(digitosDoTelefone(v).length), { message: "telefone com DDD" }),
  email,
  cidade: texto(2, 80),
  uf: z.enum(UFS),
  vendas: z.enum(VENDAS_AFILIADO),
  segmentos: z.array(z.enum(SEGMENTOS_AFILIADO)).min(1).max(SEGMENTOS_AFILIADO.length),
  frente: z.enum(FRENTES_AFILIADO),
  pagamento: z.enum(PAGAMENTOS_AFILIADO),
  origem: z.enum(ORIGENS_AFILIADO),
  indicacao: z.string().trim().max(120).optional(),
  /** Sinal "morno" (plano 006 do site): clique em "Quero indicar". Gravado separado da `frente`. */
  interesse: z
    .strictObject({
      produto: z.enum(PRODUTOS_INTERESSE),
      origem: z.literal("seu-produto"),
      em: z.iso.datetime({ offset: true }),
    })
    .optional(),
});
export type DadosAfiliado = z.infer<typeof dadosAfiliado>;

// --- EMPRESA: espelho do `contactSchema` do /para-empresas (apps/empresas/src/sections/Contact.tsx) ---

export const SERVICOS_EMPRESA = [
  "diagnostico-de-vendas",
  "geracao-de-leads",
  "consultoria-comercial",
  "operacao-de-vendas",
  "palestras-comerciais",
  "nao-sei",
] as const;

const FORMATO_EMAIL_SIMPLES = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** O campo `contato` do site mistura e-mail e telefone: o servidor detecta o formato. */
export function contatoEhEmail(valor: string): boolean {
  return FORMATO_EMAIL_SIMPLES.test(valor.trim());
}
/** Telefone aceito: 10 a 13 dígitos (DDD + número, com ou sem o 55). */
export function contatoEhTelefone(valor: string): boolean {
  const n = digitosDoTelefone(valor).length;
  return !contatoEhEmail(valor) && n >= 10 && n <= 13 && /^[\d\s()+.-]+$/.test(valor.trim());
}

export const dadosEmpresa = z.strictObject({
  nome: texto(2, 120),
  empresa: texto(2, 160),
  contato: z
    .string()
    .trim()
    .max(160)
    .refine((v) => contatoEhEmail(v) || contatoEhTelefone(v), { message: "e-mail ou telefone com DDD" }),
  servico: z.enum(SERVICOS_EMPRESA),
  objetivo: texto(10, 2000),
});
export type DadosEmpresa = z.infer<typeof dadosEmpresa>;

// --- COMPRADOR_PARCEIRO: provisório até a Landing ter campos configuráveis (Fase 5) ---

const telefoneOpcional = z
  .string()
  .max(30)
  .refine((v) => {
    const n = digitosDoTelefone(v).length;
    return n >= 10 && n <= 13;
  }, { message: "telefone com DDD" });

export const dadosComprador = z
  .strictObject({
    nome: texto(2, 120),
    telefone: telefoneOpcional.optional(),
    email: email.optional(),
    /** Respostas às perguntas da landing: chave curta → texto curto. */
    respostas: z
      .record(z.string().regex(/^[a-z0-9_]{1,40}$/), z.string().trim().max(500))
      .refine((r) => Object.keys(r).length <= 20, { message: "no máximo 20 respostas" })
      .optional(),
  })
  .refine((d) => d.telefone !== undefined || d.email !== undefined, { message: "telefone ou e-mail", path: ["telefone"] });
export type DadosComprador = z.infer<typeof dadosComprador>;

// --- Atribuição, aceite, anti-robô e o comando ---

const textoAtribuicao = z.string().trim().min(1).max(200);

/** `Atribuicao` do plano mestre: origem, utm{source,medium,campaign,content,term}, fbclid?, gclid?, landingId?. */
export const atribuicaoPublica = z.strictObject({
  origem: z.string().trim().min(1).max(80).optional(),
  utm: z
    .strictObject({
      source: textoAtribuicao.optional(),
      medium: textoAtribuicao.optional(),
      campaign: textoAtribuicao.optional(),
      content: textoAtribuicao.optional(),
      term: textoAtribuicao.optional(),
    })
    .optional(),
  fbclid: z.string().trim().min(1).max(500).optional(),
  gclid: z.string().trim().min(1).max(500).optional(),
  landingId: z.uuid().optional(),
});
export type AtribuicaoPublica = z.infer<typeof atribuicaoPublica>;

export const aceitePublico = z.strictObject({
  versao: z.string().trim().min(1).max(40).regex(/^[A-Za-z0-9._-]+$/),
});

/**
 * Corpo de `POST /api/publico/v1/leads`. `dados` é validado contra o esquema da jornada da chave
 * (`dadosAfiliado`, `dadosEmpresa` ou `dadosComprador`) depois que a chave é resolvida.
 */
export const comandoReceberLead = z.strictObject({
  chaveFormulario: z.string().min(1).max(64),
  /** UUID gerado pelo cliente na primeira tentativa; reenvio igual reaproveita. */
  idempotencia: z.uuid(),
  dados: z.record(z.string().max(40), z.unknown()),
  atribuicao: atribuicaoPublica.optional(),
  aceite: aceitePublico,
  antiRobo: z.strictObject({ token: z.string().min(1).max(2048) }),
});
export type ComandoReceberLead = z.infer<typeof comandoReceberLead>;

/** Sucesso: `201 { protocolo }`, igual para contato novo ou já existente. */
export const respostaReceberLead = z.strictObject({ protocolo: z.string() });
export type RespostaReceberLead = z.infer<typeof respostaReceberLead>;
