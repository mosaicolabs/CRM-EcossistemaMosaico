import { QueryClient } from "@tanstack/react-query";
import { ErroApi } from "../api/cliente";

/** 401 e 403 não se resolvem tentando de novo; falhas transitórias têm uma nova tentativa. */
export function criarQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: (tentativas, erro) => {
          if (erro instanceof ErroApi && (erro.status === 401 || erro.status === 403)) return false;
          return tentativas < 1;
        },
      },
    },
  });
}
