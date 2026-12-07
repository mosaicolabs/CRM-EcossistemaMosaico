import { SignIn } from "@clerk/react";
import { Logo } from "../app/logo";

/** Página de entrada: Google e usuário/senha, com 2FA conforme a instância do Clerk. Sem cadastro: o acesso é por convite. */
export function Entrar() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-8 bg-grafite px-6 py-10">
      <h1 className="sr-only">Entrar no CRM Operação Mosaico</h1>
      <Logo className="h-8 w-auto" />
      <SignIn
        routing="hash"
        transferable={false}
        appearance={{
          variables: { colorPrimary: "#F25017", colorPrimaryForeground: "#141414", fontFamily: '"Geist Variable", Arial, sans-serif' },
          elements: { footerAction: { display: "none" } },
        }}
      />
    </div>
  );
}
