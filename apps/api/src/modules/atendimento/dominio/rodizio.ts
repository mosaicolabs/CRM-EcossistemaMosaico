import type { Id } from "@mosaico-crm/kernel";

/**
 * Rodízio dentro da carteira (T1.5). A ordem é a da carteira (entrada, depois id). Recebe quem
 * está disponível agora e o último atribuído (ponteiro da fila) e devolve o próximo disponível
 * DEPOIS do ponteiro, dando a volta na carteira. Quem não está na carteira nunca é escolhido.
 *
 * - Sem ponteiro, ou ponteiro que saiu da carteira: o primeiro disponível na ordem da carteira.
 * - `excluir`: alguém que não pode receber agora (ex.: o responsável atual na redistribuição).
 * - Ninguém disponível: `null`.
 */
export function proximoDoRodizio(
  carteira: readonly Id[],
  disponiveis: readonly Id[],
  ultimo: Id | null,
  excluir?: Id | null,
): Id | null {
  const aptos = new Set(disponiveis.filter((id) => id !== excluir));
  const ordem = carteira.filter((id) => aptos.has(id));
  if (ordem.length === 0) return null;
  const posUltimo = ultimo === null ? -1 : carteira.indexOf(ultimo);
  if (posUltimo < 0) return ordem[0] ?? null;
  for (let passo = 1; passo <= carteira.length; passo += 1) {
    const candidato = carteira[(posUltimo + passo) % carteira.length];
    if (candidato !== undefined && aptos.has(candidato)) return candidato;
  }
  return null;
}
