import axios, { type AxiosAdapter, type AxiosInstance } from "axios";
import type { RespostaEu } from "@mosaico-crm/contracts";

/** Erro da API já traduzido do envelope `{ erro: { codigo, mensagem, requestId } }`. */
export class ErroApi extends Error {
  readonly status: number;
  readonly codigo: string;
  readonly requestId: string | undefined;
  /** Nome do campo recusado (`detalhes.campo` do envelope), quando a API informa. Nunca um valor. */
  readonly campo: string | undefined;
  /** Motivo estável do `CONFLITO` (`detalhes.motivo`), para o catálogo de mensagens. Nunca texto livre. */
  readonly motivo: string | undefined;

  constructor(dados: {
    status: number;
    codigo: string;
    mensagem: string;
    requestId: string | undefined;
    campo?: string | undefined;
    motivo?: string | undefined;
  }) {
    // Texto neutro: a mensagem do servidor não é guardada no Error.message (nenhuma tela deve exibi-la).
    super(`Falha na API (${dados.codigo}).`);
    this.name = "ErroApi";
    this.status = dados.status;
    this.codigo = dados.codigo;
    this.requestId = dados.requestId;
    this.campo = dados.campo;
    this.motivo = dados.motivo;
  }
}

export type MetodoHttp = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";

/** Uma chamada à API do CRM. `caminho` relativo a `/api/crm/v1`, já com os ids codificados. */
export interface Requisicao {
  metodo: MetodoHttp;
  caminho: string;
  consulta?: Record<string, string | number | boolean | undefined>;
  corpo?: unknown;
}

export interface ClienteApi {
  buscarEu(): Promise<RespostaEu>;
  /** Devolve o corpo cru da resposta (`undefined` em 204); quem chama valida com o contrato. */
  requisitar(requisicao: Requisicao): Promise<unknown>;
}

export interface OpcoesClienteApi {
  baseURL: string;
  /** Pede o token ao SDK do Clerk a cada requisição. Nunca é guardado. */
  obterToken: () => Promise<string | null>;
  /** Só para testes. */
  adapter?: AxiosAdapter;
}

function texto(valor: unknown): string | undefined {
  return typeof valor === "string" && valor !== "" ? valor : undefined;
}

function traduzirErro(erro: unknown): ErroApi {
  if (!axios.isAxiosError(erro) || erro.response === undefined) {
    return new ErroApi({ status: 0, codigo: "SEM_RESPOSTA", mensagem: "Sem resposta do servidor.", requestId: undefined });
  }
  const { status, data, headers } = erro.response;
  const corpo = (typeof data === "object" && data !== null ? (data as { erro?: unknown }).erro : undefined) as
    | Record<string, unknown>
    | undefined;
  const detalhes = (typeof corpo?.detalhes === "object" && corpo.detalhes !== null ? corpo.detalhes : {}) as Record<
    string,
    unknown
  >;
  return new ErroApi({
    status,
    codigo: texto(corpo?.codigo) ?? "DESCONHECIDO",
    mensagem: texto(corpo?.mensagem) ?? "Erro na requisição.",
    requestId: texto(corpo?.requestId) ?? texto(headers["x-request-id"]),
    campo: texto(detalhes.campo),
    motivo: texto(detalhes.motivo),
  });
}

function ehRespostaEu(dados: unknown): dados is RespostaEu {
  if (typeof dados !== "object" || dados === null) return false;
  const d = dados as Record<string, unknown>;
  return (
    typeof d.id === "string" &&
    typeof d.nome === "string" &&
    typeof d.perfil === "string" &&
    Array.isArray(d.capacidades)
  );
}

export function criarClienteApi(opcoes: OpcoesClienteApi): ClienteApi {
  const http: AxiosInstance = axios.create({
    baseURL: opcoes.baseURL,
    timeout: 15_000,
    withCredentials: false,
    ...(opcoes.adapter ? { adapter: opcoes.adapter } : {}),
  });

  http.interceptors.request.use(async (config) => {
    const token = await opcoes.obterToken();
    if (token) config.headers.set("Authorization", `Bearer ${token}`);
    return config;
  });

  http.interceptors.response.use(
    (resposta) => resposta,
    // Só traduz. Quem decide o que fazer com 401 é a Casca (e o portão de sessão do Clerk).
    (erro: unknown) => Promise.reject(traduzirErro(erro)),
  );

  return {
    async buscarEu() {
      const { data } = await http.get<unknown>("/api/crm/v1/eu");
      if (!ehRespostaEu(data)) {
        throw new ErroApi({ status: 0, codigo: "RESPOSTA_INVALIDA", mensagem: "Resposta inesperada.", requestId: undefined });
      }
      return data;
    },
    async requisitar({ metodo, caminho, consulta, corpo }) {
      const { data, status } = await http.request<unknown>({
        method: metodo,
        url: `/api/crm/v1${caminho}`,
        ...(consulta ? { params: consulta } : {}),
        ...(corpo !== undefined ? { data: corpo } : {}),
      });
      return status === 204 ? undefined : data;
    },
  };
}
