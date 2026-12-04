import { z } from "zod";

export const PERFIS_API = ["CEO", "GESTOR_PARCEIRO", "GESTOR_AFILIADOS", "ATENDENTE"] as const;
export const ESTADOS_API = ["CONVIDADO", "ATIVO", "INATIVO"] as const;

const perfil = z.enum(PERFIS_API);
const id = z.uuid();

export const respostaEu = z.object({
  id: z.string(),
  nome: z.string(),
  perfil,
  capacidades: z.array(z.string()),
});
export type RespostaEu = z.infer<typeof respostaEu>;

export const respostaUsuario = z.object({
  id: z.string(),
  nome: z.string(),
  email: z.string(),
  perfil,
  estado: z.enum(ESTADOS_API),
  contas: z.array(z.string()),
});
export type RespostaUsuario = z.infer<typeof respostaUsuario>;

export const respostaListaUsuarios = z.object({
  itens: z.array(respostaUsuario),
  total: z.number().int(),
  limite: z.number().int(),
  deslocamento: z.number().int(),
});
export type RespostaListaUsuarios = z.infer<typeof respostaListaUsuarios>;

/** Estritos: campos desconhecidos (ex.: tentativa de mandar `estado`) são recusados. */
export const corpoConvidarUsuario = z.strictObject({
  email: z.string().max(254),
  nome: z.string().max(120),
  perfil,
  contas: z.array(id).max(200).optional(),
});
export type CorpoConvidarUsuario = z.infer<typeof corpoConvidarUsuario>;

export const corpoAlterarPerfil = z.strictObject({
  perfil,
  contas: z.array(id).max(200).optional(),
});
export type CorpoAlterarPerfil = z.infer<typeof corpoAlterarPerfil>;

/** Carteira de contas do GESTOR_PARCEIRO (D7). Cada conta precisa existir no catálogo. */
export const corpoAlterarContas = z.strictObject({ contas: z.array(id).max(200) });
export type CorpoAlterarContas = z.infer<typeof corpoAlterarContas>;

/** Rotas sem parâmetros de consulta: qualquer um é recusado. */
export const consultaVazia = z.strictObject({});

export const paramsUsuario = z.strictObject({ id });

export const limiteMaximoListagem = 50;
export const consultaListarUsuarios = z.strictObject({
  limite: z.coerce.number().int().min(1).max(limiteMaximoListagem).default(20),
  deslocamento: z.coerce.number().int().min(0).max(1_000_000).default(0),
});
export type ConsultaListarUsuarios = z.infer<typeof consultaListarUsuarios>;
