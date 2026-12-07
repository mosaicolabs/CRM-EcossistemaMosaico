/**
 * Rótulo do responsável de um lead nas listas (fila de leads e contatos). Regra única, usada no
 * servidor e na tela: quem gerencia usuários vê o nome; quem não gerencia vê "Você" (o próprio) ou
 * "Outra pessoa" (um colega). Nome de colega nunca sai para quem não gerencia usuários.
 */
export interface PedidoRotuloDoResponsavel {
  responsavelId: string | null;
  /** Quem vê a lista. */
  atorId: string;
  /** Quem vê os nomes de usuários (capacidade `usuarios.gerenciar`). */
  podeVerNomes: boolean;
  /** Nome do usuário pelo id, ou `null` quando não há (ou não deve ser mostrado). */
  nomeDe: (usuarioId: string) => string | null;
}

export function rotuloDoResponsavel(pedido: PedidoRotuloDoResponsavel): string {
  if (pedido.responsavelId === null) return "Sem responsável";
  if (pedido.responsavelId === pedido.atorId) return "Você";
  if (pedido.podeVerNomes) return pedido.nomeDe(pedido.responsavelId) ?? "Outra pessoa";
  return "Outra pessoa";
}
