import { z } from "zod";

export interface ConfigApi {
  ambiente: "development" | "test" | "production";
  /** Nível do pino (LOG_LEVEL). */
  nivelLog: string;
  porta: number;
  /** Interface de escuta. Local: só loopback. */
  host?: string;
  origensPermitidas: string[];
  /** Saltos de proxy confiáveis (Cloudflare Tunnel -> container = 1). */
  trustProxy: number;
  limiteRequisicoes: number;
  janelaLimiteMs: number;
  /** Só preenchidos no boot real (server/worker/CLI), nunca nos testes. */
  clerkSecretKey?: string;
  databaseUrl?: string;
}

const esquemaOrigem = z.url().refine((v) => /^https?:\/\//.test(v));

const esquemaEnv = z.object({
  // Fail-safe: sem NODE_ENV explícito, vale "production" (nada de stack trace no envelope).
  NODE_ENV: z.enum(["development", "test", "production"]).default("production"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  CRM_API_PORTA: z.coerce.number().int().min(1).max(65535).default(3333),
  CRM_API_HOST: z.string().min(1).default("127.0.0.1"),
  CRM_ORIGENS_PERMITIDAS: z
    .string()
    .default("")
    .transform((v) =>
      v
        .split(",")
        .map((o) => o.trim())
        .filter((o) => o.length > 0),
    )
    .pipe(z.array(esquemaOrigem))
    .transform((lista) => lista.map((o) => new URL(o).origin)),
  CRM_TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(1),
  CRM_LIMITE_REQUISICOES: z.coerce.number().int().min(1).default(300),
  CRM_JANELA_LIMITE_MS: z.coerce.number().int().min(1000).default(15 * 60 * 1000),
  CLERK_SECRET_KEY: z.string().min(1).optional(),
  DATABASE_URL: z.string().min(1).optional(),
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
    limiteRequisicoes: dados.CRM_LIMITE_REQUISICOES,
    janelaLimiteMs: dados.CRM_JANELA_LIMITE_MS,
    ...(dados.CLERK_SECRET_KEY ? { clerkSecretKey: dados.CLERK_SECRET_KEY } : {}),
    ...(dados.DATABASE_URL ? { databaseUrl: dados.DATABASE_URL } : {}),
  };
}
