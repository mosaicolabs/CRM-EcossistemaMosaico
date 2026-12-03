import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ClerkProvider } from "@clerk/react";
import { lerAmbiente } from "./ambiente";
import { App } from "./app/app";
import { ConfiguracaoAusente } from "./paginas/configuracao-ausente";
import "./estilos.css";

const raiz = document.getElementById("raiz");
if (raiz === null) throw new Error("Elemento #raiz não encontrado.");

const ambiente = lerAmbiente(import.meta.env);

createRoot(raiz).render(
  <StrictMode>
    {ambiente.ok ? (
      <ClerkProvider publishableKey={ambiente.chavePublicaClerk} telemetry={false} afterSignOutUrl="/">
        <App urlApi={ambiente.urlApi} />
      </ClerkProvider>
    ) : (
      <ConfiguracaoAusente ausentes={ambiente.ausentes} />
    )}
  </StrictMode>,
);
