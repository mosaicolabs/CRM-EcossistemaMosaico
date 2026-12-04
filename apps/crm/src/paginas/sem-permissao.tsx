import type { ReactNode } from "react";
import { EstadoVazio } from "@mosaico-crm/ui";
import { useEuAtual } from "../app/eu-atual";

/**
 * Mostra a página só para quem tem a capacidade (vinda do `/eu`). É só conforto de tela: a API
 * recusa de qualquer forma.
 */
export function ExigeCapacidade({ capacidade, children }: { capacidade: string; children: ReactNode }) {
  const eu = useEuAtual();
  if (!eu.capacidades.includes(capacidade)) {
    return <EstadoVazio titulo="Sem permissão para esta área." descricao="Seu perfil não acessa esta configuração. Use o menu para voltar." />;
  }
  return children;
}

export function NaoEncontrada() {
  return <EstadoVazio titulo="Página não encontrada." descricao="Use o menu para escolher uma área." />;
}
