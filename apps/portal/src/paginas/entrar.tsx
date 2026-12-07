import { SignIn } from "@clerk/react";
import { Logo } from "../app/logo";

/** Entrada do portal: e-mail e senha no Clerk do portal. Sem cadastro: o acesso é liberado pela Mosaico. */
export function Entrar() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-8 bg-grafite px-6 py-10">
      <h1 className="sr-only">Entrar no portal do parceiro Mosaico</h1>
      <Logo className="h-8 w-auto" />
      <SignIn
        routing="hash"
        transferable={false}
        appearance={{
          variables: { colorPrimary: "#F25017", colorPrimaryForeground: "#141414", fontFamily: '"Work Sans", Arial, sans-serif' },
          // Sem o rodapé do Clerk: ele traria o link de cadastro, e o portal não tem cadastro público.
          elements: { footerAction: { display: "none" } },
        }}
      />
    </div>
  );
}
