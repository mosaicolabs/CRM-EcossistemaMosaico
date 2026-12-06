import { useCallback, useRef, useState } from "react";
import { avisar } from "@mosaico-crm/ui";
import { mensagemAmigavel, type ContextoErro } from "./mensagens";

export interface OpcoesAcao<T> {
  /** Texto do toast de sucesso (fixo, sem dado pessoal). Sem ele, não há toast de sucesso. */
  sucesso?: string;
  /** Nome da ação, no infinitivo ("ativar a chave"); também compõe o `id` estável do toast. */
  acao: string;
  aoConcluir?: (resultado: T) => void;
  contexto?: Omit<ContextoErro, "acao">;
}

async function copiar(texto: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(texto);
  } catch {
    // Sem permissão da área de transferência: a pessoa ainda lê o código no toast.
  }
}

/**
 * Executa uma ação e avisa o resultado por toast (D6): sucesso ou erro, um aviso por execução,
 * com `id` estável por ação. Enquanto corre, `carregando` fica verdadeiro e novas chamadas são
 * ignoradas (clique duplo). O toast só usa texto do catálogo, nunca dado pessoal.
 */
export function useAcao<T>(fn: () => Promise<T>, opcoes: OpcoesAcao<T>): { executar: () => void; carregando: boolean } {
  const [carregando, setCarregando] = useState(false);
  const emCurso = useRef(false);
  const ultima = useRef({ fn, opcoes });
  ultima.current = { fn, opcoes };

  const executar = useCallback(() => {
    if (emCurso.current) return;
    emCurso.current = true;
    setCarregando(true);
    const { fn: acaoAtual, opcoes: o } = ultima.current;
    const id = `acao:${o.acao}`;
    void (async () => {
      try {
        const resultado = await acaoAtual();
        if (o.sucesso) avisar.sucesso(o.sucesso, { id });
        o.aoConcluir?.(resultado);
      } catch (erro) {
        const m = mensagemAmigavel(erro, { ...o.contexto, acao: o.acao });
        const suporte = m.suporte;
        avisar.erro(m.titulo, {
          id,
          description: m.descricao,
          ...(suporte ? { action: { label: "Copiar código para o suporte", onClick: () => void copiar(suporte) } } : {}),
        });
      } finally {
        emCurso.current = false;
        setCarregando(false);
      }
    })();
  }, []);

  return { executar, carregando };
}
