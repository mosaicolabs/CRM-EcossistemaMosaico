import { isIP } from "node:net";
import { z } from "zod";

export interface ConfigApi {
  ambiente: "development" | "test" | "production";
  /** Nível do pino (LOG_LEVEL). */
  nivelLog: string;
  porta: number;
  /** Interface de escuta. Local: só loopback. */
  host?: string;
  origensPermitidas: string[];
  /**
   * Proxies confiáveis (`trust proxy` do Express). Lista de IPs, sub-redes CIDR ou nomes
   * (`loopback`, `linklocal`, `uniquelocal`): o `X-Forwarded-For` só conta quando a conexão vem de
   * um deles. Número = saltos (legado; confia no cabeçalho venha de onde vier), recusado em
   * produção quando maior que 0. `0` = nenhum proxy.
   */
  trustProxy: number | string[];
  /** `CRM_ORIGENS_PUBLICAS`: origens de navegador aceitas na porta pública de leads. */
  origensPublicas: string[];
  /** Limites da porta pública (janela fixa, guardados no PostgreSQL). */
  publico: { limitePorIp: number; limitePorChave: number; janelaMs: number };
  /**
   * Segredo do HMAC do balde por IP (`CRM_LIMITE_SEGREDO`). Obrigatório (32+ caracteres) em
   * produção no boot real; em desenvolvimento e teste vale um valor fixo, sem segredo de verdade.
   */
  limiteSegredo: string;
  limiteRequisicoes: number;
  janelaLimiteMs: number;
  /**
   * Portal do parceiro (plano 006, Tarefa A). Só existe com `CRM_PORTAL_CLERK_SECRET_KEY`: sem ela,
   * `/api/portal/v1` responde 503 INDISPONIVEL e o resto da API sobe normalmente.
   */
  portal?: { clerkSecretKey: string; origensPermitidas: string[] };
  /** `CRM_PORTAL_URL_PUBLICA`: base dos links do portal (usada pelos e-mails, Tarefa D). */
  portalUrlPublica?: string;
  /**
   * E-mail ao parceiro (plano 006, Tarefa D). `falso` é o padrão: grava só ids e não envia nada. O
   * `resend` exige chave e remetente; sem eles a configuração recusa subir.
   */
  email: { provedor: "falso" } | { provedor: "resend"; chave: string; remetente: string };
  /** Só preenchidos no boot real (server/worker/CLI), nunca nos testes. */
  clerkSecretKey?: string;
  databaseUrl?: string;
}

/** Valor fixo só para desenvolvimento e teste: não protege nada, só mantém o código único. */
export const SEGREDO_DE_LIMITE_DE_DESENVOLVIMENTO = "segredo-de-limite-so-para-desenvolvimento-e-teste";

