import { Fragment, useCallback, useState } from "react";
import { Link, Outlet, useLocation } from "react-router";
import { useAuth } from "@clerk/react";
import { useQueryClient } from "@tanstack/react-query";
import type { RespostaEu } from "@mosaico-crm/contracts";
import {
  Botao,
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
  EstadoCarregando,
  EstadoErro,
  Separator,
  SidebarProvider,
} from "@mosaico-crm/ui";
import { ErroApi } from "../api/cliente";
import { useEu } from "../api/usar-eu";
import { SinoAvisos } from "../componentes/sino-avisos";
import { SemAcesso } from "../paginas/sem-acesso";
import { useCanalTempoReal } from "../tempo-real/contexto";
import { BarraLateral, GatilhoMenu } from "./barra-lateral";
import { gravarSidebarRecolhida, lerSidebarRecolhida } from "./estado-sidebar";
import { MenuPerfil } from "./menu-perfil";
import { menuPara, trilhaDe } from "./navegacao";


function useSair() {
  const { signOut } = useAuth();
  const queryClient = useQueryClient();
  return useCallback(() => {
    queryClient.clear();
    void signOut();
  }, [queryClient, signOut]);
}

/** Moldura das páginas: carrega o perfil (`/eu`), monta o menu pelas capacidades e repassa o perfil às rotas. */
export function Casca() {
  const eu = useEu();
  const sair = useSair();
  return eu.isSuccess ? <CascaComPerfil usuario={eu.data} sair={sair} /> : <CascaCarregando eu={eu} sair={sair} />;
}

function CascaCarregando({ eu, sair }: { eu: ReturnType<typeof useEu>; sair: () => void }) {
  if (eu.isPending) {
    return <EstadoCarregando rotulo="Carregando seu perfil…" className="min-h-screen" />;
  }

  if (eu.isError) {
    const erro = eu.error;
    if (erro instanceof ErroApi && erro.status === 403) return <SemAcesso aoSair={sair} />;
    // 401 com sessão Clerk ativa: a API recusou um login que o Clerk considera válido.
    // Não encerra sozinho (evita laço de login silencioso): mostra o erro e deixa o Sair explícito.
    // Sem sessão no Clerk, quem cuida é o portão em rotas.tsx, que mostra a entrada.
    const recusada = erro instanceof ErroApi && erro.status === 401;
    const ocorrencia = erro instanceof ErroApi && erro.status >= 500 && erro.requestId ? `Código da ocorrência: ${erro.requestId}. ` : "";
    const titulo = recusada ? "A API não aceitou sua sessão." : "Não foi possível carregar seu perfil.";
    const detalhe = recusada
      ? `${ocorrencia}Saia e entre de novo. Se continuar, avise o administrador.`
      : ocorrencia !== ""
        ? `${ocorrencia}Informe-o ao administrador se o problema continuar.`
        : "Verifique sua conexão e tente de novo.";
    return (
      <div className="flex min-h-screen flex-col items-center justify-center">
        <EstadoErro titulo={titulo} descricao={detalhe} aoTentarNovamente={() => void eu.refetch()} />
        <Botao variante="secundario" tamanho="sm" onClick={sair}>
          Sair
        </Botao>
      </div>
    );
  }

  return <EstadoCarregando className="min-h-screen" />;
}

function Trilha() {
  const { pathname } = useLocation();
  const migalhas = trilhaDe(pathname);
  if (migalhas.length === 0) return null;
  return (
    <Breadcrumb>
      <BreadcrumbList>
        {migalhas.map((m, i) => {
          const ultima = i === migalhas.length - 1;
          return (
            <Fragment key={`${m.rotulo}-${i}`}>
              {i > 0 ? <BreadcrumbSeparator /> : null}
              <BreadcrumbItem className={i === 0 ? "hidden sm:inline-flex" : undefined}>
                {ultima ? (
                  <BreadcrumbPage>{m.rotulo}</BreadcrumbPage>
                ) : m.caminho ? (
                  <BreadcrumbLink asChild>
                    <Link to={m.caminho}>{m.rotulo}</Link>
                  </BreadcrumbLink>
                ) : (
                  <span>{m.rotulo}</span>
                )}
              </BreadcrumbItem>
            </Fragment>
          );
        })}
      </BreadcrumbList>
    </Breadcrumb>
  );
}

/** Só com o perfil carregado (usuário ATIVO no CRM) o canal de avisos é aberto. */
function CascaComPerfil({ usuario, sair }: { usuario: RespostaEu; sair: () => void }) {
  const tempoReal = useCanalTempoReal();
  const [aberta, setAberta] = useState(() => !lerSidebarRecolhida());
  return (
    <SidebarProvider
      open={aberta}
      onOpenChange={(valor) => {
        setAberta(valor);
        gravarSidebarRecolhida(!valor);
      }}
    >
      {/* Primeiro foco da página: pula a sidebar e o cabeçalho. */}
      <a
        href="#conteudo"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("conteudo")?.focus();
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground focus:ring-2 focus:ring-ring focus:outline-none"
      >
        Pular para o conteúdo
      </a>
      <BarraLateral grupos={menuPara(usuario.capacidades)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b border-divisor bg-superficie px-4">
          <GatilhoMenu />
          <Separator orientation="vertical" className="mr-1 h-5" />
          <Trilha />
          <div className="ml-auto flex items-center gap-2">
            <SinoAvisos estado={tempoReal} />
            <MenuPerfil usuario={usuario} sair={sair} />
          </div>
        </header>
        <main id="conteudo" tabIndex={-1} className="flex-1 px-6 py-8 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
          <Outlet context={usuario} />
        </main>
      </div>
    </SidebarProvider>
  );
}
