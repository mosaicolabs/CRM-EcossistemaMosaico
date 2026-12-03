import { createContext, useContext, type ReactNode } from "react";
import type { ClienteApi } from "./cliente";

const ClienteApiContexto = createContext<ClienteApi | null>(null);

export function ClienteApiProvider({ cliente, children }: { cliente: ClienteApi; children: ReactNode }) {
  return <ClienteApiContexto.Provider value={cliente}>{children}</ClienteApiContexto.Provider>;
}

export function useClienteApi(): ClienteApi {
  const cliente = useContext(ClienteApiContexto);
  if (cliente === null) throw new Error("ClienteApiProvider ausente.");
  return cliente;
}
