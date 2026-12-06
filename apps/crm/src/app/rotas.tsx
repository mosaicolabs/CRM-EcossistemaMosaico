import { lazy, Suspense, type ReactNode } from "react";
import { useAuth } from "@clerk/react";
import { Navigate, Route, Routes } from "react-router";
import { EstadoCarregando } from "@mosaico-crm/ui";
import { Campanhas } from "../paginas/configuracao/campanhas";
import { Chaves } from "../paginas/configuracao/chaves";
import { Contas } from "../paginas/configuracao/contas";
import { FilaDetalhe } from "../paginas/configuracao/fila-detalhe";
import { Filas } from "../paginas/configuracao/filas";
import { FunilDetalhe } from "../paginas/configuracao/funil-detalhe";
import { Funis } from "../paginas/configuracao/funis";
import { Landings } from "../paginas/configuracao/landings";
import { Nichos } from "../paginas/configuracao/nichos";
import { Ofertas } from "../paginas/configuracao/ofertas";
import { Usuarios } from "../paginas/configuracao/usuarios";
import { AtendenteHorario } from "../paginas/configuracao/atendente-horario";
import { Entrar } from "../paginas/entrar";
import { Inicio } from "../paginas/inicio";
import { ExigeCapacidade, NaoEncontrada } from "../paginas/sem-permissao";
import { Casca } from "./casca";

// Telas de operação em pedaços próprios (a tabela da fila é pesada): carregam ao abrir a rota.
const FilaLeads = lazy(() => import("../paginas/operacao/fila-leads").then((m) => ({ default: m.FilaLeads })));
const FichaLead = lazy(() => import("../paginas/operacao/ficha-lead").then((m) => ({ default: m.FichaLead })));
// Painel em pedaço próprio: o Recharts só carrega ao abrir a rota (não pesa no pedaço principal).
const PainelInicial = lazy(() => import("../paginas/painel/painel").then((m) => ({ default: m.PainelInicial })));
const MinhasTarefas = lazy(() => import("../paginas/operacao/minhas-tarefas").then((m) => ({ default: m.MinhasTarefas })));

const exige = (capacidade: string, pagina: ReactNode) => (
  <ExigeCapacidade capacidade={capacidade}>
    <Suspense fallback={<EstadoCarregando />}>{pagina}</Suspense>
  </ExigeCapacidade>
);

/** Portão de sessão (Clerk) e as rotas do app. O roteador (Browser ou Memory) fica em quem monta. */
export function Rotas() {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded) return <EstadoCarregando className="min-h-screen" />;
  if (!isSignedIn) return <Entrar />;
  return (
    <Routes>
      <Route element={<Casca />}>
        <Route index element={<Navigate to="/inicio" replace />} />
        <Route path="inicio" element={<Inicio />} />
        <Route path="painel" element={exige("painel.ver", <PainelInicial />)} />
        <Route path="leads" element={exige("leads.ver", <FilaLeads />)} />
        <Route path="leads/:id" element={exige("leads.ver", <FichaLead />)} />
        <Route path="tarefas" element={exige("leads.trabalhar", <MinhasTarefas />)} />
        <Route path="reserva" element={exige("filas.configurar", <FilaLeads reserva />)} />
        <Route path="configuracao">
          <Route path="contas" element={exige("catalogo.configurar", <Contas />)} />
          <Route path="ofertas" element={exige("catalogo.configurar", <Ofertas />)} />
          <Route path="campanhas" element={exige("catalogo.configurar", <Campanhas />)} />
          <Route path="nichos" element={exige("catalogo.configurar", <Nichos />)} />
          <Route path="landings" element={exige("catalogo.configurar", <Landings />)} />
          <Route path="chaves" element={exige("catalogo.configurar", <Chaves />)} />
          <Route path="filas" element={exige("filas.configurar", <Filas />)} />
          <Route path="filas/:id" element={exige("filas.configurar", <FilaDetalhe />)} />
          <Route path="funis" element={exige("funis.configurar", <Funis />)} />
          <Route path="funis/:id" element={exige("funis.configurar", <FunilDetalhe />)} />
          <Route path="atendentes/:usuarioId" element={exige("filas.configurar", <AtendenteHorario />)} />
          <Route path="usuarios" element={exige("usuarios.gerenciar", <Usuarios />)} />
        </Route>
        <Route path="*" element={<NaoEncontrada />} />
      </Route>
    </Routes>
  );
}
