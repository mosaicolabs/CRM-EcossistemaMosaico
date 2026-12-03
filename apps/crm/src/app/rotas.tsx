import { useAuth } from "@clerk/react";
import { HouseIcon } from "@phosphor-icons/react";
import { EstadoCarregando } from "@mosaico-crm/ui";
import { Entrar } from "../paginas/entrar";
import { Inicio } from "../paginas/inicio";
import { Casca, type DestinoComPagina } from "./casca";

/** Destinos do menu. A Fase 0 só tem o início; as áreas de trabalho entram nas próximas fases. */
export const DESTINOS: readonly DestinoComPagina[] = [
  { id: "inicio", rotulo: "Início", icone: HouseIcon, Pagina: Inicio },
];

export function Rotas() {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded) return <EstadoCarregando className="min-h-screen" />;
  if (!isSignedIn) return <Entrar />;
  return <Casca destinos={DESTINOS} />;
}
