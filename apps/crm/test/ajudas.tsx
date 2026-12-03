import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import type { RespostaEu } from "@mosaico-crm/contracts";
import { ClienteApiProvider } from "../src/api/contexto";
import { ErroApi, type ClienteApi } from "../src/api/cliente";
import { Rotas } from "../src/app/rotas";

export const euCeo: RespostaEu = {
  id: "11111111-1111-4111-8111-111111111111",
  nome: "Marina Souza",
  perfil: "CEO",
  capacidades: ["usuarios:gerir"],
};

export function clienteFalso(buscarEu: ClienteApi["buscarEu"]): ClienteApi {
  return { buscarEu };
}

export function renderizarApp(cliente: ClienteApi) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ClienteApiProvider cliente={cliente}>
        <Rotas />
      </ClienteApiProvider>
    </QueryClientProvider>,
  );
}

export function erroApi(status: number, codigo: string, requestId: string | undefined): ErroApi {
  return new ErroApi({ status, codigo, mensagem: "x", requestId });
}
