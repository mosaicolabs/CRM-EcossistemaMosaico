import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { lerAmbiente } from "./ambiente";
import { App } from "./app/app";
import { ProvedorClerk } from "./app/provedor-clerk";
import { ConfiguracaoAusente } from "./paginas/configuracao-ausente";
import "./estilos.css";

const raiz = document.getElementById("raiz");
if (raiz === null) throw new Error("Elemento #raiz não encontrado.");

const ambiente = lerAmbiente(import.meta.env);

createRoot(raiz).render(
  <StrictMode>
    {ambiente.ok ? (
      <ProvedorClerk chavePublica={ambiente.chavePublicaClerk}>
        <App urlApi={ambiente.urlApi} />
      </ProvedorClerk>
    ) : (
      <ConfiguracaoAusente ausentes={ambiente.ausentes} />
    )}
  </StrictMode>,
);
