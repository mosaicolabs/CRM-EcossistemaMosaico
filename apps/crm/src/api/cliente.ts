import axios, { type AxiosAdapter, type AxiosInstance } from "axios";
import type { RespostaEu } from "@mosaico-crm/contracts";

/** Erro da API já traduzido do envelope `{ erro: { codigo, mensagem, requestId } }`. */
export class ErroApi extends Error {
  readonly status: number;
  readonly codigo: string;
  readonly requestId: string | undefined;

  constructor(dados: { status: number; codigo: string; mensagem: string; requestId: string | undefined }) {
    super(dados.mensagem);
    this.name = "ErroApi";
    this.status = dados.status;
    this.codigo = dados.codigo;
    this.requestId = dados.requestId;
  }
}

export interface ClienteApi {
  buscarEu(): Promise<RespostaEu>;
}

export interface OpcoesClienteApi {
  baseURL: string;
  /** Pede o token ao SDK do Clerk a cada requisição. Nunca é guardado. */
  obterToken: () => Promise<string | null>;
  /** Chamado quando a API responde 401: a sessão acabou e o app volta ao login. */
  aoSemSessao: () => void;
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
  return new ErroApi({
    status,
    codigo: texto(corpo?.codigo) ?? "DESCONHECIDO",
    mensagem: texto(corpo?.mensagem) ?? "Erro na requisição.",
    requestId: texto(corpo?.requestId) ?? texto(headers["x-request-id"]),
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
    (erro: unknown) => {
      const traduzido = traduzirErro(erro);
      if (traduzido.status === 401) opcoes.aoSemSessao();
      return Promise.reject(traduzido);
    },
  );

  return {
    async buscarEu() {
      const { data } = await http.get<unknown>("/api/crm/v1/eu");
      if (!ehRespostaEu(data)) {
        throw new ErroApi({ status: 0, codigo: "RESPOSTA_INVALIDA", mensagem: "Resposta inesperada.", requestId: undefined });
      }
      return data;
    },
  };
}
