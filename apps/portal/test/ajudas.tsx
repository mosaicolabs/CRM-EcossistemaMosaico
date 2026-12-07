import type { ReactNode } from "react";
import { render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { vi } from "vitest";
import type { RespostaSessaoPortal } from "@mosaico-crm/contracts";
import { ErroApi, type ClientePortal } from "../src/api/cliente";
import { ClientePortalProvider } from "../src/api/contexto";
import { Rotas } from "../src/app/rotas";

/** Dados fictícios: nome de conta e ids não são de nenhum parceiro real. */
export function sessaoNivel(nivel: RespostaSessaoPortal["nivel"]): RespostaSessaoPortal {
  return { contaId: "00000000-0000-4000-8000-000000000001", nomeConta: "Parceiro Exemplo", nivel };
}

export function clienteFalso(buscarSessao: ClientePortal["buscarSessao"]): ClientePortal {
  return { buscarSessao, requisitar: vi.fn() };
}

export function erroApi(status: number, codigo: string, requestId: string): ErroApi {
  return new ErroApi({ status, codigo, mensagem: "SQL secreta do servidor", requestId });
}

/** Renderiza as rotas do portal com o cliente dado (dublê), em memória, sem o Clerk real. */
export function renderizarPortal(cliente: ClientePortal, rota = "/") {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const envolver = (children: ReactNode) => (
    <QueryClientProvider client={queryClient}>
      <ClientePortalProvider cliente={cliente}>
        <MemoryRouter initialEntries={[rota]}>{children}</MemoryRouter>
      </ClientePortalProvider>
    </QueryClientProvider>
  );
  return render(envolver(<Rotas />));
}
