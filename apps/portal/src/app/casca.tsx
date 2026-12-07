import { useCallback } from "react";
import { NavLink, Outlet } from "react-router";
import { useAuth } from "@clerk/react";
import { useQueryClient } from "@tanstack/react-query";
import type { RespostaSessaoPortal } from "@mosaico-crm/contracts";
import { Button, EstadoCarregando, EstadoErro } from "@mosaico-crm/ui";
import { ErroApi } from "../api/cliente";
import { usarSessaoPortal } from "../api/sessao";
import { SemAcesso } from "../paginas/sem-acesso";
import { Logo } from "./logo";
import { itensDoMenu } from "./navegacao";
import { mensagemAmigavel } from "../erros/mensagens";

function useSair() {
  const { signOut } = useAuth();
  const queryClient = useQueryClient();
  return useCallback(() => {
    queryClient.clear();
    void signOut();
  }, [queryClient, signOut]);
}

/** Moldura do portal: carrega a sessão (conta e nível), monta o menu pelo nível e repassa a sessão às telas. */
export function Casca() {
  const sessao = usarSessaoPortal();
  const sair = useSair();

  if (sessao.isPending) return <EstadoCarregando rotulo="Carregando seu acesso…" className="min-h-screen" />;

  if (sessao.isError) {
    const erro = sessao.error;
    if (erro instanceof ErroApi && erro.status === 403) return <SemAcesso aoSair={sair} />;
    // 401 com login do Clerk ativo: a API recusou a sessão. Não sai sozinho (evita laço); mostra o Sair.
    if (erro instanceof ErroApi && erro.status === 401) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center">
          <EstadoErro titulo="Não foi possível confirmar seu acesso. Saia e entre de novo." descricao="Se continuar, fale com [PENDENTE: contato da Mosaico]." />
          <Button variant="outline" size="sm" className="min-h-11" onClick={sair}>
            Sair
          </Button>
        </div>
      );
    }
    const { titulo, descricao, suporte } = mensagemAmigavel(erro);
    const detalhe = suporte ? `${descricao} Código da ocorrência: ${suporte}.` : descricao;
    return (
      <div className="flex min-h-screen flex-col items-center justify-center">
        <EstadoErro titulo={titulo} descricao={detalhe} aoTentarNovamente={() => void sessao.refetch()} />
        <Button variant="outline" size="sm" className="min-h-11" onClick={sair}>
          Sair
        </Button>
      </div>
    );
  }

  return <Moldura sessao={sessao.data} sair={sair} />;
}

function Moldura({ sessao, sair }: { sessao: RespostaSessaoPortal; sair: () => void }) {
  const itens = itensDoMenu(sessao.nivel);
  return (
    <div className="flex min-h-screen flex-col bg-fundo text-texto">
      {/* Primeiro foco da página: pula o menu. */}
      <a
        href="#conteudo"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("conteudo")?.focus();
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-marca focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-texto-sobre-marca focus:ring-2 focus:ring-anel-foco focus:outline-none"
      >
        Pular para o conteúdo
      </a>
      <header className="flex items-center justify-between gap-4 bg-grafite px-4 py-3 sm:px-6">
        <Logo className="h-7 w-auto" />
        <p className="min-w-0 truncate text-sm font-semibold text-branco">{sessao.nomeConta}</p>
      </header>
      <div className="border-b border-divisor bg-superficie">
        <div className="flex items-center gap-2 px-2 sm:px-6">
          <nav aria-label="Menu do portal" className="flex min-w-0 flex-1 overflow-x-auto">
            <ul className="flex gap-1">
              {itens.map((item) => (
                <li key={item.caminho}>
                  <NavLink
                    to={item.caminho}
                    end={item.caminho === "/"}
                    className="inline-flex min-h-11 items-center border-b-2 border-transparent px-3 text-sm font-medium whitespace-nowrap text-texto-suave hover:text-texto focus-visible:ring-2 focus-visible:ring-anel-foco focus-visible:outline-none aria-[current=page]:border-marca aria-[current=page]:text-texto"
                  >
                    {item.rotulo}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <Button variant="ghost" size="sm" onClick={sair} className="min-h-11 shrink-0">
            Sair
          </Button>
        </div>
      </div>
      <main
        id="conteudo"
        tabIndex={-1}
        className="flex-1 px-4 py-6 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:px-6 sm:py-8"
      >
        <Outlet context={sessao} />
      </main>
    </div>
  );
}
