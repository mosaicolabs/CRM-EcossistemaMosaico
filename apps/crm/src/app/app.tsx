import { useEffect, useRef, useState } from "react";
import { useAuth } from "@clerk/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router";
import { criarClienteApi } from "../api/cliente";
import { ClienteApiProvider } from "../api/contexto";
import { criarQueryClient } from "./query-client";
import { Rotas } from "./rotas";

/** Liga o Clerk ao cliente de API. O token vive só no SDK do Clerk: é pedido a cada requisição. */
export function App({ urlApi }: { urlApi: string }) {
  const { getToken, isLoaded, isSignedIn } = useAuth();
  const clerk = useRef({ getToken });
  const [queryClient] = useState(criarQueryClient);

  useEffect(() => {
    clerk.current = { getToken };
  }, [getToken]);

  useEffect(() => {
    if (isLoaded && !isSignedIn) queryClient.clear();
  }, [isLoaded, isSignedIn, queryClient]);

  const [cliente] = useState(() =>
    criarClienteApi({
      baseURL: urlApi,
      obterToken: () => clerk.current.getToken(),
    }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <ClienteApiProvider cliente={cliente}>
        <BrowserRouter>
          <Rotas />
        </BrowserRouter>
      </ClienteApiProvider>
    </QueryClientProvider>
  );
}
