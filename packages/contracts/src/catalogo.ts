import { z } from "zod";
import { limiteMaximoListagem } from "./acesso.js";

/** Contratos do catálogo (`/api/crm/v1/catalogo/*`, só CEO). Corpos estritos: campo extra é recusado. */

export const JORNADAS_API = ["AFILIADO", "EMPRESA", "COMPRADOR_PARCEIRO"] as const;
export const TIPOS_CONTA_API = ["INTERNA", "PARCEIRO"] as const;
export const NIVEIS_PORTAL_API = ["1_AGREGADO", "2_LISTA", "3_STATUS"] as const;
export const AQUISICOES_API = ["ATIVA", "PASSIVA"] as const;
export const ESTADOS_CHAVE_API = ["INATIVA", "ATIVA"] as const;
/** Frentes da Renda Mosaico que uma conta de parceiro representa (plano 004, D9). */
export const CODIGOS_FRENTE_API = ["radio", "canella", "avenos", "free", "bravite"] as const;

const id = z.uuid();
const nome = z.string().max(120);
const jornada = z.enum(JORNADAS_API);
const tipoConta = z.enum(TIPOS_CONTA_API);
const nivelPortal = z.enum(NIVEIS_PORTAL_API);
const aquisicao = z.enum(AQUISICOES_API);
const estadoChave = z.enum(ESTADOS_CHAVE_API);
const codigoFrente = z.enum(CODIGOS_FRENTE_API);

/** Ao menos um campo num PATCH. */
const naoVazio = <T extends z.ZodRawShape>(forma: T) =>
  z.strictObject(forma).refine((o) => Object.keys(o).length > 0, { message: "corpo vazio" });

const paginacao = {
  limite: z.coerce.number().int().min(1).max(limiteMaximoListagem).default(20),
  deslocamento: z.coerce.number().int().min(0).max(1_000_000).default(0),
};

export const paramsCatalogo = z.strictObject({ id });

// Contas
export const corpoCriarConta = z.strictObject({
  tipo: tipoConta,
  nome,
  nivelPortal: nivelPortal.nullable().optional(),
  codigoFrente: codigoFrente.nullable().optional(),
});
export const corpoAlterarConta = naoVazio({
  nome: nome.optional(),
  nivelPortal: nivelPortal.nullable().optional(),
  codigoFrente: codigoFrente.nullable().optional(),
});
export const consultaListarContas = z.strictObject({ ...paginacao, tipo: tipoConta.optional() });

// Ofertas
export const corpoCriarOferta = z.strictObject({
  contaId: id,
  nome,
  jornada,
  aquisicao: aquisicao.nullable().optional(),
});
export const corpoAlterarOferta = naoVazio({ nome: nome.optional(), aquisicao: aquisicao.nullable().optional() });
export const consultaListarOfertas = z.strictObject({ ...paginacao, contaId: id.optional() });

// Campanhas e nichos
export const corpoCriarCampanha = z.strictObject({ ofertaId: id, nome });
export const corpoRenomear = z.strictObject({ nome });
export const consultaListarCampanhas = z.strictObject({ ...paginacao, ofertaId: id.optional() });
export const corpoCriarNicho = z.strictObject({ campanhaId: id, nome });
export const consultaListarNichos = z.strictObject({ ...paginacao, campanhaId: id.optional() });

// Landings
export const corpoCriarLanding = z.strictObject({
  contaId: id,
  nome,
  subdominio: z.string().max(63).nullable().optional(),
  campanhaId: id.nullable().optional(),
  nichoId: id.nullable().optional(),
  chaveId: id.nullable().optional(),
});
export const corpoAlterarLanding = naoVazio({
  nome: nome.optional(),
  subdominio: z.string().max(63).nullable().optional(),
  chaveId: id.nullable().optional(),
});
export const consultaListarLandings = z.strictObject({ ...paginacao, contaId: id.optional() });

// Chaves de formulário. Sem `jornada`, `valor` nem `estado` no corpo: vêm da oferta e do servidor.
export const corpoCriarChave = z.strictObject({
  ofertaId: id,
  rotulo: z.string().max(120),
  campanhaId: id.nullable().optional(),
  nichoId: id.nullable().optional(),
  filaId: id.nullable().optional(),
});
export const corpoAlterarChave = naoVazio({ rotulo: z.string().max(120).optional(), filaId: id.nullable().optional() });
export const consultaListarChaves = z.strictObject({ ...paginacao, ofertaId: id.optional(), estado: estadoChave.optional() });

// Respostas
export const respostaConta = z.object({
  id: z.string(),
  tipo: tipoConta,
  nome: z.string(),
  nivelPortal: nivelPortal.nullable(),
  codigoFrente: codigoFrente.nullable(),
});
export const respostaOferta = z.object({
  id: z.string(),
  contaId: z.string(),
  nome: z.string(),
  jornada,
  aquisicao: aquisicao.nullable(),
});
export const respostaCampanha = z.object({ id: z.string(), contaId: z.string(), ofertaId: z.string(), nome: z.string() });
export const respostaNicho = z.object({ id: z.string(), campanhaId: z.string(), nome: z.string() });
export const respostaLanding = z.object({
  id: z.string(),
  contaId: z.string(),
  campanhaId: z.string().nullable(),
  nichoId: z.string().nullable(),
  chaveId: z.string().nullable(),
  nome: z.string(),
  subdominio: z.string().nullable(),
});
/** Só o CEO vê o valor da chave (ele configura o formulário com ele). */
export const respostaChave = z.object({
  id: z.string(),
  valor: z.string(),
  rotulo: z.string(),
  jornada,
  contaId: z.string(),
  ofertaId: z.string(),
  campanhaId: z.string().nullable(),
  nichoId: z.string().nullable(),
  filaId: z.string().nullable(),
  estado: estadoChave,
  ativadaEm: z.string().nullable(),
});

const pagina = <T extends z.ZodType>(item: T) =>
  z.object({ itens: z.array(item), total: z.number().int(), limite: z.number().int(), deslocamento: z.number().int() });

export const respostaListaContas = pagina(respostaConta);
export const respostaListaOfertas = pagina(respostaOferta);
export const respostaListaCampanhas = pagina(respostaCampanha);
export const respostaListaNichos = pagina(respostaNicho);
export const respostaListaLandings = pagina(respostaLanding);
export const respostaListaChaves = pagina(respostaChave);

export type RespostaConta = z.infer<typeof respostaConta>;
export type RespostaOferta = z.infer<typeof respostaOferta>;
export type RespostaCampanha = z.infer<typeof respostaCampanha>;
export type RespostaNicho = z.infer<typeof respostaNicho>;
export type RespostaLanding = z.infer<typeof respostaLanding>;
export type RespostaChave = z.infer<typeof respostaChave>;
export type CorpoCriarConta = z.infer<typeof corpoCriarConta>;
export type CorpoAlterarConta = z.infer<typeof corpoAlterarConta>;
export type CorpoCriarOferta = z.infer<typeof corpoCriarOferta>;
export type CorpoAlterarOferta = z.infer<typeof corpoAlterarOferta>;
export type CorpoCriarCampanha = z.infer<typeof corpoCriarCampanha>;
export type CorpoCriarNicho = z.infer<typeof corpoCriarNicho>;
export type CorpoCriarLanding = z.infer<typeof corpoCriarLanding>;
export type CorpoAlterarLanding = z.infer<typeof corpoAlterarLanding>;
export type CorpoCriarChave = z.infer<typeof corpoCriarChave>;
export type CorpoAlterarChave = z.infer<typeof corpoAlterarChave>;
