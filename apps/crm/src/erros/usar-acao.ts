import { useCallback, useEffect, useRef } from "react";
import type { ContextoErro } from "./mensagens";
import { useExecutar } from "./executar";

export interface OpcoesAcao<T> {
  /** Texto do toast de sucesso (fixo, sem dado pessoal). Sem ele, não há toast de sucesso. */
  sucesso?: string;
  /** Nome da ação, no infinitivo ("ativar a chave"); compõe o `id` estável do toast. */
  acao: string;
  aoConcluir?: (resultado: T) => void;
  contexto?: ContextoErro;
}

/**
 * Atalho de `useExecutar` para uma ação sem argumentos, com toast de sucesso e de erro (D6) e
 * trava por ref contra clique duplo. `aoConcluir` roda depois do sucesso; se lançar, não vira toast
 * de erro (só o tipo do erro vai ao log, sem dado pessoal).
 */
export function useAcao<T>(fn: () => Promise<T>, opcoes: OpcoesAcao<T>): { executar: () => void; carregando: boolean } {
  const { executar: rodar, carregando } = useExecutar({ acao: opcoes.acao, ...(opcoes.contexto ? { contexto: opcoes.contexto } : {}) });
  const ultima = useRef({ fn, opcoes });
  useEffect(() => {
    ultima.current = { fn, opcoes };
  });

  const executar = useCallback(() => {
    void rodar(async () => {
      const { fn: acaoAtual, opcoes: o } = ultima.current;
      const resultado = await acaoAtual();
      try {
        o.aoConcluir?.(resultado);
      } catch (falhaDaTela) {
        console.error("aoConcluir falhou", falhaDaTela instanceof Error ? falhaDaTela.name : "desconhecido");
      }
    }, ultima.current.opcoes.sucesso);
  }, [rodar]);

  return { executar, carregando };
}
