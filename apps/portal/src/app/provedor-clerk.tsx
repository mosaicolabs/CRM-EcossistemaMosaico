import type { ReactNode } from "react";
import { ClerkProvider } from "@clerk/react";
import { ptBR } from "@clerk/localizations";

/** ClerkProvider do portal: login em português do Brasil, sem telemetria. App Clerk próprio (não é o do CRM). */
export function ProvedorClerk({ chavePublica, children }: { chavePublica: string; children: ReactNode }) {
  return (
    <ClerkProvider publishableKey={chavePublica} localization={ptBR} telemetry={false} afterSignOutUrl="/">
      {children}
    </ClerkProvider>
  );
}
