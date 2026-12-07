import { createContext, useContext, type ReactNode } from "react";
import type { ClientePortal } from "./cliente";

const ContextoClientePortal = createContext<ClientePortal | null>(null);

export function ClientePortalProvider({ cliente, children }: { cliente: ClientePortal; children: ReactNode }) {
  return <ContextoClientePortal.Provider value={cliente}>{children}</ContextoClientePortal.Provider>;
}

export function useClientePortal(): ClientePortal {
  const cliente = useContext(ContextoClientePortal);
  if (cliente === null) throw new Error("useClientePortal fora do ClientePortalProvider.");
  return cliente;
}
