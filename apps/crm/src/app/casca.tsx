import { useCallback } from "react";
import { Outlet } from "react-router";
import { useAuth } from "@clerk/react";
import { useQueryClient } from "@tanstack/react-query";
import { SignOutIcon } from "@phosphor-icons/react";
import type { RespostaEu } from "@mosaico-crm/contracts";
import { Botao, EstadoCarregando, EstadoErro, Icone } from "@mosaico-crm/ui";
import { ErroApi } from "../api/cliente";
import { useEu } from "../api/usar-eu";
import { SinoAvisos } from "../componentes/sino-avisos";
import { SemAcesso } from "../paginas/sem-acesso";
import { useCanalTempoReal } from "../tempo-real/contexto";
import { MenuLateral } from "./menu-lateral";
import { menuPara } from "./navegacao";

const ROTULO_PERFIL: Record<string, string> = {
  CEO: "CEO",
  GESTOR_PARCEIRO: "Gestor de parceiro",
  GESTOR_AFILIADOS: "Gestor de afiliados",
  ATENDENTE: "Atendente",
};

export function rotuloPerfil(perfil: string): string {
  return ROTULO_PERFIL[perfil] ?? perfil;
}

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
    const ocorrencia = erro instanceof ErroApi && erro.requestId ? `Código da ocorrência: ${erro.requestId}. ` : "";
    const titulo = recusada ? "A API não aceitou sua sessão." : "Não foi possível carregar seu perfil.";
    const detalhe = recusada
      ? `${ocorrencia}Saia e entre de novo. Se continuar, informe o código ao administrador.`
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

/** Só com o perfil carregado (usuário ATIVO no CRM) o canal de avisos é aberto. */
function CascaComPerfil({ usuario, sair }: { usuario: RespostaEu; sair: () => void }) {
  const tempoReal = useCanalTempoReal();
  return (
    <div className="flex min-h-screen">
      <MenuLateral grupos={menuPara(usuario.capacidades)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-end gap-4 border-b border-divisor bg-superficie px-6 py-3">
          <SinoAvisos estado={tempoReal} />
          <div className="text-right">
            <p className="text-sm font-semibold text-texto">{usuario.nome}</p>
            <p className="text-xs text-texto-suave">{rotuloPerfil(usuario.perfil)}</p>
          </div>
          <Botao variante="secundario" tamanho="sm" onClick={sair}>
            <Icone icone={SignOutIcon} size={16} />
            Sair
          </Botao>
        </header>
        <main className="flex-1 px-6 py-8">
          <Outlet context={usuario} />
        </main>
      </div>
    </div>
  );
}
