import type { ReactNode } from "react";
import { useAuth } from "@clerk/react";
import { Route, Routes, useOutletContext } from "react-router";
import type { RespostaSessaoPortal } from "@mosaico-crm/contracts";
import { EstadoCarregando } from "@mosaico-crm/ui";
import { Entrar } from "../paginas/entrar";
import { EmBreve } from "../paginas/em-breve";
import { NaoEncontrada } from "../paginas/nao-encontrada";
import { Casca } from "./casca";

/** Só mostra a tela aos níveis dados; fora deles responde como página inexistente (sem dado, sem pista). */
function ExigeNivel({ niveis, children }: { niveis: RespostaSessaoPortal["nivel"][]; children: ReactNode }) {
  const sessao = useOutletContext<RespostaSessaoPortal>();
  return niveis.includes(sessao.nivel) ? children : <NaoEncontrada />;
}

const NIVEIS_COM_LISTA: RespostaSessaoPortal["nivel"][] = ["2_LISTA", "3_STATUS"];

/** Portão de sessão (Clerk do portal) e as rotas. As telas da Tarefa G entram no lugar dos marcadores. */
export function Rotas() {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded) return <EstadoCarregando className="min-h-screen" />;
  if (!isSignedIn) return <Entrar />;
  return (
    <Routes>
      <Route element={<Casca />}>
        <Route index element={<EmBreve titulo="Início" />} />
        <Route path="funil" element={<EmBreve titulo="Funil" />} />
        <Route
          path="leads"
          element={
            <ExigeNivel niveis={NIVEIS_COM_LISTA}>
              <EmBreve titulo="Leads" />
            </ExigeNivel>
          }
        />
        <Route
          path="leads/:id"
          element={
            <ExigeNivel niveis={NIVEIS_COM_LISTA}>
              <EmBreve titulo="Lead" />
            </ExigeNivel>
          }
        />
        <Route path="vendas" element={<EmBreve titulo="Vendas" />} />
        <Route path="landings" element={<EmBreve titulo="Landings" />} />
        <Route path="avisos" element={<EmBreve titulo="Avisos" />} />
        <Route path="*" element={<NaoEncontrada />} />
      </Route>
    </Routes>
  );
}
