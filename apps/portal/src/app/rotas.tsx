import { lazy, Suspense, type ReactNode } from "react";
import { useAuth } from "@clerk/react";
import { Route, Routes, useOutletContext } from "react-router";
import type { RespostaSessaoPortal } from "@mosaico-crm/contracts";
import { EstadoCarregando } from "@mosaico-crm/ui";
import { Entrar } from "../paginas/entrar";
import { NaoEncontrada } from "../paginas/nao-encontrada";
import { Casca } from "./casca";

/**
 * Cada tela é um pedaço separado (`React.lazy`): o bundle inicial só leva a casca e o login. O funil
 * é o único que carrega o gráfico (recharts), e só quando a pessoa abre a tela.
 */
const Inicio = lazy(() => import("../paginas/inicio").then((m) => ({ default: m.Inicio })));
const Funil = lazy(() => import("../paginas/funil").then((m) => ({ default: m.Funil })));
const Leads = lazy(() => import("../paginas/leads").then((m) => ({ default: m.Leads })));
const Lead = lazy(() => import("../paginas/lead").then((m) => ({ default: m.Lead })));
const Vendas = lazy(() => import("../paginas/vendas").then((m) => ({ default: m.Vendas })));
const Landings = lazy(() => import("../paginas/landings").then((m) => ({ default: m.Landings })));
const Avisos = lazy(() => import("../paginas/avisos").then((m) => ({ default: m.Avisos })));

/** Só mostra a tela aos níveis dados; fora deles responde como página inexistente (sem dado, sem pista). */
function ExigeNivel({ niveis, children }: { niveis: RespostaSessaoPortal["nivel"][]; children: ReactNode }) {
  const sessao = useOutletContext<RespostaSessaoPortal>();
  return niveis.includes(sessao.nivel) ? children : <NaoEncontrada />;
}

const NIVEIS_COM_LISTA: RespostaSessaoPortal["nivel"][] = ["2_LISTA", "3_STATUS"];

function Carregando({ children }: { children: ReactNode }) {
  return <Suspense fallback={<EstadoCarregando rotulo="Carregando…" />}>{children}</Suspense>;
}

/** Portão de sessão (Clerk do portal) e as rotas. */
export function Rotas() {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded) return <EstadoCarregando className="min-h-screen" />;
  if (!isSignedIn) return <Entrar />;
  return (
    <Routes>
      <Route element={<Casca />}>
        <Route index element={<Carregando><Inicio /></Carregando>} />
        <Route path="funil" element={<Carregando><Funil /></Carregando>} />
        <Route
          path="leads"
          element={
            <ExigeNivel niveis={NIVEIS_COM_LISTA}>
              <Carregando><Leads /></Carregando>
            </ExigeNivel>
          }
        />
        <Route
          path="leads/:id"
          element={
            <ExigeNivel niveis={NIVEIS_COM_LISTA}>
              <Carregando><Lead /></Carregando>
            </ExigeNivel>
          }
        />
        <Route path="vendas" element={<Carregando><Vendas /></Carregando>} />
        <Route path="landings" element={<Carregando><Landings /></Carregando>} />
        <Route path="avisos" element={<Carregando><Avisos /></Carregando>} />
        <Route path="*" element={<NaoEncontrada />} />
      </Route>
    </Routes>
  );
}
