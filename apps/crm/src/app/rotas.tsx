import { lazy, Suspense, type ReactNode } from "react";
import { useAuth } from "@clerk/react";
import { Navigate, Route, Routes } from "react-router";
import { EstadoCarregando } from "@mosaico-crm/ui";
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
// Contatos (Tarefa G) em pedaço próprio: a lista e a busca só carregam ao abrir a rota.
const Contatos = lazy(() => import("../paginas/relacionamento/contatos").then((m) => ({ default: m.Contatos })));
// Empresas (Tarefa H): cartões e detalhe em pedaços próprios, como os contatos.
const Empresas = lazy(() => import("../paginas/relacionamento/empresas").then((m) => ({ default: m.Empresas })));
const EmpresaDetalhe = lazy(() => import("../paginas/relacionamento/empresa-detalhe").then((m) => ({ default: m.EmpresaDetalhe })));
// Telas de configuração também em pedaços próprios: sem isso, Sheet, DropdownMenu, AlertDialog e TanStack Table entram no pedaço principal.
const Campanhas = lazy(() => import("../paginas/configuracao/campanhas").then((m) => ({ default: m.Campanhas })));
const Chaves = lazy(() => import("../paginas/configuracao/chaves").then((m) => ({ default: m.Chaves })));
const Contas = lazy(() => import("../paginas/configuracao/contas").then((m) => ({ default: m.Contas })));
const FilaDetalhe = lazy(() => import("../paginas/configuracao/fila-detalhe").then((m) => ({ default: m.FilaDetalhe })));
const Filas = lazy(() => import("../paginas/configuracao/filas").then((m) => ({ default: m.Filas })));
const FunilDetalhe = lazy(() => import("../paginas/configuracao/funil-detalhe").then((m) => ({ default: m.FunilDetalhe })));
const Funis = lazy(() => import("../paginas/configuracao/funis").then((m) => ({ default: m.Funis })));
const Landings = lazy(() => import("../paginas/configuracao/landings").then((m) => ({ default: m.Landings })));
const Nichos = lazy(() => import("../paginas/configuracao/nichos").then((m) => ({ default: m.Nichos })));
const Ofertas = lazy(() => import("../paginas/configuracao/ofertas").then((m) => ({ default: m.Ofertas })));
const Usuarios = lazy(() => import("../paginas/configuracao/usuarios").then((m) => ({ default: m.Usuarios })));
const AtendenteHorario = lazy(() => import("../paginas/configuracao/atendente-horario").then((m) => ({ default: m.AtendenteHorario })));
// Avaliação de afiliados (Tarefa E): critérios e regra da nota, só para quem avalia.
const Criterios = lazy(() => import("../paginas/configuracao/criterios").then((m) => ({ default: m.Criterios })));
const RegraNota = lazy(() => import("../paginas/configuracao/regra-nota").then((m) => ({ default: m.RegraNota })));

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
        <Route path="contatos" element={exige("leads.ver", <Contatos />)} />
        <Route path="empresas" element={exige("painel.ver", <Empresas />)} />
        <Route path="empresas/:id" element={exige("painel.ver", <EmpresaDetalhe />)} />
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
          <Route path="criterios" element={exige("afiliados.avaliar", <Criterios />)} />
          <Route path="regra-nota" element={exige("afiliados.avaliar", <RegraNota />)} />
          <Route path="usuarios" element={exige("usuarios.gerenciar", <Usuarios />)} />
        </Route>
        <Route path="*" element={<NaoEncontrada />} />
      </Route>
    </Routes>
  );
}