const esquemaOrigem = z.url().refine((v) => /^https?:\/\//.test(v));

const listaDeOrigens = z
  .string()
  .default("")
  .transform((v) =>
    v
      .split(",")
      .map((o) => o.trim())
      .filter((o) => o.length > 0),
  )
  .pipe(z.array(esquemaOrigem))
  .transform((lista) => lista.map((o) => new URL(o).origin));

const NOMES_DE_PROXY = new Set(["loopback", "linklocal", "uniquelocal"]);

/** IP, sub-rede CIDR (`10.0.0.0/8`, `fd00::/8`) ou um dos nomes do Express. */
function proxyValido(item: string): boolean {
  if (NOMES_DE_PROXY.has(item)) return true;
  const [endereco, prefixo, ...resto] = item.split("/");
  if (resto.length > 0 || !endereco) return false;
  const versao = isIP(endereco);
  if (versao === 0) return false;
  if (prefixo === undefined) return true;
  if (!/^\d{1,3}$/.test(prefixo)) return false;
  return Number(prefixo) <= (versao === 4 ? 32 : 128);
}

const esquemaTrustProxy = z
  .string()
  .default("loopback,uniquelocal")
  .transform((v, ctx) => {
    const t = v.trim();
    if (/^\d+$/.test(t)) {
      const n = Number(t);
      if (n > 5) ctx.addIssue({ code: "custom", message: "saltos demais" });
      return n;
    }
    const lista = t
      .split(",")
      .map((i) => i.trim())
      .filter((i) => i.length > 0);
    if (lista.length === 0 || !lista.every(proxyValido)) ctx.addIssue({ code: "custom", message: "proxy inválido" });
    return lista;
  });

const esquemaEnv = z.object({
  // Fail-safe: sem NODE_ENV explícito, vale "production" (nada de stack trace no envelope).
  NODE_ENV: z.enum(["development", "test", "production"]).default("production"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  CRM_API_PORTA: z.coerce.number().int().min(1).max(65535).default(3333),
  CRM_API_HOST: z.string().min(1).default("127.0.0.1"),
  CRM_ORIGENS_PERMITIDAS: listaDeOrigens,
  CRM_ORIGENS_PUBLICAS: listaDeOrigens,
  CRM_TRUST_PROXY: esquemaTrustProxy,
  CRM_PUBLICO_LIMITE_IP: z.coerce.number().int().min(1).default(10),
  CRM_PUBLICO_LIMITE_CHAVE: z.coerce.number().int().min(1).default(300),
  CRM_PUBLICO_JANELA_MS: z.coerce.number().int().min(1000).default(10 * 60 * 1000),
  CRM_LIMITE_SEGREDO: z.string().optional(),
  CRM_LIMITE_REQUISICOES: z.coerce.number().int().min(1).default(300),
  CRM_JANELA_LIMITE_MS: z.coerce.number().int().min(1000).default(15 * 60 * 1000),
  CLERK_SECRET_KEY: z.string().min(1).optional(),
  DATABASE_URL: z.string().min(1).optional(),
  // Portal do parceiro (opcionais: sem a chave, /api/portal/v1 responde 503).
  CRM_PORTAL_CLERK_SECRET_KEY: z.string().min(1).optional(),
  CRM_PORTAL_ORIGENS_PERMITIDAS: listaDeOrigens,
  CRM_PORTAL_URL_PUBLICA: esquemaOrigem.optional(),
  // E-mail ao parceiro (Tarefa D): o falso é o padrão; o Resend só liga com chave e remetente.
  CRM_EMAIL_PROVEDOR: z.enum(["falso", "resend"]).default("falso"),
  RESEND_API_KEY: z.string().min(1).optional(),
  CRM_EMAIL_REMETENTE: z.string().min(1).optional(),
});

/** Variáveis tratadas como vazias quando a string é vazia (ex.: `CLERK_SECRET_KEY=` no .env). */
function semVazias(env: Record<string, string | undefined>): Record<string, string | undefined> {
  return Object.fromEntries(Object.entries(env).filter(([, v]) => v !== undefined && v !== ""));
}

/**
 * Lê e valida o ambiente. Com `exigirServicos` (boot real) exige também CLERK_SECRET_KEY e
 * DATABASE_URL. A mensagem de erro cita só os NOMES das variáveis, nunca os valores.
 */
export function lerConfigApi(
  env: Record<string, string | undefined>,
  opcoes: { exigirServicos?: boolean } = {},
): ConfigApi {
  const r = esquemaEnv.safeParse(semVazias(env));
  const invalidas = new Set<string>();
  if (!r.success) {
    for (const i of r.error.issues) invalidas.add(String(i.path[0] ?? "ambiente"));
  }
  const dados = r.success ? r.data : null;
  if (opcoes.exigirServicos) {
    if (!dados?.CLERK_SECRET_KEY) invalidas.add("CLERK_SECRET_KEY");
    if (!dados?.DATABASE_URL) invalidas.add("DATABASE_URL");
    // Lista vazia desligaria a checagem de `azp` do Clerk: no boot real, ao menos uma origem.
    if (!dados || dados.CRM_ORIGENS_PERMITIDAS.length === 0) invalidas.add("CRM_ORIGENS_PERMITIDAS");
  }
  // O IP não pode ser recuperado de um dump: em produção o balde exige segredo próprio.
  if (opcoes.exigirServicos && dados?.NODE_ENV === "production" && (dados.CRM_LIMITE_SEGREDO ?? "").length < 32) {
    invalidas.add("CRM_LIMITE_SEGREDO");
  }
  // Com a chave do portal, a lista de origens do portal não pode ser vazia: o Clerk pularia a checagem de `azp`.
  if (dados?.CRM_PORTAL_CLERK_SECRET_KEY && dados.CRM_PORTAL_ORIGENS_PERMITIDAS.length === 0) {
    invalidas.add("CRM_PORTAL_ORIGENS_PERMITIDAS");
  }
  // E-mail pelo Resend exige chave e remetente. Só os nomes entram na mensagem, nunca os valores.
  if (dados?.CRM_EMAIL_PROVEDOR === "resend") {
    if (!dados.RESEND_API_KEY) invalidas.add("RESEND_API_KEY");
    if (!dados.CRM_EMAIL_REMETENTE) invalidas.add("CRM_EMAIL_REMETENTE");
  }
  // Em produção, saltos (número) confiariam num X-Forwarded-For vindo de qualquer conexão.
  if (dados && dados.NODE_ENV === "production" && typeof dados.CRM_TRUST_PROXY === "number" && dados.CRM_TRUST_PROXY > 0) {
    invalidas.add("CRM_TRUST_PROXY");
  }
  if (invalidas.size > 0 || !dados) {
    throw new Error(
      `Configuração inválida ou ausente nas variáveis: ${[...invalidas].sort().join(", ")}.`,
    );
  }
  return {
    ambiente: dados.NODE_ENV,
    nivelLog: dados.LOG_LEVEL,
    porta: dados.CRM_API_PORTA,
    host: dados.CRM_API_HOST,
    origensPermitidas: dados.CRM_ORIGENS_PERMITIDAS,
    trustProxy: dados.CRM_TRUST_PROXY,
    origensPublicas: dados.CRM_ORIGENS_PUBLICAS,
    publico: {
      limitePorIp: dados.CRM_PUBLICO_LIMITE_IP,
      limitePorChave: dados.CRM_PUBLICO_LIMITE_CHAVE,
      janelaMs: dados.CRM_PUBLICO_JANELA_MS,
    },
    limiteSegredo:
      dados.NODE_ENV === "production"
        ? (dados.CRM_LIMITE_SEGREDO ?? "")
        : (dados.CRM_LIMITE_SEGREDO ?? SEGREDO_DE_LIMITE_DE_DESENVOLVIMENTO),
    limiteRequisicoes: dados.CRM_LIMITE_REQUISICOES,
    janelaLimiteMs: dados.CRM_JANELA_LIMITE_MS,
    ...(dados.CRM_PORTAL_CLERK_SECRET_KEY
      ? {
          portal: {
            clerkSecretKey: dados.CRM_PORTAL_CLERK_SECRET_KEY,
            origensPermitidas: dados.CRM_PORTAL_ORIGENS_PERMITIDAS,
          },
        }
      : {}),
    ...(dados.CRM_PORTAL_URL_PUBLICA ? { portalUrlPublica: dados.CRM_PORTAL_URL_PUBLICA } : {}),
    email:
      dados.CRM_EMAIL_PROVEDOR === "resend"
        ? { provedor: "resend", chave: dados.RESEND_API_KEY!, remetente: dados.CRM_EMAIL_REMETENTE! }
        : { provedor: "falso" },
    ...(dados.CLERK_SECRET_KEY ? { clerkSecretKey: dados.CLERK_SECRET_KEY } : {}),
    ...(dados.DATABASE_URL ? { databaseUrl: dados.DATABASE_URL } : {}),
  };
}
