import { useCallback, useEffect, useState, type ComponentType } from "react";
import { useAuth } from "@clerk/react";
import { useQueryClient } from "@tanstack/react-query";
import { SignOutIcon } from "@phosphor-icons/react";
import { Botao, EstadoCarregando, EstadoErro, Icone } from "@mosaico-crm/ui";
import type { RespostaEu } from "@mosaico-crm/contracts";
import { ErroApi } from "../api/cliente";
import { useEu } from "../api/usar-eu";
import { SemAcesso } from "../paginas/sem-acesso";
import { MenuLateral, type Destino } from "./menu-lateral";

export type DestinoComPagina = Destino & { Pagina: ComponentType<{ eu: RespostaEu }> };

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

export function Casca({ destinos }: { destinos: readonly DestinoComPagina[] }) {
  const eu = useEu();
  const sair = useSair();
  const [atual, setAtual] = useState(destinos[0]?.id ?? "");
  const sessaoExpirada = eu.error instanceof ErroApi && eu.error.status === 401;

  // 401: a sessão não vale mais. Encerra e o app volta à página de entrada.
  useEffect(() => {
    if (sessaoExpirada) sair();
  }, [sessaoExpirada, sair]);

  if (eu.isPending) {
    return <EstadoCarregando rotulo="Carregando seu perfil…" className="min-h-screen" />;
  }

  if (eu.isError) {
    const erro = eu.error;
    if (erro instanceof ErroApi && erro.status === 403) return <SemAcesso aoSair={sair} />;
    const detalhe =
      erro instanceof ErroApi && erro.requestId
        ? `Código da ocorrência: ${erro.requestId}. Informe-o ao administrador se o problema continuar.`
        : "Verifique sua conexão e tente de novo.";
    return (
      <div className="flex min-h-screen items-center justify-center">
        <EstadoErro
          titulo="Não foi possível carregar seu perfil."
          descricao={detalhe}
          aoTentarNovamente={() => void eu.refetch()}
        />
      </div>
    );
  }

  const usuario = eu.data;
  const destino = destinos.find((d) => d.id === atual) ?? destinos[0];

  return (
    <div className="flex min-h-screen">
      <MenuLateral destinos={destinos} atual={atual} aoSelecionar={setAtual} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-end gap-4 border-b border-divisor bg-superficie px-6 py-3">
          <div className="text-right">
            <p className="text-sm font-semibold text-texto">{usuario.nome}</p>
            <p className="text-xs text-texto-suave">{rotuloPerfil(usuario.perfil)}</p>
          </div>
          <Botao variante="secundario" tamanho="sm" onClick={sair}>
            <Icone icone={SignOutIcon} size={16} />
            Sair
          </Botao>
        </header>
        <main className="flex-1 px-6 py-8">{destino ? <destino.Pagina eu={usuario} /> : null}</main>
      </div>
    </div>
  );
}
