import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import type { RespostaEu } from "@mosaico-crm/contracts";
import { Toaster } from "@mosaico-crm/ui";
import { ClienteApiProvider } from "../src/api/contexto";
import { ErroApi, type ClienteApi, type Requisicao } from "../src/api/cliente";
import { Rotas } from "../src/app/rotas";
import { TempoRealProvider, type ConfigTempoReal } from "../src/tempo-real/contexto";

export const euCeo: RespostaEu = {
  id: "11111111-1111-4111-8111-111111111111",
  nome: "Marina Souza",
  perfil: "CEO",
  capacidades: [
    "usuarios.gerenciar",
    "auditoria.ver",
    "catalogo.configurar",
    "filas.configurar",
    "funis.configurar",
    "leads.ver",
    "leads.trabalhar",
    "afiliados.avaliar",
    "painel.ver",
  ],
};

export const euAtendente: RespostaEu = {
  id: "22222222-2222-4222-8222-222222222222",
  nome: "Paulo Lima",
  perfil: "ATENDENTE",
  capacidades: ["leads.ver", "leads.trabalhar"],
};

/** Página vazia no formato das listas da API. */
export const paginaVazia = { itens: [], total: 0, limite: 50, deslocamento: 0 };
export const pagina = (itens: unknown[]) => ({ itens, total: itens.length, limite: 50, deslocamento: 0 });

export function clienteFalso(
  buscarEu: ClienteApi["buscarEu"],
  requisitar: ClienteApi["requisitar"] = async () => paginaVazia,
): ClienteApi {
  return { buscarEu, requisitar };
}

/** `requisitar` falso por "MÉTODO caminho"; o que não estiver no mapa devolve uma página vazia. */
export function rotasFalsas(respostas: Record<string, (r: Requisicao) => unknown>): ClienteApi["requisitar"] {
  return async (r) => {
    const resposta = respostas[`${r.metodo} ${r.caminho}`];
    if (resposta) return resposta(r);
    if (r.metodo === "GET") return paginaVazia;
    throw new Error(`rota não esperada no teste: ${r.metodo} ${r.caminho}`);
  };
}

/** Monta o app numa rota. Com `tempoReal`, o canal de avisos usa o WebSocket simulado do teste. */
/** Última query da URL do roteador de teste (o MemoryRouter não mexe em `window.location`). */
export const localizacaoDeTeste = { search: "" };

function SondaDeLocalizacao() {
  localizacaoDeTeste.search = useLocation().search;
  return null;
}

export function renderizarApp(cliente: ClienteApi, rota = "/", tempoReal?: ConfigTempoReal) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const rotas = (
    <MemoryRouter initialEntries={[rota]}>
      <SondaDeLocalizacao />
      <Rotas />
    </MemoryRouter>
  );
  return render(
    <QueryClientProvider client={queryClient}>
      <ClienteApiProvider cliente={cliente}>{tempoReal ? <TempoRealProvider config={tempoReal}>{rotas}</TempoRealProvider> : rotas}
        <Toaster />
      </ClienteApiProvider>
    </QueryClientProvider>,
  );
}

export function erroApi(status: number, codigo: string, requestId: string | undefined): ErroApi {
  return new ErroApi({ status, codigo, mensagem: "x", requestId });
}
